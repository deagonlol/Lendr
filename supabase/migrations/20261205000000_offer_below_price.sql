-- Let a borrower offer less than the listed daily price, not just more. The lender sees the offer
-- and can accept, decline, or propose other terms, as before. Only the offer checks change:
-- request_rental is otherwise the version in 20261114000000_missing_item_fee.sql, and
-- assert_valid_rental_terms (a borrower's edit or change of plans) the one in
-- 20261111120000_rental_proposals.sql.
create or replace function public.request_rental(
  target_listing_id uuid, start_on date, end_on date, spot text, offer_per_day numeric,
  pickup_at time default null, return_at time default null
)
returns public.rentals
language plpgsql security definer set search_path = ''
as $$
declare
  listing public.listings;
  created public.rentals;
begin
  perform public.assert_can_transact();
  select * into listing from public.listings where id = target_listing_id and deleted_at is null for update;
  if listing.id is null then
    raise exception 'Listing not found.';
  end if;
  if public.is_blocked_between(auth.uid(), listing.owner_id) then
    raise exception 'You can''t interact with this person.';
  end if;
  if listing.owner_id = auth.uid() then
    raise exception 'You can''t borrow your own item.';
  end if;
  if listing.sold_at is not null then
    raise exception 'This item has been sold.';
  end if;
  if listing.paused or public.is_restricted(listing.owner_id) then
    raise exception 'This item isn''t available to borrow right now.';
  end if;
  if not listing.rentable then
    raise exception 'This item is only for sale.';
  end if;
  if cardinality(listing.pickup_spots) > 0 and not (spot = any(listing.pickup_spots)) then
    raise exception 'Pick one of the lender''s pickup spots.';
  end if;
  if start_on < public.austin_now()::date then
    raise exception 'Pick a pickup date from today on.';
  end if;
  if pickup_at is not null and start_on + pickup_at <= public.austin_now() then
    raise exception 'Pick a pickup time that hasn''t passed yet.';
  end if;
  if end_on < start_on then
    raise exception 'The return date must be on or after the pickup date.';
  end if;
  if pickup_at is not null and return_at is not null and end_on = start_on and return_at <= pickup_at then
    raise exception 'For a one-day borrow, the return time has to be after the pickup time.';
  end if;
  if end_on - start_on + 1 > 14 then
    raise exception 'Borrows can be at most 14 days.';
  end if;
  -- Borrowers can offer less than the listed price as well as more; the lender decides.
  if offer_per_day is null or offer_per_day <= 0 then
    raise exception 'Offer a daily price above $0.';
  end if;
  if exists (
    select 1 from public.rentals
    where listing_id = listing.id and borrower_id = auth.uid() and status in ('requested', 'accepted', 'picked_up')
  ) then
    raise exception 'You already have an open borrow for this item.';
  end if;
  if exists (
    select 1 from public.rentals
    where listing_id = listing.id and status in ('accepted', 'picked_up')
      and start_date <= end_on and start_on <= end_date
  ) then
    raise exception 'It''s already booked for some of those dates.';
  end if;
  if exists (select 1 from unnest(listing.blocked_dates) d where d between start_on and end_on) then
    raise exception 'The owner isn''t lending it on some of those dates.';
  end if;

  insert into public.rentals (
    listing_id, borrower_id, lender_id, start_date, end_date, pickup_spot, offered_price_per_day,
    pickup_time, return_time, replacement_value
  )
  values (
    listing.id, auth.uid(), listing.owner_id, start_on, end_on, spot, offer_per_day,
    pickup_at, return_at, public.replacement_value_for(listing)
  )
  returning * into created;
  return created;
end;
$$;

create or replace function public.assert_valid_rental_terms(
  rental public.rentals, start_on date, end_on date, spot text, pickup_at time, return_at time,
  per_day numeric, by_lender boolean
)
returns void
language plpgsql stable security definer set search_path = ''
as $$
declare
  listing public.listings;
begin
  select * into listing from public.listings where id = rental.listing_id and deleted_at is null;
  if listing.id is null then raise exception 'This listing no longer exists.'; end if;
  if not listing.rentable then raise exception 'This item is only for sale.'; end if;
  if cardinality(listing.pickup_spots) > 0 and not (spot = any(listing.pickup_spots)) then
    raise exception 'Pick one of the lender''s pickup spots.';
  end if;
  if start_on < public.austin_now()::date then raise exception 'Pick a pickup date from today on.'; end if;
  if pickup_at is not null and start_on + pickup_at <= public.austin_now() then
    raise exception 'Pick a pickup time that hasn''t passed yet.';
  end if;
  if end_on < start_on then raise exception 'The return date must be on or after the pickup date.'; end if;
  if pickup_at is not null and return_at is not null and end_on = start_on and return_at <= pickup_at then
    raise exception 'For a one-day borrow, the return time has to be after the pickup time.';
  end if;
  if end_on - start_on + 1 > 14 then raise exception 'Borrows can be at most 14 days.'; end if;
  if per_day < 0 then raise exception 'The price can''t be negative.'; end if;
  if not by_lender and per_day <= 0 then
    raise exception 'Offer a daily price above $0.';
  end if;
  if exists (
    select 1 from public.rentals
    where id <> rental.id and listing_id = rental.listing_id and status in ('accepted', 'picked_up')
      and start_date <= end_on and start_on <= end_date
  ) then
    raise exception 'It''s already booked for some of those dates.';
  end if;
  if not by_lender and exists (select 1 from unnest(listing.blocked_dates) d where d between start_on and end_on) then
    raise exception 'The owner isn''t lending it on some of those dates.';
  end if;
end;
$$;
