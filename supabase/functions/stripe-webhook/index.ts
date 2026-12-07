/**
 * Stripe webhook endpoint. Verifies the signature (STRIPE_WEBHOOK_SECRET), then keeps the
 * payments table in step with Stripe. Deploy with JWT verification off: Stripe signs instead.
 *
 * Subscribe the endpoint (Dashboard → Developers → Webhooks, sandbox) to:
 *   payment_intent.succeeded, payment_intent.payment_failed, setup_intent.succeeded,
 *   charge.refunded, charge.dispute.created, charge.dispute.closed
 */
import { markSucceeded, paymentByIntent, saveCard } from '../_shared/money.ts';
import { cryptoProvider, db, json, Stripe, stripe } from '../_shared/stripe.ts';

const WEBHOOK_SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '';

Deno.serve(async (req) => {
  const signature = req.headers.get('Stripe-Signature');
  if (!signature || !WEBHOOK_SECRET) return json({ error: 'Missing signature.' }, 400);

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), signature, WEBHOOK_SECRET, undefined, cryptoProvider);
  } catch {
    return json({ error: 'Bad signature.' }, 400);
  }

  try {
    await handle(event);
    return json({ received: true });
  } catch (error) {
    // A 500 makes Stripe retry later; everything below is safe to repeat.
    console.error('stripe-webhook', event.type, event.id, error);
    return json({ error: 'Failed.' }, 500);
  }
});

const intentId = (value: string | Stripe.PaymentIntent | null) => (typeof value === 'string' ? value : value?.id ?? null);

async function handle(event: Stripe.Event) {
  switch (event.type) {
    case 'payment_intent.succeeded':
      await markSucceeded(event.data.object);
      return;

    case 'payment_intent.payment_failed': {
      const intent = event.data.object;
      const payment = await paymentByIntent(intent.id);
      if (!payment || payment.status === 'succeeded' || payment.status === 'refunded') return;
      // Fees stay owed so the payer can settle them; an accept charge just failed.
      const owed = payment.kind === 'late_fee' || payment.kind === 'missing_item_fee';
      await db
        .from('payments')
        .update({
          status: owed ? 'requires_action' : 'failed',
          failure_message: intent.last_payment_error?.message ?? 'The card was declined.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', payment.id);
      return;
    }

    case 'setup_intent.succeeded': {
      // Backup for the app's card-saved call, in case the app closed before it ran.
      const setupIntent = event.data.object;
      const userId = setupIntent.metadata?.user_id;
      const method = typeof setupIntent.payment_method === 'string' ? setupIntent.payment_method : setupIntent.payment_method?.id;
      if (userId && method) await saveCard(userId, method);
      return;
    }

    case 'charge.refunded': {
      const charge = event.data.object;
      const id = intentId(charge.payment_intent);
      if (charge.refunded && id) {
        await db.from('payments').update({ status: 'refunded', updated_at: new Date().toISOString() }).eq('stripe_payment_intent_id', id);
      }
      return;
    }

    case 'charge.dispute.created':
    case 'charge.dispute.closed': {
      // Lendr (the platform) is debited for disputes. Review them in the Dashboard; if one is
      // lost, reverse the lender's transfer there. Here we only track the state.
      const dispute = event.data.object;
      const id = intentId(dispute.payment_intent);
      if (!id) return;
      const status = event.type === 'charge.dispute.created' ? 'disputed' : dispute.status === 'lost' ? 'refunded' : 'succeeded';
      await db.from('payments').update({ status, updated_at: new Date().toISOString() }).eq('stripe_payment_intent_id', id);
      return;
    }
  }
}
