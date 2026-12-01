/**
 * Payments API for the app. Called with the signed-in person's Supabase token (JWT verification
 * on), as POST { action, ...params }. The app never sees a secret key; it gets short-lived client
 * secrets for Stripe's own UI (PaymentSheet and the Connect onboarding component).
 *
 * Actions:
 *   card-setup         → PaymentSheet (setup mode) secrets to save a card for later charges
 *   card-saved         { setupIntentId } → makes that card the one Lendr charges
 *   accept-rental      { rentalId }  lender accepts: charge the borrower, then accept_rental
 *   accept-sale        { saleId }    seller accepts: charge the buyer, then accept_sale
 *   respond-proposal   { proposalId, accept }  answer a counter-offer or change of plans; accepting
 *                                    charges the borrower (or refunds the difference) first
 *   pay-owed           { paymentId } PaymentSheet secrets to settle a late or missing-item fee
 *                                    whose off-session charge failed
 *   payouts-session    → Account Session secret for Connect embedded onboarding / payouts
 *   payouts-status     → whether payouts are set up; sends any transfers that were waiting
 *
 * See _shared/stripe.ts for the secrets this needs.
 */
import {
  borrowPayments,
  chargeSavedCard,
  reduceBorrowPayments,
  ensureCustomer,
  getPaymentAccount,
  refundPayment,
  saveCard,
  sendTransfer,
  sendWaitingTransfers,
  transfersActive,
  type PaymentRow,
} from '../_shared/money.ts';
import { rentalCharge, rentalDays, saleCharge } from '../_shared/fees.ts';
import { db, json, stripe, userClient } from '../_shared/stripe.ts';

type User = { id: string; email?: string };

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const authorization = req.headers.get('Authorization') ?? '';
  const asUser = userClient(authorization);
  const { data: auth } = await asUser.auth.getUser();
  if (!auth.user) return json({ error: 'Sign in again.' }, 401);
  const user: User = { id: auth.user.id, email: auth.user.email };

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Expected JSON.' }, 400);
  }

  try {
    switch (body.action) {
      case 'card-setup':
        return json(await cardSetup(user));
      case 'card-saved':
        return json(await cardSaved(user, String(body.setupIntentId ?? '')));
      case 'accept-rental':
        return await acceptRental(user, String(body.rentalId ?? ''), asUser);
      case 'accept-sale':
        return await acceptSale(user, String(body.saleId ?? ''), asUser);
      case 'respond-proposal':
        return await respondToProposal(user, String(body.proposalId ?? ''), body.accept === true, asUser);
      case 'pay-owed':
        return json(await payOwed(user, String(body.paymentId ?? '')));
      case 'payouts-session':
        return json(await payoutsSession(user));
      case 'payouts-status':
        return json(await payoutsStatus(user));
      default:
        return json({ error: 'Unknown action.' }, 400);
    }
  } catch (error) {
    console.error(body.action, error);
    return json({ error: 'Something went wrong with payments. Try again in a minute.' }, 500);
  }
});

async function profileName(userId: string) {
  const { data } = await db.from('profiles').select('name').eq('id', userId).single();
  return data?.name as string | undefined;
}

/** Secrets a CustomerSession grants the app so PaymentSheet can show and save this person's cards. */
async function customerSession(customerId: string) {
  const session = await stripe.customerSessions.create({
    customer: customerId,
    components: {
      mobile_payment_element: {
        enabled: true,
        features: {
          payment_method_save: 'enabled',
          payment_method_redisplay: 'enabled',
          payment_method_remove: 'enabled',
        },
      },
    },
  });
  return session.client_secret;
}

// ---- Cards ------------------------------------------------------------------------------------

async function cardSetup(user: User) {
  const customerId = await ensureCustomer(user.id, user.email, await profileName(user.id));
  const setupIntent = await stripe.setupIntents.create({
    customer: customerId,
    // Lendr charges this card later, when a lender accepts or a fee comes due.
    usage: 'off_session',
    automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
    metadata: { user_id: user.id },
  });
  return {
    customerId,
    customerSessionClientSecret: await customerSession(customerId),
    setupIntentClientSecret: setupIntent.client_secret,
  };
}

async function cardSaved(user: User, setupIntentId: string) {
  const customerId = await ensureCustomer(user.id);
  const setupIntent = await stripe.setupIntents.retrieve(setupIntentId);
  if (setupIntent.customer !== customerId) throw new Error('Setup intent belongs to another customer.');
  if (setupIntent.status !== 'succeeded' || !setupIntent.payment_method) {
    return { saved: false };
  }
  const paymentMethodId =
    typeof setupIntent.payment_method === 'string' ? setupIntent.payment_method : setupIntent.payment_method.id;
  return { saved: true, card: await saveCard(user.id, paymentMethodId) };
}

// ---- Accepting --------------------------------------------------------------------------------

/**
 * Charges the borrower, then accepts as the lender (so accept_rental runs every check it always
 * has, plus "is it paid"). If accepting fails after the charge, the charge is refunded.
 */
async function acceptRental(user: User, rentalId: string, asUser: ReturnType<typeof userClient>) {
  const { data: rental } = await db
    .from('rentals')
    .select('id, listing_id, borrower_id, lender_id, start_date, end_date, status, offered_price_per_day')
    .eq('id', rentalId)
    .maybeSingle();
  if (!rental || rental.lender_id !== user.id) return json({ error: 'Borrow not found.' }, 404);
  if (rental.status !== 'requested') return json({ error: 'This request is no longer waiting for a response.' }, 409);
  // The same checks accept_rental makes, run before charging so the borrower doesn't see a
  // charge and an instant refund. accept_rental still has the final say.
  const austinToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date());
  if (rental.start_date < austinToday) {
    return json({ error: 'This request expired: its pickup day has passed. Send a counter-offer with new dates instead.' }, 409);
  }
  const { count: overlapping } = await db
    .from('rentals')
    .select('id', { count: 'exact', head: true })
    .eq('listing_id', rental.listing_id)
    .neq('id', rental.id)
    .in('status', ['accepted', 'picked_up'])
    .lte('start_date', rental.end_date)
    .gte('end_date', rental.start_date);
  if (overlapping) return json({ error: 'You’ve already accepted another borrow for some of these dates.' }, 409);

  const { data: listing } = await db.from('listings').select('title, price_per_day').eq('id', rental.listing_id).single();
  const perDay = Number(rental.offered_price_per_day ?? listing!.price_per_day);
  const days = rentalDays(rental.start_date, rental.end_date);
  const { subtotalCents, feeCents } = rentalCharge(perDay, days);

  const charge = await chargeSavedCard({
    kind: 'rental',
    rentalId,
    payerId: rental.borrower_id,
    payeeId: rental.lender_id,
    subtotalCents,
    feeCents,
    description: `Lendr borrow: ${listing!.title} (${days} day${days === 1 ? '' : 's'})`,
  });
  if (!charge.ok) return borrowerPaymentProblem(charge.code);

  const { data: accepted, error } = await asUser.rpc('accept_rental', { target_id: rentalId }).single();
  if (error) {
    // Only undo a charge this request made; a double tap reuses the first one's charge.
    if (!charge.reused) await refundPayment(charge.payment, 'accept failed');
    return json({ error: error.message }, 409);
  }
  return json({ rental: accepted, payment: publicPayment(charge.payment) });
}

async function acceptSale(user: User, saleId: string, asUser: ReturnType<typeof userClient>) {
  const { data: sale } = await db.from('sales').select('id, listing_id, buyer_id, seller_id, price, status').eq('id', saleId).maybeSingle();
  if (!sale || sale.seller_id !== user.id) return json({ error: 'Buy request not found.' }, 404);
  if (sale.status !== 'requested') return json({ error: 'This request is no longer waiting for a response.' }, 409);

  const { data: listing } = await db.from('listings').select('title').eq('id', sale.listing_id).single();
  const { subtotalCents, feeCents } = saleCharge(Number(sale.price));
  const charge = await chargeSavedCard({
    kind: 'sale',
    saleId,
    payerId: sale.buyer_id,
    payeeId: sale.seller_id,
    subtotalCents,
    feeCents,
    description: `Lendr purchase: ${listing?.title ?? 'item'}`,
  });
  if (!charge.ok) return borrowerPaymentProblem(charge.code);

  const { data: accepted, error } = await asUser.rpc('accept_sale', { target_id: saleId }).single();
  if (error) {
    if (!charge.reused) await refundPayment(charge.payment, 'accept failed');
    return json({ error: error.message }, 409);
  }
  // Sales have no handoff code yet, so the seller is paid when they accept.
  // The payment-events trigger also does this; whichever runs second is a no-op.
  await sendTransfer(charge.payment);
  return json({ sale: accepted, payment: publicPayment(charge.payment) });
}

// ---- Counter-offers and changes of plans ------------------------------------------------------

/**
 * Answers a proposal. Accepting a counter-offer confirms the borrow, so the borrower is charged
 * in full first. Accepting new dates on a paid borrow charges the extra days, or refunds the
 * days dropped (after the change goes through, since a refund can't be taken back).
 */
async function respondToProposal(user: User, proposalId: string, accept: boolean, asUser: ReturnType<typeof userClient>) {
  const { data: proposal } = await db
    .from('rental_proposals')
    .select('id, rental_id, proposer_id, status, start_date, end_date, price_per_day')
    .eq('id', proposalId)
    .maybeSingle();
  if (!proposal) return json({ error: 'Proposal not found.' }, 404);
  const { data: rental } = await db
    .from('rentals')
    .select('id, listing_id, borrower_id, lender_id, status')
    .eq('id', proposal.rental_id)
    .single();
  if (!rental || ![rental.borrower_id, rental.lender_id].includes(user.id) || user.id === proposal.proposer_id) {
    return json({ error: 'Only the other person can answer this.' }, 403);
  }

  const answer = () => asUser.rpc('respond_to_rental_proposal', { target_id: proposalId, accept }).single();
  if (!accept) {
    const { data, error } = await answer();
    return error ? json({ error: error.message }, 409) : json({ rental: data });
  }
  if (proposal.status !== 'pending') return json({ error: 'This proposal was already answered.' }, 409);
  if (rental.status !== 'requested' && rental.status !== 'accepted') {
    return json({ error: 'This borrow can’t be changed anymore.' }, 409);
  }

  const { data: listing } = await db.from('listings').select('title').eq('id', rental.listing_id).single();
  const days = rentalDays(proposal.start_date, proposal.end_date);
  const target = rentalCharge(Number(proposal.price_per_day), days);
  const payerIsMe = user.id === rental.borrower_id;
  let undo: (() => Promise<unknown>) | null = null;
  let afterAccept: (() => Promise<unknown>) | null = null;

  if (rental.status === 'requested') {
    // A counter-offer: accepting it confirms the borrow, so charge like accept-rental does.
    const charge = await chargeSavedCard({
      kind: 'rental',
      rentalId: rental.id,
      payerId: rental.borrower_id,
      payeeId: rental.lender_id,
      ...target,
      description: `Lendr borrow: ${listing?.title ?? 'item'} (${days} day${days === 1 ? '' : 's'})`,
    });
    if (!charge.ok) return payerIsMe ? myPaymentProblem(charge.code) : borrowerPaymentProblem(charge.code);
    if (!charge.reused) undo = () => refundPayment(charge.payment, 'proposal accept failed');
  } else {
    const paid = await borrowPayments(rental.id);
    if (paid.some((payment) => payment.status !== 'succeeded')) {
      return json({ error: 'A payment for this borrow is still going through. Try again in a minute.' }, 409);
    }
    const paidSub = paid.reduce((sum, p) => sum + p.subtotal_cents, 0);
    const paidFee = paid.reduce((sum, p) => sum + p.fee_cents, 0);
    if (target.subtotalCents > paidSub) {
      const charge = await chargeSavedCard({
        kind: 'rental_change',
        rentalId: rental.id,
        proposalId,
        payerId: rental.borrower_id,
        payeeId: rental.lender_id,
        subtotalCents: target.subtotalCents - paidSub,
        feeCents: Math.max(0, target.feeCents - paidFee),
        description: `Lendr borrow change: ${listing?.title ?? 'item'} (now ${days} day${days === 1 ? '' : 's'})`,
      });
      if (!charge.ok) return payerIsMe ? myPaymentProblem(charge.code) : borrowerPaymentProblem(charge.code);
      if (!charge.reused) undo = () => refundPayment(charge.payment, 'proposal accept failed');
    } else if (target.subtotalCents < paidSub) {
      afterAccept = () => reduceBorrowPayments(paid, target, `proposal_${proposalId}`);
    }
  }

  await db.from('rental_proposals').update({ payment_cleared_at: new Date().toISOString() }).eq('id', proposalId);
  const { data: updated, error } = await answer();
  if (error) {
    // Withdraw the clearance so the proposal can't later be accepted without paying.
    await db.from('rental_proposals').update({ payment_cleared_at: null }).eq('id', proposalId);
    if (undo) await undo();
    return json({ error: error.message }, 409);
  }
  if (afterAccept) {
    try {
      await afterAccept();
    } catch (refundError) {
      // The change went through; the refund needs a retry. Find it by this proposal id.
      console.error('proposal refund failed', proposalId, refundError);
    }
  }
  return json({ rental: updated });
}

function myPaymentProblem(code: 'no_card' | 'card_failed') {
  return json(
    {
      code: code === 'no_card' ? 'needs_card' : 'card_failed',
      error:
        code === 'no_card'
          ? 'Add a card in Profile → Payments & payouts, then accept again.'
          : 'Your card didn’t go through. Update it in Profile → Payments & payouts, then accept again.',
    },
    402
  );
}

function borrowerPaymentProblem(code: 'no_card' | 'card_failed') {
  return json(
    {
      code: code === 'no_card' ? 'payer_needs_card' : 'payer_card_failed',
      error:
        code === 'no_card'
          ? 'They haven’t added a card yet. We’ll let you accept once they do.'
          : 'Their card didn’t go through. Ask them to update their card in Lendr, then accept again.',
    },
    402
  );
}

function publicPayment(payment: PaymentRow) {
  const { id, kind, status, subtotal_cents, fee_cents, tax_cents, amount_cents } = payment;
  return { id, kind, status, subtotal_cents, fee_cents, tax_cents, amount_cents };
}

// ---- Fees the payer settles themselves --------------------------------------------------------

async function payOwed(user: User, paymentId: string) {
  const { data: payment } = await db.from('payments').select('*').eq('id', paymentId).maybeSingle<PaymentRow>();
  if (!payment || payment.payer_id !== user.id || payment.status !== 'requires_action') {
    throw new Error('Nothing to pay on this payment.');
  }
  const customerId = await ensureCustomer(user.id, user.email, await profileName(user.id));

  // Reuse the failed off-session PaymentIntent when there is one; otherwise start one.
  let intent = payment.stripe_payment_intent_id
    ? await stripe.paymentIntents.retrieve(payment.stripe_payment_intent_id)
    : null;
  if (!intent || intent.status === 'canceled' || intent.status === 'succeeded') {
    intent = await stripe.paymentIntents.create(
      {
        amount: payment.amount_cents,
        currency: 'usd',
        customer: customerId,
        setup_future_usage: 'off_session',
        automatic_payment_methods: { enabled: true },
        description: payment.kind === 'late_fee' ? 'Lendr late fee' : 'Lendr missing-item fee',
        transfer_group: payment.rental_id ? `rental_${payment.rental_id}` : `sale_${payment.sale_id}`,
        metadata: { payment_id: payment.id, kind: payment.kind, ...(payment.rental_id ? { rental_id: payment.rental_id } : {}) },
      },
      { idempotencyKey: `pay-owed-${payment.id}-${payment.stripe_payment_intent_id ?? 'new'}` }
    );
    await db.from('payments').update({ stripe_payment_intent_id: intent.id }).eq('id', payment.id);
  }
  return {
    customerId,
    customerSessionClientSecret: await customerSession(customerId),
    paymentIntentClientSecret: intent.client_secret,
    amountCents: payment.amount_cents,
  };
}

// ---- Getting paid (Connect) -------------------------------------------------------------------

/**
 * What lenders "sell", answered for them. Students don't have websites, so without this Stripe's
 * onboarding asks each one for a business URL. LENDR_WEBSITE_URL (optional secret) adds Lendr's
 * site once there is one.
 */
function lenderProfile() {
  const url = Deno.env.get('LENDR_WEBSITE_URL');
  return {
    product_description:
      'Individual UT Austin student who rents and sells their own clothing to other students through the Lendr marketplace app. Lendr collects payment; handoffs happen in person on campus.',
    ...(url ? { business_url: url } : {}),
  };
}

/** The person's connected account, created on first use. Prefilled with what Lendr knows. */
async function ensureConnectAccount(user: User) {
  const existing = await getPaymentAccount(user.id);
  if (existing?.connect_account_id) {
    // Accounts made before the profile was prefilled get it now (harmless to repeat).
    await stripe.v2.core.accounts.update(existing.connect_account_id, { defaults: { profile: lenderProfile() } });
    return existing.connect_account_id;
  }
  const name = await profileName(user.id);
  const account = await stripe.v2.core.accounts.create(
    {
      contact_email: user.email,
      display_name: name,
      dashboard: 'express',
      identity: { country: 'US', entity_type: 'individual' },
      defaults: {
        currency: 'usd',
        profile: lenderProfile(),
        // Marketplace: Lendr pays Stripe's fees and covers losses (refunds, disputes).
        responsibilities: { fees_collector: 'application', losses_collector: 'application' },
      },
      configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
      metadata: { user_id: user.id },
    },
    { idempotencyKey: `connect-${user.id}` }
  );
  const { error } = await db
    .from('payment_accounts')
    .upsert({ user_id: user.id, connect_account_id: account.id, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw error;
  return account.id;
}

async function payoutsSession(user: User) {
  const accountId = await ensureConnectAccount(user);
  const session = await stripe.accountSessions.create({
    account: accountId,
    components: {
      account_onboarding: { enabled: true },
      payouts: { enabled: true },
      notification_banner: { enabled: true },
    },
  });
  return { clientSecret: session.client_secret };
}

async function payoutsStatus(user: User) {
  const account = await getPaymentAccount(user.id);
  if (!account?.connect_account_id) return { started: false, ready: false };
  const ready = await transfersActive(user.id, account.connect_account_id);
  if (ready) await sendWaitingTransfers(user.id);
  return { started: true, ready };
}
