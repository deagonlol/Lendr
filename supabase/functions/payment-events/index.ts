/**
 * Moves money when a borrow or sale changes status. The database calls this (trigger
 * notify_payment_events in supabase/migrations/20261117000000_stripe_payments.sql) with
 * { kind: 'rental' | 'sale', id, from, to }. It re-reads the row instead of trusting the body.
 *
 *   rental → picked_up          pay the lender their price (held since accept, including
 *                               any change of plans)
 *   rental → cancelled/no_show  refund the borrower in full
 *   rental → lost               charge the missing-item fee, paid to the lender
 *   rental → returned           if it had been lost, refund the missing-item fee;
 *                               if late, charge the late fee, paid to the lender
 *   sale   picked up            pay the seller (the buyer entered the seller's code)
 *
 * Every step is idempotent, so a repeated call does nothing new.
 * Deploy with JWT verification off: the database authenticates with PAYMENT_EVENTS_SECRET.
 */
import { daysLate, lateFeeCents } from '../_shared/fees.ts';
import {
  borrowPayments,
  chargeSavedCard,
  livePayment,
  refundPayment,
  sendTransfer,
  type PaymentRow,
} from '../_shared/money.ts';
import { db, json, safeEqual } from '../_shared/stripe.ts';

const SECRET = Deno.env.get('PAYMENT_EVENTS_SECRET') ?? '';

Deno.serve(async (req) => {
  if (!SECRET || !safeEqual(req.headers.get('x-payment-events-secret') ?? '', SECRET)) {
    return json({ error: 'Forbidden.' }, 403);
  }
  const { kind, id, from } = await req.json().catch(() => ({}));
  if (typeof id !== 'string') return json({ error: 'Missing id.' }, 400);

  try {
    if (kind === 'sale') await onSale(id);
    else if (kind === 'rental') await onRental(id, from);
    else return json({ error: 'Unknown kind.' }, 400);
    return json({ ok: true });
  } catch (error) {
    console.error('payment-events', kind, id, error);
    return json({ error: 'Failed.' }, 500);
  }
});

async function onSale(saleId: string) {
  // Paid at the handoff: the buyer entering the seller's code sets picked_up_at.
  const { data: sale } = await db.from('sales').select('status, picked_up_at').eq('id', saleId).single();
  if (sale?.status !== 'accepted' || !sale.picked_up_at) return;
  const payment = await livePayment('sale', null, saleId);
  if (payment) await sendTransfer(payment);
}

async function onRental(rentalId: string, from: string | undefined) {
  const { data: rental } = await db
    .from('rentals')
    .select('id, listing_id, borrower_id, lender_id, end_date, status, returned_at, returned_late, offered_price_per_day, replacement_value')
    .eq('id', rentalId)
    .single();
  if (!rental) return;
  // The charge at accept, plus any for changes of plans that made it longer.
  const paid = await borrowPayments(rentalId);
  // Borrows paid in cash at pickup (before in-app payments, or with them turned off) have no
  // payment here. Lendr never charges them, including late or missing-item fees.
  if (paid.length === 0) return;

  switch (rental.status) {
    case 'picked_up':
      for (const payment of paid) await sendTransfer(payment);
      return;

    case 'cancelled':
    case 'no_show':
      // Policy: a borrow that never happened is refunded in full, whoever didn't show.
      // Change here if missed pickups by the borrower should keep the service fee.
      for (const payment of paid) await refundPayment(payment, rental.status);
      return;

    case 'lost': {
      const value = Number(rental.replacement_value ?? 0);
      await chargeFee(rental, 'missing_item_fee', Math.round(value * 100), 'Lendr missing-item fee');
      return;
    }

    case 'returned': {
      if (from === 'lost') {
        const missing = await livePayment('missing_item_fee', rentalId);
        if (missing) await refundPayment(missing, 'item returned');
      }
      if (rental.returned_late && rental.returned_at) {
        const late = daysLate(rental.end_date, new Date(rental.returned_at));
        const { data: listing } = await db.from('listings').select('price_per_day').eq('id', rental.listing_id).single();
        const perDay = Number(rental.offered_price_per_day ?? listing?.price_per_day ?? 0);
        const cents = lateFeeCents(perDay, late, rental.replacement_value != null ? Number(rental.replacement_value) : null);
        await chargeFee(rental, 'late_fee', cents, `Lendr late fee (${late} day${late === 1 ? '' : 's'})`);
      }
      return;
    }
  }
}

/** Charges a fee that goes entirely to the lender, and pays it out once it's collected. */
async function chargeFee(
  rental: { id: string; borrower_id: string; lender_id: string },
  kind: 'late_fee' | 'missing_item_fee',
  cents: number,
  description: string
) {
  if (cents <= 0) return;
  const result = await chargeSavedCard({
    kind,
    rentalId: rental.id,
    payerId: rental.borrower_id,
    payeeId: rental.lender_id,
    subtotalCents: cents,
    feeCents: 0,
    description,
  });
  // Card payments settle immediately; anything still processing is paid out by the webhook.
  if (result.ok && result.payment.status === 'succeeded') await sendTransfer(result.payment as PaymentRow);
}
