/**
 * Lendr's pricing model. The person renting or buying pays a service fee on top, so lenders and
 * sellers keep 100% of their price. A rental is 15% plus $1.50. A sale is 10% plus $1.50. Late charges go
 * entirely to the lender.
 *
 * Fees aren't collected yet: people pay each other at pickup during the beta. Flip FEES_CHARGED
 * once in-app payment exists.
 */
export const FEES_CHARGED = false;

/**
 * Each fee is a percent of the price (`rate`) plus a flat service fee (`flat`). `minimum` is a floor
 * on the whole fee, not an amount added on top.
 */
export const RENTAL_FEE = { rate: 0.15, flat: 1.5, minimum: 0 } as const;
export const SALE_FEE = { rate: 0.1, flat: 1.5 } as const;
/** Late returns cost this many times the daily price per late day, capped at the item's value. */
export const LATE_FEE_MULTIPLIER = 1.5;

const cents = (amount: number) => Math.round(amount * 100) / 100;

export type PriceBreakdown = {
  /** What the lender or seller gets. */
  subtotal: number;
  /** Lendr's whole fee (percent + flat service fee), paid by the borrower or buyer. */
  fee: number;
  /** What the borrower or buyer pays. */
  total: number;
};

function breakdown(
  subtotal: number,
  { rate, flat, minimum = 0 }: { rate: number; flat: number; minimum?: number }
): PriceBreakdown {
  const base = cents(subtotal);
  if (base <= 0) return { subtotal: 0, fee: 0, total: 0 };
  const fee = Math.max(cents(base * rate + flat), minimum);
  return { subtotal: base, fee, total: cents(base + fee) };
}

export function rentalPrice(pricePerDay: number, days: number) {
  return breakdown(pricePerDay * days, RENTAL_FEE);
}

export function salePrice(price: number) {
  return breakdown(price, SALE_FEE);
}

export type FeeLine = { label: string; amount: number };

/**
 * The fee as the lines a payer sees, the way the pitch deck shows it: the percent ("Rental fee
 * (15%)") and the flat "Service fee". The lines always add up to `price.fee` (a raised minimum
 * shows up in the percent line).
 */
export function feeLines(price: PriceBreakdown, kind: 'rental' | 'sale'): FeeLine[] {
  if (price.fee <= 0) return [];
  const { rate, flat } = kind === 'rental' ? RENTAL_FEE : SALE_FEE;
  const percent = `${Math.round(rate * 100)}%`;
  return [
    { label: kind === 'rental' ? `Rental fee (${percent})` : `Sale fee (${percent})`, amount: cents(price.fee - flat) },
    { label: 'Service fee', amount: flat },
  ];
}

/** What a late return costs so far, which all goes to the lender. */
export function lateFee(pricePerDay: number, daysLate: number, itemValue?: number) {
  const fee = cents(pricePerDay * LATE_FEE_MULTIPLIER * Math.max(0, daysLate));
  return itemValue != null ? Math.min(fee, itemValue) : fee;
}
