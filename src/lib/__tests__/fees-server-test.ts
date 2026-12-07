import { lateFee, rentalPrice, salePrice } from '../fees';
import {
  austinEndOfDay,
  daysLate,
  lateFeeCents,
  rentalCharge,
  rentalDays,
  saleCharge,
} from '../../../supabase/functions/_shared/fees';

const cents = (amount: number) => Math.round(amount * 100);

// The Edge Functions charge with their own copy of the pricing rules. These keep it in step
// with what the app shows people.
describe('server fee copy', () => {
  const prices = [0.5, 1, 3, 4.33, 6, 10, 12.5, 25, 49.99, 120];

  it('charges the same rental price the app shows', () => {
    for (const perDay of prices) {
      for (const days of [1, 2, 3, 7, 14]) {
        const app = rentalPrice(perDay, days);
        expect(rentalCharge(perDay, days)).toEqual({ subtotalCents: cents(app.subtotal), feeCents: cents(app.fee) });
      }
    }
  });

  it('charges the same sale price the app shows', () => {
    for (const price of prices) {
      const app = salePrice(price);
      expect(saleCharge(price)).toEqual({ subtotalCents: cents(app.subtotal), feeCents: cents(app.fee) });
    }
  });

  it('charges the same late fee the app shows', () => {
    for (const perDay of prices) {
      for (const late of [1, 2, 5, 30]) {
        expect(lateFeeCents(perDay, late, 60)).toBe(cents(lateFee(perDay, late, 60)));
        expect(lateFeeCents(perDay, late)).toBe(cents(lateFee(perDay, late)));
      }
    }
  });

  it('counts borrow days inclusively', () => {
    expect(rentalDays('2026-11-20', '2026-11-20')).toBe(1);
    expect(rentalDays('2026-10-31', '2026-11-03')).toBe(4); // across the DST change
  });

  it('measures lateness in Austin time with a 2-hour grace period', () => {
    // Nov 20 2026 is CST (UTC-6): due 05:59:59 UTC on Nov 21.
    expect(austinEndOfDay('2026-11-20').toISOString()).toBe('2026-11-21T05:59:59.000Z');
    // Jul 1 2026 is CDT (UTC-5).
    expect(austinEndOfDay('2026-07-01').toISOString()).toBe('2026-07-02T04:59:59.000Z');
    expect(daysLate('2026-11-20', new Date('2026-11-21T07:00:00Z'))).toBe(0);
    expect(daysLate('2026-11-20', new Date('2026-11-21T08:30:00Z'))).toBe(1);
    expect(daysLate('2026-11-20', new Date('2026-11-23T07:00:00Z'))).toBe(2);
  });
});
