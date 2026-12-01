/**
 * In-app payments. Everything that touches Stripe runs in the `payments` Edge Function
 * (supabase/functions/payments); the app only gets short-lived client secrets for Stripe's own UI.
 * Payments are off until FEES_CHARGED in src/lib/fees.ts and payment_settings.required in the
 * database are both turned on.
 */
import { FunctionsHttpError } from '@supabase/supabase-js';

import { FEES_CHARGED } from '../fees';
import { supabase } from '../supabase';
import { getCurrentUserId } from './session';

export const PAYMENTS_ENABLED = FEES_CHARGED;

export const STRIPE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';

export class PaymentError extends Error {
  constructor(
    message: string,
    /** payer_needs_card / payer_card_failed when the other person's card is the problem. */
    readonly code?: string
  ) {
    super(message);
  }
}

/** Calls an action on the payments Edge Function, turning its errors into PaymentErrors. */
export async function callPayments<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>('payments', { body: { action, ...params } });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      throw new PaymentError(body?.error ?? 'Payment failed. Try again.', body?.code);
    }
    throw new PaymentError('Couldn’t reach Lendr. Check your connection and try again.');
  }
  return data as T;
}

export type PaymentAccount = {
  cardBrand: string | null;
  cardLast4: string | null;
  payoutsReady: boolean;
};

/** The signed-in person's saved card and payout status. */
export async function getMyPaymentAccount(): Promise<PaymentAccount> {
  const { data } = await supabase
    .from('payment_accounts')
    .select('card_brand, card_last4, payouts_ready')
    .eq('user_id', getCurrentUserId())
    .maybeSingle();
  return {
    cardBrand: data?.card_brand ?? null,
    cardLast4: data?.card_last4 ?? null,
    payoutsReady: data?.payouts_ready ?? false,
  };
}

export type Payment = {
  id: string;
  kind: 'rental' | 'sale' | 'late_fee' | 'missing_item_fee';
  rentalId: string | null;
  saleId: string | null;
  payerId: string;
  payeeId: string;
  /** Dollars. */
  subtotal: number;
  fee: number;
  tax: number;
  amount: number;
  status: 'creating' | 'processing' | 'succeeded' | 'requires_action' | 'failed' | 'refunded' | 'disputed';
  failureMessage: string | null;
  transferStatus: 'not_due' | 'waiting_for_account' | 'sent' | 'reversed' | 'none';
};

type PaymentRow = {
  id: string;
  kind: Payment['kind'];
  rental_id: string | null;
  sale_id: string | null;
  payer_id: string;
  payee_id: string;
  subtotal_cents: number;
  fee_cents: number;
  tax_cents: number;
  amount_cents: number;
  status: Payment['status'];
  failure_message: string | null;
  transfer_status: Payment['transferStatus'];
};

const PAYMENT_COLUMNS =
  'id, kind, rental_id, sale_id, payer_id, payee_id, subtotal_cents, fee_cents, tax_cents, amount_cents, status, failure_message, transfer_status';

function toPayment(row: PaymentRow): Payment {
  return {
    id: row.id,
    kind: row.kind,
    rentalId: row.rental_id,
    saleId: row.sale_id,
    payerId: row.payer_id,
    payeeId: row.payee_id,
    subtotal: row.subtotal_cents / 100,
    fee: row.fee_cents / 100,
    tax: row.tax_cents / 100,
    amount: row.amount_cents / 100,
    status: row.status,
    failureMessage: row.failure_message,
    transferStatus: row.transfer_status,
  };
}

/** Payments for one borrow or sale that the signed-in person paid or is paid by. */
export async function getPayments(target: { rentalId: string } | { saleId: string }): Promise<Payment[]> {
  const query = supabase.from('payments').select(PAYMENT_COLUMNS).order('created_at');
  const { data, error } = await ('rentalId' in target
    ? query.eq('rental_id', target.rentalId)
    : query.eq('sale_id', target.saleId));
  if (error) throw new PaymentError(error.message);
  return (data as PaymentRow[]).map(toPayment);
}

/** After Connect onboarding: refreshes payout status and sends any payments that were waiting. */
export function refreshPayoutStatus() {
  return callPayments<{ started: boolean; ready: boolean }>('payouts-status');
}

export function fetchPayoutsClientSecret() {
  return callPayments<{ clientSecret: string }>('payouts-session').then((result) => result.clientSecret);
}
