/**
 * Shared setup for the payment Edge Functions.
 *
 * Secrets (Supabase dashboard → Edge Functions → Secrets, or `supabase secrets set`):
 *   STRIPE_SECRET_KEY        sandbox secret key (sk_test_… or a restricted rk_test_… key). Never ship
 *                            it in the app. Live keys are refused unless STRIPE_ALLOW_LIVE=true.
 *   STRIPE_WEBHOOK_SECRET    whsec_… signing secret for the stripe-webhook endpoint
 *   PAYMENT_EVENTS_SECRET    long random string, also stored in Vault as payment_events_secret
 *   STRIPE_TAX_ENABLED       "true" once Stripe Tax is set up (origin address + a Texas registration)
 *   STRIPE_TAX_CODE_RENTAL / STRIPE_TAX_CODE_SALE / STRIPE_TAX_CODE_FEE   optional overrides
 * SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
 */
import Stripe from 'npm:stripe@23.1.0';
import { createClient } from 'npm:@supabase/supabase-js@2';

const secretKey = Deno.env.get('STRIPE_SECRET_KEY') ?? '';
if (!secretKey) throw new Error('STRIPE_SECRET_KEY is not set.');
if (/^(sk|rk)_live_/.test(secretKey) && Deno.env.get('STRIPE_ALLOW_LIVE') !== 'true') {
  throw new Error('Refusing a live Stripe key. Lendr is in sandbox mode; set STRIPE_ALLOW_LIVE=true to go live.');
}

export { Stripe };

export const stripe = new Stripe(secretKey, {
  httpClient: Stripe.createFetchHttpClient(),
  appInfo: { name: 'Lendr' },
});

export const cryptoProvider = Stripe.createSubtleCryptoProvider();

/** Service-role client: bypasses RLS. Only use it after checking who's asking. */
export const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

/** A client that acts as the signed-in person, so database functions see auth.uid(). */
export function userClient(authorization: string) {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
}

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** Compares secrets without leaking how much matched through timing. */
export function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
