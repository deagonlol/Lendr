-- Payments for sales with a pickup code (run after 20261204000000_sale_pickup.sql).
--
-- 1. accept_sale: 20261204000000_sale_pickup.sql replaced it after the payments migration, which
--    dropped the payment check. This is that version plus assert_paid again.
-- 2. Sales now have a handoff (the buyer enters the seller's code, which sets picked_up_at without
--    changing status). The seller is paid then, like a lender at pickup, so payment-events also
--    hears about picked_up_at changes.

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
  perform public.assert_paid(null, sale.id);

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

-- Same as notify_payment_events in 20261117000000_stripe_payments.sql, plus: a pickup (picked_up_at
-- set) counts as a change too. Rentals change status at pickup anyway; sales don't.
create or replace function public.notify_payment_events()
returns trigger
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  service_url text;
  events_secret text;
  kind text := case when tg_table_name = 'sales' then 'sale' else 'rental' end;
begin
  if new.status is not distinct from old.status and new.picked_up_at is not distinct from old.picked_up_at then
    return new;
  end if;
  select decrypted_secret into service_url from vault.decrypted_secrets where name = 'payment_events_url';
  select decrypted_secret into events_secret from vault.decrypted_secrets where name = 'payment_events_secret';
  if service_url is null or events_secret is null then return new; end if;
  perform net.http_post(
    url := service_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-payment-events-secret', events_secret),
    body := jsonb_build_object('kind', kind, 'id', new.id::text, 'from', old.status, 'to', new.status),
    timeout_milliseconds := 30000
  );
  return new;
end;
$$;
revoke execute on function public.notify_payment_events() from public, anon, authenticated;

drop trigger sales_notify_payment_events on public.sales;
create trigger sales_notify_payment_events after update of status, picked_up_at on public.sales
  for each row execute function public.notify_payment_events();
