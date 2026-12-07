/**
 * Moving money: charging saved cards, sales tax, transfers to lenders, and refunds.
 *
 * Lendr is the merchant of record and uses separate charges and transfers: every charge lands in
 * Lendr's balance, and the payee's share (subtotal_cents) is transferred to their connected
 * account when it's due. Lendr keeps the service fee and the sales tax (which it owes the state).
 * Every Stripe call that creates something passes an idempotency key derived from our own row id,
 * so retries (double taps, webhook redelivery, trigger retries) never double charge or double pay.
 */
import { db, Stripe, stripe } from './stripe.ts';

export type PaymentKind = 'rental' | 'rental_change' | 'sale' | 'late_fee' | 'missing_item_fee';

/** What a borrow's price is paid with: the charge at accept, plus any for longer new plans. */
export const BORROW_KINDS: PaymentKind[] = ['rental', 'rental_change'];

export type PaymentRow = {
  id: string;
  kind: PaymentKind;
  rental_id: string | null;
  sale_id: string | null;
  proposal_id: string | null;
  payer_id: string;
  payee_id: string;
  subtotal_cents: number;
  fee_cents: number;
  tax_cents: number;
  amount_cents: number;
  refunded_cents: number;
  status: 'creating' | 'processing' | 'succeeded' | 'requires_action' | 'failed' | 'refunded' | 'disputed';
  failure_message: string | null;
  stripe_payment_intent_id: string | null;
  stripe_charge_id: string | null;
  tax_calculation_id: string | null;
  tax_transaction_id: string | null;
  transfer_status: 'not_due' | 'waiting_for_account' | 'sent' | 'reversed' | 'none';
  stripe_transfer_id: string | null;
};

/** Fees charged after the fact. If the card fails, the payer can settle them from the app. */
const FEE_KINDS: PaymentKind[] = ['late_fee', 'missing_item_fee'];

const TAX_ENABLED = Deno.env.get('STRIPE_TAX_ENABLED') === 'true';
// txcd_30011000 is "Clothing and footwear". Confirm the right codes for rentals and for Lendr's
// service fee with a tax advisor; they can be changed with these secrets without a deploy.
const TAX_CODES = {
  item: Deno.env.get('STRIPE_TAX_CODE_SALE') ?? 'txcd_30011000',
  rental: Deno.env.get('STRIPE_TAX_CODE_RENTAL') ?? 'txcd_30011000',
  fee: Deno.env.get('STRIPE_TAX_CODE_FEE') ?? 'txcd_30011000',
};
/** Every handoff happens in person on the UT Austin campus, so that's where the sale happens. */
const HANDOFF_ADDRESS = { line1: '110 Inner Campus Dr', city: 'Austin', state: 'TX', postal_code: '78712', country: 'US' };

const now = () => new Date().toISOString();

async function updatePayment(id: string, fields: Partial<PaymentRow>) {
  const { data, error } = await db
    .from('payments')
    .update({ ...fields, updated_at: now() })
    .eq('id', id)
    .select()
    .single<PaymentRow>();
  if (error) throw error;
  return data;
}

// ---- Customers and cards ----------------------------------------------------------------------

export async function getPaymentAccount(userId: string) {
  const { data } = await db.from('payment_accounts').select('*').eq('user_id', userId).maybeSingle();
  return data as {
    stripe_customer_id: string | null;
    payment_method_id: string | null;
    card_brand: string | null;
    card_last4: string | null;
    connect_account_id: string | null;
    payouts_ready: boolean;
  } | null;
}

/** The person's Stripe Customer, created the first time they need one. */
export async function ensureCustomer(userId: string, email?: string, name?: string) {
  const account = await getPaymentAccount(userId);
  if (account?.stripe_customer_id) return account.stripe_customer_id;
  const customer = await stripe.customers.create(
    { email, name, metadata: { user_id: userId } },
    { idempotencyKey: `customer-${userId}` }
  );
  const { error } = await db
    .from('payment_accounts')
    .upsert({ user_id: userId, stripe_customer_id: customer.id, updated_at: now() }, { onConflict: 'user_id' });
  if (error) throw error;
  return customer.id;
}

/** Makes this card the one Lendr charges, after checking it belongs to this person. */
export async function saveCard(userId: string, paymentMethodId: string) {
  const customerId = await ensureCustomer(userId);
  const method = await stripe.paymentMethods.retrieve(paymentMethodId);
  const owner = typeof method.customer === 'string' ? method.customer : method.customer?.id;
  if (owner !== customerId) throw new Error('That card belongs to someone else.');
  await stripe.customers.update(customerId, { invoice_settings: { default_payment_method: paymentMethodId } });
  const { error } = await db
    .from('payment_accounts')
    .update({
      payment_method_id: paymentMethodId,
      card_brand: method.card?.brand ?? method.type,
      card_last4: method.card?.last4 ?? null,
      updated_at: now(),
    })
    .eq('user_id', userId);
  if (error) throw error;
  return { brand: method.card?.brand ?? method.type, last4: method.card?.last4 ?? null };
}

// ---- Tax --------------------------------------------------------------------------------------

async function calculateTax(kind: PaymentKind, subtotalCents: number, feeCents: number) {
  if (!TAX_ENABLED || kind === 'late_fee' || kind === 'missing_item_fee') return null;
  const calculation = await stripe.tax.calculations.create({
    currency: 'usd',
    line_items: [
      { amount: subtotalCents, reference: kind === 'sale' ? 'sale' : 'rental', tax_code: kind === 'sale' ? TAX_CODES.item : TAX_CODES.rental },
      ...(feeCents > 0 ? [{ amount: feeCents, reference: 'service_fee', tax_code: TAX_CODES.fee }] : []),
    ],
    customer_details: { address: HANDOFF_ADDRESS, address_source: 'shipping' },
  });
  return { id: calculation.id, taxCents: calculation.tax_amount_exclusive };
}

/** Records collected tax for Stripe Tax reports and filing. Safe to call more than once. */
export async function recordTax(payment: PaymentRow) {
  if (!payment.tax_calculation_id || payment.tax_transaction_id || payment.status !== 'succeeded') return payment;
  const transaction = await stripe.tax.transactions.createFromCalculation(
    { calculation: payment.tax_calculation_id, reference: `payment_${payment.id}` },
    { idempotencyKey: `tax-${payment.id}` }
  );
  return updatePayment(payment.id, { tax_transaction_id: transaction.id });
}

// ---- Charging ---------------------------------------------------------------------------------

export type ChargeInput = {
  kind: PaymentKind;
  rentalId?: string;
  saleId?: string;
  /** For rental_change: the change of plans being paid for. */
  proposalId?: string;
  payerId: string;
  payeeId: string;
  subtotalCents: number;
  feeCents: number;
  description: string;
};

export type ChargeResult =
  /** reused: another request already made this charge, so this one mustn't undo it. */
  | { ok: true; payment: PaymentRow; reused?: boolean }
  | { ok: false; payment?: PaymentRow; code: 'no_card' | 'card_failed'; message: string };

const transferGroup = (p: { rental_id?: string | null; sale_id?: string | null }) =>
  p.rental_id ? `rental_${p.rental_id}` : `sale_${p.sale_id}`;

/**
 * Charges the payer's saved card off-session. Reserves a payments row first; the unique indexes
 * on payments mean a second attempt for the same borrow returns the first one instead of charging
 * again. A failed accept charge is marked failed (the lender can try again after the borrower
 * fixes their card); a failed late or missing-item fee stays owed (requires_action).
 */
export async function chargeSavedCard(input: ChargeInput): Promise<ChargeResult> {
  const isFee = FEE_KINDS.includes(input.kind);
  const account = await getPaymentAccount(input.payerId);
  const base = {
    kind: input.kind,
    rental_id: input.rentalId ?? null,
    sale_id: input.saleId ?? null,
    proposal_id: input.proposalId ?? null,
    payer_id: input.payerId,
    payee_id: input.payeeId,
    subtotal_cents: input.subtotalCents,
    fee_cents: input.feeCents,
  };

  if (input.subtotalCents + input.feeCents <= 0) {
    const payment = await insertPayment({ ...base, tax_cents: 0, amount_cents: 0, status: 'succeeded', transfer_status: 'none' });
    return payment ? { ok: true, payment } : existingResult(input);
  }

  if (!account?.stripe_customer_id || !account.payment_method_id) {
    const message = 'No card saved.';
    if (!isFee) return { ok: false, code: 'no_card', message };
    const payment = await insertPayment({
      ...base,
      tax_cents: 0,
      amount_cents: input.subtotalCents + input.feeCents,
      status: 'requires_action',
      failure_message: message,
    });
    return payment ? { ok: false, payment, code: 'no_card', message } : existingResult(input);
  }

  const tax = await calculateTax(input.kind, input.subtotalCents, input.feeCents);
  const taxCents = tax?.taxCents ?? 0;
  const reserved = await insertPayment({
    ...base,
    tax_cents: taxCents,
    amount_cents: input.subtotalCents + input.feeCents + taxCents,
    tax_calculation_id: tax?.id ?? null,
    status: 'creating',
  });
  if (!reserved) return existingResult(input);

  try {
    const intent = await stripe.paymentIntents.create(
      {
        amount: reserved.amount_cents,
        currency: 'usd',
        customer: account.stripe_customer_id,
        payment_method: account.payment_method_id,
        off_session: true,
        confirm: true,
        // Saved cards only; nothing that would need to send the payer to a website.
        automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
        description: input.description,
        transfer_group: transferGroup(reserved),
        metadata: {
          payment_id: reserved.id,
          kind: input.kind,
          ...(input.rentalId ? { rental_id: input.rentalId } : {}),
          ...(input.saleId ? { sale_id: input.saleId } : {}),
          ...(input.proposalId ? { proposal_id: input.proposalId } : {}),
        },
      },
      { idempotencyKey: `payment-${reserved.id}` }
    );
    if (intent.status !== 'succeeded' && intent.status !== 'processing') {
      return fail(reserved, isFee, intent.id, 'Your bank needs you to confirm this payment.');
    }
    let payment = await updatePayment(reserved.id, {
      status: intent.status === 'succeeded' ? 'succeeded' : 'processing',
      stripe_payment_intent_id: intent.id,
      stripe_charge_id: typeof intent.latest_charge === 'string' ? intent.latest_charge : intent.latest_charge?.id ?? null,
      failure_message: null,
    });
    payment = await recordTax(payment);
    return { ok: true, payment };
  } catch (error) {
    if (error instanceof Stripe.errors.StripeError) {
      const intentId = (error.raw as { payment_intent?: { id?: string } } | undefined)?.payment_intent?.id ?? null;
      const message =
        error.type === 'StripeCardError'
          ? error.code === 'authentication_required'
            ? 'Your bank needs you to confirm this payment.'
            : error.message
          : 'The payment couldn’t be processed. Try again in a minute.';
      return fail(reserved, isFee, intentId, message);
    }
    await updatePayment(reserved.id, { status: 'failed', failure_message: 'Payment error.' });
    throw error;
  }
}

async function fail(reserved: PaymentRow, isFee: boolean, intentId: string | null, message: string): Promise<ChargeResult> {
  const payment = await updatePayment(reserved.id, {
    status: isFee ? 'requires_action' : 'failed',
    stripe_payment_intent_id: intentId,
    failure_message: message,
  });
  return { ok: false, payment, code: 'card_failed', message };
}

/** Inserts a payments row, or returns null if a live one of this kind already exists. */
async function insertPayment(row: Partial<PaymentRow>) {
  const { data, error } = await db.from('payments').insert(row).select().single<PaymentRow>();
  if (error?.code === '23505') return null;
  if (error) throw error;
  return data;
}

async function existingResult(input: ChargeInput): Promise<ChargeResult> {
  const payment = input.proposalId
    ? (
        await db
          .from('payments')
          .select('*')
          .eq('proposal_id', input.proposalId)
          .in('status', ['creating', 'processing', 'succeeded', 'requires_action', 'disputed'])
          .maybeSingle<PaymentRow>()
      ).data
    : await livePayment(input.kind, input.rentalId, input.saleId);
  if (!payment) throw new Error('Payment row conflict without a live payment.');
  if (payment.status === 'succeeded' || payment.status === 'processing') return { ok: true, payment, reused: true };
  return { ok: false, payment, code: 'card_failed', message: payment.failure_message ?? 'This payment is still in progress.' };
}

export async function livePayment(kind: PaymentKind, rentalId?: string | null, saleId?: string | null) {
  let query = db
    .from('payments')
    .select('*')
    .eq('kind', kind)
    .in('status', ['creating', 'processing', 'succeeded', 'requires_action', 'disputed']);
  query = rentalId ? query.eq('rental_id', rentalId) : query.eq('sale_id', saleId!);
  const { data } = await query.order('created_at', { ascending: false }).limit(1).maybeSingle<PaymentRow>();
  return data;
}

// ---- Transfers to lenders and sellers ---------------------------------------------------------

/** Whether this connected account can receive transfers yet. Also caches it for the app. */
export async function transfersActive(userId: string, accountId: string) {
  const account = await stripe.v2.core.accounts.retrieve(accountId, { include: ['configuration.recipient'] });
  const ready = account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status === 'active';
  await db.from('payment_accounts').update({ payouts_ready: ready, updated_at: now() }).eq('user_id', userId);
  return ready;
}

/**
 * Sends the payee their share. If they haven't finished payout setup yet it waits, and
 * sendWaitingTransfers sends it as soon as they do.
 */
export async function sendTransfer(payment: PaymentRow) {
  if (payment.transfer_status === 'sent' || payment.transfer_status === 'reversed') return payment;
  if (payment.status !== 'succeeded') return payment;
  if (payment.subtotal_cents <= 0 || !payment.stripe_charge_id) {
    return updatePayment(payment.id, { transfer_status: 'none' });
  }
  const account = await getPaymentAccount(payment.payee_id);
  if (!account?.connect_account_id || !(await transfersActive(payment.payee_id, account.connect_account_id))) {
    return updatePayment(payment.id, { transfer_status: 'waiting_for_account' });
  }
  const transfer = await stripe.transfers.create(
    {
      amount: payment.subtotal_cents,
      currency: 'usd',
      destination: account.connect_account_id,
      // Ties the transfer to the charge, so it waits for those funds instead of failing.
      source_transaction: payment.stripe_charge_id,
      transfer_group: transferGroup(payment),
      metadata: { payment_id: payment.id, kind: payment.kind },
    },
    { idempotencyKey: `transfer-${payment.id}` }
  );
  return updatePayment(payment.id, { transfer_status: 'sent', stripe_transfer_id: transfer.id });
}

export async function sendWaitingTransfers(userId: string) {
  const { data } = await db
    .from('payments')
    .select('*')
    .eq('payee_id', userId)
    .eq('transfer_status', 'waiting_for_account')
    .returns<PaymentRow[]>();
  for (const payment of data ?? []) await sendTransfer(payment);
}

/** Whether the handoff this payment pays for has happened, so the payee can be paid. */
export async function transferIsDue(payment: PaymentRow) {
  if (FEE_KINDS.includes(payment.kind)) return true;
  if (payment.kind === 'sale') {
    const { data } = await db.from('sales').select('status, picked_up_at').eq('id', payment.sale_id!).single();
    return data?.status === 'accepted' && data.picked_up_at != null;
  }
  const { data } = await db.from('rentals').select('status').eq('id', payment.rental_id!).single();
  return ['picked_up', 'returned', 'lost'].includes(data?.status);
}

// ---- Refunds ----------------------------------------------------------------------------------

/** Refunds a payment in full (pulling back the payee's transfer), or drops it if never paid. */
export async function refundPayment(payment: PaymentRow, reason: string) {
  if (payment.status === 'requires_action' || payment.status === 'creating') {
    if (payment.stripe_payment_intent_id) {
      await stripe.paymentIntents.cancel(payment.stripe_payment_intent_id).catch(() => undefined);
    }
    return updatePayment(payment.id, { status: 'failed', failure_message: `No longer owed: ${reason}` });
  }
  if (payment.status !== 'succeeded' && payment.status !== 'processing') return payment;

  let transferStatus: PaymentRow['transfer_status'] = 'none';
  if (payment.transfer_status === 'sent' && payment.stripe_transfer_id) {
    await stripe.transfers.createReversal(payment.stripe_transfer_id, {}, { idempotencyKey: `reversal-${payment.id}` });
    transferStatus = 'reversed';
  }
  if (payment.amount_cents > 0 && payment.stripe_payment_intent_id) {
    await stripe.refunds.create(
      { payment_intent: payment.stripe_payment_intent_id, metadata: { payment_id: payment.id, reason } },
      { idempotencyKey: `refund-${payment.id}` }
    );
  }
  if (payment.tax_transaction_id && payment.amount_cents > 0) {
    // After a partial refund, a full reversal would reverse the refunded part twice; reverse
    // what's left instead.
    await stripe.tax.transactions.createReversal(
      payment.refunded_cents > 0
        ? {
            mode: 'partial',
            flat_amount: -payment.amount_cents,
            original_transaction: payment.tax_transaction_id,
            reference: `refund_${payment.id}`,
          }
        : { mode: 'full', original_transaction: payment.tax_transaction_id, reference: `refund_${payment.id}` },
      { idempotencyKey: `tax-refund-${payment.id}` }
    );
  }
  return updatePayment(payment.id, { status: 'refunded', transfer_status: transferStatus });
}

/** The paid charges for a borrow's price (not fees), oldest first. */
export async function borrowPayments(rentalId: string) {
  const { data } = await db
    .from('payments')
    .select('*')
    .eq('rental_id', rentalId)
    .in('kind', BORROW_KINDS)
    .in('status', ['processing', 'succeeded', 'requires_action', 'creating', 'disputed'])
    .order('created_at')
    .returns<PaymentRow[]>();
  return data ?? [];
}

/**
 * A paid borrow got cheaper (fewer days): refunds the difference, spread over its charges in
 * proportion, so each keeps its share of the subtotal, fee and tax. `key` makes it idempotent.
 */
export async function reduceBorrowPayments(paid: PaymentRow[], target: { subtotalCents: number; feeCents: number }, key: string) {
  const paidSub = paid.reduce((sum, p) => sum + p.subtotal_cents, 0);
  const paidFee = paid.reduce((sum, p) => sum + p.fee_cents, 0);
  let subLeft = target.subtotalCents;
  let feeLeft = target.feeCents;
  for (const [i, payment] of paid.entries()) {
    const last = i === paid.length - 1;
    const sub = last ? subLeft : Math.round((payment.subtotal_cents * target.subtotalCents) / Math.max(paidSub, 1));
    const fee = last ? feeLeft : Math.round((payment.fee_cents * target.feeCents) / Math.max(paidFee, 1));
    subLeft -= sub;
    feeLeft -= fee;
    const pretax = payment.subtotal_cents + payment.fee_cents;
    const tax = pretax > 0 ? Math.round((payment.tax_cents * (sub + fee)) / pretax) : 0;
    await partialRefund(payment, sub, fee, tax, key);
  }
}

async function partialRefund(payment: PaymentRow, subtotal: number, fee: number, tax: number, key: string) {
  const refund = payment.amount_cents - (subtotal + fee + tax);
  if (refund <= 0 || payment.status !== 'succeeded' || !payment.stripe_payment_intent_id) return;
  if (payment.transfer_status === 'sent' && payment.stripe_transfer_id && subtotal < payment.subtotal_cents) {
    await stripe.transfers.createReversal(
      payment.stripe_transfer_id,
      { amount: payment.subtotal_cents - subtotal },
      { idempotencyKey: `reversal-${payment.id}-${key}` }
    );
  }
  await stripe.refunds.create(
    { payment_intent: payment.stripe_payment_intent_id, amount: refund, metadata: { payment_id: payment.id, reason: key } },
    { idempotencyKey: `refund-${payment.id}-${key}` }
  );
  if (payment.tax_transaction_id) {
    await stripe.tax.transactions.createReversal(
      {
        mode: 'partial',
        flat_amount: -refund,
        original_transaction: payment.tax_transaction_id,
        reference: `refund_${payment.id}_${key}`,
      },
      { idempotencyKey: `tax-refund-${payment.id}-${key}` }
    );
  }
  await updatePayment(payment.id, {
    subtotal_cents: subtotal,
    fee_cents: fee,
    tax_cents: tax,
    amount_cents: subtotal + fee + tax,
    refunded_cents: payment.refunded_cents + refund,
  });
}

// ---- Webhook updates --------------------------------------------------------------------------

export async function paymentByIntent(intentId: string) {
  const { data } = await db.from('payments').select('*').eq('stripe_payment_intent_id', intentId).maybeSingle<PaymentRow>();
  return data;
}

/** A PaymentIntent succeeded (including a fee the payer settled from the app). */
export async function markSucceeded(intent: Stripe.PaymentIntent) {
  const paymentId = intent.metadata?.payment_id;
  let payment = paymentId
    ? (await db.from('payments').select('*').eq('id', paymentId).maybeSingle<PaymentRow>()).data
    : await paymentByIntent(intent.id);
  if (!payment || payment.status === 'refunded') return;
  payment = await updatePayment(payment.id, {
    status: payment.status === 'disputed' ? 'disputed' : 'succeeded',
    stripe_payment_intent_id: intent.id,
    stripe_charge_id: typeof intent.latest_charge === 'string' ? intent.latest_charge : intent.latest_charge?.id ?? null,
    failure_message: null,
  });
  payment = await recordTax(payment);
  if (await transferIsDue(payment)) await sendTransfer(payment);
}
