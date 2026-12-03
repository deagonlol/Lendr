import { feeLines, lateFee, rentalPrice, salePrice } from '../fees';

describe('rentalPrice', () => {
  it('adds 15% + $1.50 on top and the lender keeps the full price', () => {
    expect(rentalPrice(6, 2)).toEqual({ subtotal: 12, fee: 3.3, total: 15.3 });
    expect(rentalPrice(10, 3)).toEqual({ subtotal: 30, fee: 6, total: 36 });
    expect(rentalPrice(10, 2)).toEqual({ subtotal: 20, fee: 4.5, total: 24.5 }); // the deck's example
  });

  it('always includes the $1.50 service fee on a small rental', () => {
    expect(rentalPrice(1, 1)).toEqual({ subtotal: 1, fee: 1.65, total: 2.65 });
  });

  it('rounds to cents', () => {
    expect(rentalPrice(4.33, 1)).toEqual({ subtotal: 4.33, fee: 2.15, total: 6.48 });
  });

  it('charges nothing for a free item', () => {
    expect(rentalPrice(0, 3)).toEqual({ subtotal: 0, fee: 0, total: 0 });
  });
});

describe('salePrice', () => {
  it('adds 10% + $1.50 on top and the seller keeps the full price', () => {
    expect(salePrice(20)).toEqual({ subtotal: 20, fee: 3.5, total: 23.5 });
    expect(salePrice(40)).toEqual({ subtotal: 40, fee: 5.5, total: 45.5 });
    expect(salePrice(1)).toEqual({ subtotal: 1, fee: 1.6, total: 2.6 });
  });
});

describe('lateFee', () => {
  it('is 1.5x the daily price per late day', () => {
    expect(lateFee(6, 2)).toBe(18);
  });

  it('is capped at the item value', () => {
    expect(lateFee(10, 10, 40)).toBe(40);
  });

  it('is zero when not late', () => {
    expect(lateFee(6, 0)).toBe(0);
  });
});

describe('feeLines', () => {
  it("splits a rental's fee into the percent and the service fee, like the deck", () => {
    expect(feeLines(rentalPrice(10, 2), 'rental')).toEqual([
      { label: 'Rental fee (15%)', amount: 3 },
      { label: 'Service fee', amount: 1.5 },
    ]);
  });

  it("splits a sale's fee the same way", () => {
    expect(feeLines(salePrice(40), 'sale')).toEqual([
      { label: 'Sale fee (10%)', amount: 4 },
      { label: 'Service fee', amount: 1.5 },
    ]);
  });

  it('always adds up to the whole fee after rounding', () => {
    const price = rentalPrice(4.33, 1);
    const sum = feeLines(price, 'rental').reduce((total, line) => total + line.amount, 0);
    expect(Math.round(sum * 100) / 100).toBe(price.fee);
  });

  it('has no lines for a free item', () => {
    expect(feeLines(rentalPrice(0, 3), 'rental')).toEqual([]);
  });
});
