/**
 * Server copy of the pricing rules in src/lib/fees.ts (Edge Functions can't import from src/).
 * src/lib/__tests__/fees-server-test.ts checks the two agree, so change both together.
 * Everything here returns cents, which is what Stripe takes.
 */
const RENTAL_FEE = { rate: 0.15, flat: 0, minimum: 0.5 };
const SALE_FEE = { rate: 0.05, flat: 0.7, minimum: 0 };
const LATE_FEE_MULTIPLIER = 1.5;
/** Hours after the end of the return date before a borrow counts as late (LATE_GRACE_HOURS). */
export const LATE_GRACE_HOURS = 2;

const dollars = (amount: number) => Math.round(amount * 100) / 100;
const toCents = (amount: number) => Math.round(amount * 100);

export type Charge = { subtotalCents: number; feeCents: number };

function breakdown(subtotal: number, { rate, flat, minimum }: typeof RENTAL_FEE): Charge {
  const base = dollars(subtotal);
  if (base <= 0) return { subtotalCents: 0, feeCents: 0 };
  const fee = Math.max(dollars(base * rate + flat), minimum);
  return { subtotalCents: toCents(base), feeCents: toCents(fee) };
}

/** Inclusive day count, like rentalDays in src/lib/data/rentals.ts. Dates are YYYY-MM-DD. */
export function rentalDays(startDate: string, endDate: string) {
  const start = Date.UTC(...ymd(startDate));
  const end = Date.UTC(...ymd(endDate));
  return Math.round((end - start) / 86_400_000) + 1;
}

function ymd(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m - 1, d];
}

export function rentalCharge(pricePerDay: number, days: number) {
  return breakdown(pricePerDay * days, RENTAL_FEE);
}

export function saleCharge(price: number) {
  return breakdown(price, SALE_FEE);
}

/** Late fee in cents, all to the lender, capped at the item's value. */
export function lateFeeCents(pricePerDay: number, daysLate: number, itemValue?: number | null) {
  const fee = dollars(pricePerDay * LATE_FEE_MULTIPLIER * Math.max(0, daysLate));
  return toCents(itemValue != null ? Math.min(fee, itemValue) : fee);
}

/**
 * Whole days a return was late, like daysOverdue in src/lib/data/rentals.ts, but in Austin time
 * so it doesn't depend on the server's clock zone. 0 if it was back within the grace period.
 */
export function daysLate(endDate: string, returnedAt: Date) {
  const due = austinEndOfDay(endDate);
  if (returnedAt.getTime() <= due.getTime() + LATE_GRACE_HOURS * 3_600_000) return 0;
  return Math.max(1, Math.floor((returnedAt.getTime() - due.getTime()) / 86_400_000));
}

/** 23:59:59 on this date in America/Chicago, as an instant. */
export function austinEndOfDay(date: string) {
  const [y, m, d] = ymd(date);
  const guess = new Date(Date.UTC(y, m, d, 23, 59, 59));
  // Shift by Chicago's offset on that day (CST -6h, CDT -5h).
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    hour: 'numeric',
    hourCycle: 'h23',
    day: 'numeric',
  }).formatToParts(guess);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);
  const offsetHours = (day === d ? hour : hour - 24) - 23;
  return new Date(guess.getTime() - offsetHours * 3_600_000);
}
