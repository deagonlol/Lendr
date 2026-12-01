/**
 * Stripe's PaymentSheet on iOS and Android. Web uses stripe-sheet.ts, which says to use the app.
 * Needs a development build (`npx expo run:ios` / `eas build --profile development`).
 */
import { initPaymentSheet, initStripe, presentPaymentSheet } from '@stripe/stripe-react-native';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';

import { Colors } from '@/constants/theme';
import { callPayments, PaymentError, STRIPE_PUBLISHABLE_KEY } from './data/payments';

let initialized: Promise<void> | null = null;

function ensureStripe() {
  if (!STRIPE_PUBLISHABLE_KEY) {
    throw new PaymentError('Payments aren’t set up in this build (missing EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY).');
  }
  initialized ??= initStripe({
    publishableKey: STRIPE_PUBLISHABLE_KEY,
    // Brings people back to Lendr after a bank asks them to confirm a payment in the browser.
    urlScheme: Constants.appOwnership === 'expo' ? Linking.createURL('/--/') : Linking.createURL(''),
  });
  return initialized;
}

const returnURL = () => Linking.createURL('stripe-redirect');

const appearance = {
  colors: {
    primary: Colors.accent,
    background: Colors.background,
    componentBackground: Colors.backgroundElement,
    componentBorder: Colors.border,
    primaryText: Colors.text,
    secondaryText: Colors.textSecondary,
  },
};

export const sheetSupported = true;

/**
 * Saves a card that Lendr charges when a request is accepted and for late or missing-item fees.
 * Returns the saved card, or null if the person closed the sheet.
 */
export async function addCard(): Promise<{ brand: string; last4: string | null } | null> {
  await ensureStripe();
  const setup = await callPayments<{
    customerId: string;
    customerSessionClientSecret: string;
    setupIntentClientSecret: string;
  }>('card-setup');

  const init = await initPaymentSheet({
    merchantDisplayName: 'Lendr',
    customerId: setup.customerId,
    customerSessionClientSecret: setup.customerSessionClientSecret,
    setupIntentClientSecret: setup.setupIntentClientSecret,
    returnURL: returnURL(),
    appearance,
    style: 'alwaysDark',
  });
  if (init.error) throw new PaymentError(init.error.message);

  const result = await presentPaymentSheet();
  if (result.error) {
    if (result.error.code === 'Canceled') return null;
    throw new PaymentError(result.error.message);
  }
  const setupIntentId = setup.setupIntentClientSecret.split('_secret_')[0];
  const saved = await callPayments<{ saved: boolean; card?: { brand: string; last4: string | null } }>('card-saved', {
    setupIntentId,
  });
  return saved.card ?? null;
}

/** Pays a late or missing-item fee whose automatic charge didn't go through. True if paid. */
export async function payOwed(paymentId: string): Promise<boolean> {
  await ensureStripe();
  const owed = await callPayments<{
    customerId: string;
    customerSessionClientSecret: string;
    paymentIntentClientSecret: string;
  }>('pay-owed', { paymentId });

  const init = await initPaymentSheet({
    merchantDisplayName: 'Lendr',
    customerId: owed.customerId,
    customerSessionClientSecret: owed.customerSessionClientSecret,
    paymentIntentClientSecret: owed.paymentIntentClientSecret,
    returnURL: returnURL(),
    appearance,
    style: 'alwaysDark',
  });
  if (init.error) throw new PaymentError(init.error.message);
  const result = await presentPaymentSheet();
  if (result.error) {
    if (result.error.code === 'Canceled') return false;
    throw new PaymentError(result.error.message);
  }
  return true;
}
