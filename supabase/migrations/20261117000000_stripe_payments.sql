-- In-app payments with Stripe (Payments + Connect + Tax).
--
-- Money flow (Lendr is the merchant of record; "separate charges and transfers"):
--   1. Borrowers and buyers save a card (PaymentSheet in setup mode). Lenders and sellers set up
--      payouts with a Stripe connected account (Accounts v2, recipient configuration).
--   2. When the lender or seller accepts, the `payments` Edge Function charges the saved card for
--      price + service fee + sales tax, then runs accept_rental / accept_sale. Those refuse to run
--      without a successful payment once payment_settings.required is on.
--   3. Lendr holds the money until the handoff. `payment-events` (called by the trigger below)
--      transfers the lender's price on pickup, refunds cancelled or missed borrows, and charges
--      late fees and missing-item fees to the saved card. Lendr keeps the service fee and the tax.
--
-- Stripe ids and card details are only written by Edge Functions (service role). People can read
-- their own rows so the app can show "Visa ending 4242" and payment status.

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------

-- One row. Flip `required` to true (and FEES_CHARGED in src/lib/fees.ts) to turn payments on.
create table public.payment_settings (
  id boolean primary key default true check (id),
  required boolean not null default false
);
insert into public.payment_settings (id, required) values (true, false);
alter table public.payment_settings enable row level security;
revoke all on public.payment_settings from anon, authenticated;
create policy "payment_settings: read" on public.payment_settings for select to authenticated using (true);
grant select on public.payment_settings to authenticated;

create function public.payments_required()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select required from public.payment_settings where id), false);
$$;

-- ---------------------------------------------------------------------------
-- Per-person Stripe accounts
-- ---------------------------------------------------------------------------

create table public.payment_accounts (
  user_id uuid primary key references public.profiles on delete cascade,
  -- Paying: a Stripe Customer and the card saved on it for off-session charges.
  stripe_customer_id text unique,
  payment_method_id text,
  card_brand text,
  card_last4 text,
  -- Getting paid: a Stripe connected account (v2, recipient configuration).
  connect_account_id text unique,
  payouts_ready boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.payment_accounts enable row level security;
revoke all on public.payment_accounts from anon, authenticated;
create policy "payment_accounts: read own" on public.payment_accounts for select to authenticated
  using (auth.uid() = user_id);
grant select (user_id, card_brand, card_last4, payouts_ready, updated_at) on public.payment_accounts to authenticated;

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('rental', 'sale', 'late_fee', 'missing_item_fee')),
  rental_id uuid references public.rentals on delete set null,
  sale_id uuid references public.sales on delete set null,
  payer_id uuid not null references public.profiles,
  payee_id uuid not null references public.profiles,
  -- All amounts in cents. amount = subtotal + fee + tax. The payee gets subtotal.
  subtotal_cents integer not null check (subtotal_cents >= 0),
  fee_cents integer not null default 0 check (fee_cents >= 0),
  tax_cents integer not null default 0 check (tax_cents >= 0),
  amount_cents integer not null check (amount_cents >= 0),
  status text not null default 'creating' check (status in (
    -- creating: row reserved, PaymentIntent not confirmed yet
    -- requires_action: the card needs the payer (declined, or 3DS); they can retry from the app
    'creating', 'processing', 'succeeded', 'requires_action', 'failed', 'refunded', 'disputed'
  )),
  failure_message text,
  stripe_payment_intent_id text unique,
  stripe_charge_id text,
  tax_calculation_id text,
  tax_transaction_id text,
  transfer_status text not null default 'not_due' check (transfer_status in (
    -- not_due: still held (e.g. before pickup). waiting_for_account: the payee hasn't finished
    -- payout setup; sent as soon as they do.
    'not_due', 'waiting_for_account', 'sent', 'reversed', 'none'
  )),
  stripe_transfer_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((rental_id is null) <> (sale_id is null))
);
create index payments_rental_idx on public.payments (rental_id);
create index payments_sale_idx on public.payments (sale_id);
create index payments_payee_waiting_idx on public.payments (payee_id) where transfer_status = 'waiting_for_account';
-- At most one live charge of each kind per borrow or sale: stops double charges from double taps.
create unique index payments_one_live_rental_charge on public.payments (rental_id, kind)
  where rental_id is not null and status in ('creating', 'processing', 'succeeded', 'requires_action', 'disputed');
create unique index payments_one_live_sale_charge on public.payments (sale_id, kind)
  where sale_id is not null and status in ('creating', 'processing', 'succeeded', 'requires_action', 'disputed');

alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
create policy "payments: read own" on public.payments for select to authenticated
  using (auth.uid() in (payer_id, payee_id));
grant select (
  id, kind, rental_id, sale_id, payer_id, payee_id, subtotal_cents, fee_cents, tax_cents, amount_cents,
  status, failure_message, transfer_status, created_at, updated_at
) on public.payments to authenticated;

-- ---------------------------------------------------------------------------
-- Accepting requires payment (once payments are required)
-- ---------------------------------------------------------------------------

create function public.assert_paid(target_rental uuid, target_sale uuid)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.payments_required() then return; end if;
  if not exists (
    select 1 from public.payments
    where kind in ('rental', 'sale')
      and (rental_id = target_rental or sale_id = target_sale)
      and status in ('processing', 'succeeded')
  ) then
    raise exception 'Accept from the app so the payment goes through first.';
  end if;
end;
$$;

-- Same as accept_rental in 20261111210000_expire_old_requests.sql, plus assert_paid.
create or replace function public.accept_rental(target_id uuid)
returns public.rentals
language plpgsql security definer set search_path = ''
as $$
declare
  rental public.rentals := public.rental_for_update(target_id);
begin
  perform public.assert_can_transact();
  if auth.uid() <> rental.lender_id then raise exception 'Only the lender can accept.'; end if;
  if rental.status <> 'requested' then raise exception 'This request is no longer waiting for a response.'; end if;
  if rental.start_date < public.austin_now()::date then
    raise exception 'This request expired: its pickup day has passed. Send a counter-offer with new dates instead.';
  end if;
  if exists (
    select 1 from public.rentals
    where id <> rental.id and listing_id = rental.listing_id and status in ('accepted', 'picked_up')
      and start_date <= rental.end_date and rental.start_date <= end_date
  ) then
    raise exception 'You''ve already accepted another borrow for some of these dates.';
  end if;
  perform public.assert_paid(rental.id, null);

  -- The lender shows the pickup code; the borrower shows the return code.
  insert into public.rental_codes (rental_id, kind, holder_id, code) values
    (rental.id, 'pickup', rental.lender_id, (1000 + floor(random() * 9000))::int::text),
    (rental.id, 'return', rental.borrower_id, (1000 + floor(random() * 9000))::int::text);
  update public.rentals set status = 'accepted' where id = rental.id returning * into rental;
  return rental;
end;
$$;

-- Same as accept_sale in 20261023120000_sale_price.sql, plus assert_paid.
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

  update public.sales set status = 'accepted' where id = sale.id returning * into sale;
  update public.listings set sold_at = now() where id = sale.listing_id;
  update public.sales set status = 'declined'
  where listing_id = sale.listing_id and status = 'requested' and id <> sale.id;
  update public.rentals set status = 'declined'
  where listing_id = sale.listing_id and status = 'requested';
  return sale;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tell the payment-events Edge Function about borrow and sale status changes
-- ---------------------------------------------------------------------------
-- Secrets (Vault): payment_events_url (…/functions/v1/payment-events) and payment_events_secret
-- (same value as the PAYMENT_EVENTS_SECRET Edge Function secret). Without them nothing is sent.

create function public.notify_payment_events()
returns trigger
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  service_url text;
  events_secret text;
  kind text := case when tg_table_name = 'sales' then 'sale' else 'rental' end;
begin
  if new.status is not distinct from old.status then return new; end if;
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

create trigger rentals_notify_payment_events after update of status on public.rentals
  for each row execute function public.notify_payment_events();
create trigger sales_notify_payment_events after update of status on public.sales
  for each row execute function public.notify_payment_events();

-- Only the database calls these.
revoke execute on function public.payments_required() from public, anon, authenticated;
revoke execute on function public.assert_paid(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.notify_payment_events() from public, anon, authenticated;
