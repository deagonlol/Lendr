-- Brings back the missing-item fee cap: a lender's fee is more than the daily rate and at most
-- 10x it, as the pitch deck says. Undoes 20261114010000_uncap_missing_item_fee.sql.
-- Mirrors replacementValueFor and replacementValueError in src/lib/data/listings.ts.
--
-- Fees set above the cap while it was off are lowered to the cap. That's what borrowers would be
-- charged anyway (replacement_value_for applies the cap), and leaving them would make every later
-- update to those listings, like pausing one, fail the check. Borrows already requested keep the
-- fee stored on the borrow.

update public.listings
set replacement_value = price_per_day * 10
where replacement_value > price_per_day * 10;

alter table public.listings drop constraint listings_replacement_value_range;
alter table public.listings add constraint listings_replacement_value_range check (
  replacement_value is null
  or (replacement_value > price_per_day and replacement_value <= price_per_day * 10)
);

create or replace function public.replacement_value_for(listing public.listings)
returns numeric
language sql immutable
as $$
  select coalesce(
    listing.sale_price,
    least(listing.replacement_value, listing.price_per_day * 10),
    listing.price_per_day * 10
  );
$$;
