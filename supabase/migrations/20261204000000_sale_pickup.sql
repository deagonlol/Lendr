-- Buying gets a handoff like borrowing: the buyer picks a pickup spot, day and time; accepting
-- gives the seller a 4-digit code; the buyer enters it at the meetup to finish the sale.
-- A buy request expires once its pickup day has passed (Austin time), like a borrow request.
-- Old app versions still work: request_sale's new arguments are optional.

alter table public.sales
  add column pickup_spot text check (pickup_spot is null or pickup_spot in (
    'Texas Union', 'PCL (Perry-Castañeda Library)', 'Gregory Gym', 'Jester Center',
    'Speedway Plaza', 'West Campus (Guadalupe & 24th)'
  )),
  add column pickup_date date,
  add column pickup_time time check (
    pickup_time is null
    or (pickup_time between '08:00' and '22:00' and extract(minute from pickup_time) in (0, 30))
  ),
  add column picked_up_at timestamptz;

-- The seller holds the code and shows it; only they can read it. Written by the functions below.
create table public.sale_codes (
  sale_id uuid primary key references public.sales on delete cascade,
  holder_id uuid not null references public.profiles on delete cascade,
  code text not null
);
alter table public.sale_codes enable row level security;
create policy "sale_codes: read held" on public.sale_codes for select to authenticated
  using (holder_id = auth.uid());
grant select on public.sale_codes to authenticated;

-- Sales accepted before this change get a code too, so they can finish the same way.
insert into public.sale_codes (sale_id, holder_id, code)
select id, seller_id, (1000 + floor(random() * 9000))::int::text
from public.sales
where status = 'accepted';

-- New columns, so the return type changes: drop and recreate.
drop function public.public_sales();
create function public.public_sales()
returns table (
  id uuid, listing_id uuid, buyer_id uuid, seller_id uuid, price numeric, status text, created_at timestamptz,
  pickup_spot text, pickup_date date, pickup_time time, picked_up_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.listing_id, s.buyer_id, s.seller_id, s.price, s.status, s.created_at,
         s.pickup_spot, s.pickup_date, s.pickup_time, s.picked_up_at
  from public.sales s
  where auth.uid() in (s.buyer_id, s.seller_id);
$$;
revoke execute on function public.public_sales() from public, anon;
grant execute on function public.public_sales() to authenticated;

-- Same checks as before, plus the meetup. A new signature, so drop the old one first.
drop function public.request_sale(uuid);
create function public.request_sale(
  target_listing_id uuid,
  spot text default null,
  pickup_on date default null,
  pickup_at time default null
)
returns public.sales
language plpgsql security definer set search_path = ''
as $$
declare
  listing public.listings;
  created public.sales;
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
    raise exception 'You can''t buy your own item.';
  end if;
  if listing.sold_at is not null then
    raise exception 'This item has been sold.';
  end if;
  if listing.paused or public.is_restricted(listing.owner_id) then
    raise exception 'This item isn''t available right now.';
  end if;
  if listing.sale_price is null then
    raise exception 'This item isn''t for sale.';
  end if;
  if exists (
    select 1 from public.sales
    where listing_id = listing.id and buyer_id = auth.uid() and status = 'requested'
  ) then
    raise exception 'You already asked to buy this item.';
  end if;
  if pickup_on is not null and pickup_on < public.austin_now()::date then
    raise exception 'Pick a pickup day from today on.';
  end if;
  if pickup_on is not null and pickup_on > public.austin_now()::date + 14 then
    raise exception 'Pick a pickup day in the next two weeks.';
  end if;

  insert into public.sales (listing_id, buyer_id, seller_id, price, pickup_spot, pickup_date, pickup_time)
  values (listing.id, auth.uid(), listing.owner_id, listing.sale_price, spot, pickup_on, pickup_at)
  returning * into created;
  return created;
end;
$$;
revoke execute on function public.request_sale(uuid, text, date, time) from public, anon;
grant execute on function public.request_sale(uuid, text, date, time) to authenticated;

-- Same as before, plus: an expired request can't be accepted, and accepting makes the code.
create or replace function public.accept_sale(target_id uuid)
returns public.sales
language plpgsql security definer set search_path = ''
as $$
declare
  sale public.sales;
  listing public.listings;
begin
  perform public.assert_can_transact();
  select * into sale from public.sales where id = target_id for update;
  if sale.id is null or auth.uid() not in (sale.buyer_id, sale.seller_id) then
    raise exception 'Buy request not found.';
  end if;
  if auth.uid() <> sale.seller_id then
    raise exception 'Only the seller can accept.';
  end if;
  if sale.status <> 'requested' then
    raise exception 'This request is no longer waiting for a response.';
  end if;
  if sale.pickup_date is not null and sale.pickup_date < public.austin_now()::date then
    raise exception 'This request expired: its pickup day has passed.';
  end if;

  select * into listing from public.listings where id = sale.listing_id for update;
  if listing.sold_at is not null then
    raise exception 'This item has been sold.';
  end if;
  if exists (
    select 1 from public.rentals
    where listing_id = sale.listing_id and status in ('accepted', 'picked_up')
  ) then
    raise exception 'Finish the current borrow first.';
  end if;

  insert into public.sale_codes (sale_id, holder_id, code)
  values (sale.id, sale.seller_id, (1000 + floor(random() * 9000))::int::text);
  update public.sales set status = 'accepted' where id = sale.id returning * into sale;
  update public.listings set sold_at = now() where id = sale.listing_id;
  update public.sales set status = 'declined'
  where listing_id = sale.listing_id and status = 'requested' and id <> sale.id;
  update public.rentals set status = 'declined'
  where listing_id = sale.listing_id and status = 'requested';
  return sale;
end;
$$;

-- The buyer enters the seller's code at the meetup. That finishes the sale.
create function public.confirm_sale_pickup(target_id uuid, entered_code text)
returns public.sales
language plpgsql security definer set search_path = ''
as $$
declare
  sale public.sales;
begin
  select * into sale from public.sales where id = target_id for update;
  if sale.id is null or auth.uid() not in (sale.buyer_id, sale.seller_id) then
    raise exception 'Buy request not found.';
  end if;
  if auth.uid() <> sale.buyer_id then
    raise exception 'The buyer enters the pickup code.';
  end if;
  if sale.status <> 'accepted' or sale.picked_up_at is not null then
    raise exception 'This sale isn''t waiting for pickup.';
  end if;
  if not exists (
    select 1 from public.sale_codes where sale_id = sale.id and code = trim(entered_code)
  ) then
    raise exception 'That code doesn''t match. Check the code on the seller''s screen.';
  end if;
  update public.sales set picked_up_at = now() where id = sale.id returning * into sale;
  return sale;
end;
$$;
revoke execute on function public.confirm_sale_pickup(uuid, text) from public, anon;
grant execute on function public.confirm_sale_pickup(uuid, text) to authenticated;
