/**
 * Web stand-in for stripe-sheet.native.ts. Stripe's React Native SDK doesn't run on web, so
 * card and payment actions point people to the phone app.
 */
import { PaymentError } from './data/payments';

export const sheetSupported = false;

const appOnlyError = () => new PaymentError('Open Lendr on your phone to add a card or pay.');

export async function addCard(): Promise<{ brand: string; last4: string | null } | null> {
  throw appOnlyError();
}

export async function payOwed(_paymentId: string): Promise<boolean> {
  throw appOnlyError();
}
