-- Payments follow changes of plans (run after 20261117000000_stripe_payments.sql).
--
-- Two ways a borrow's terms change after the request, both through respond_to_rental_proposal:
--   1. The borrower accepts the lender's counter-offer. That confirms the borrow, so it has to be
--      charged like accept_rental is. Before this, it confirmed the borrow with no payment.
--   2. Either person changes the dates of a confirmed (already paid) borrow. More days are charged
--      as a 'rental_change' payment; fewer days are partly refunded.
-- The payments Edge Function settles the money, marks the proposal payment_cleared_at, then
-- accepts it as the person answering. Once payments are required, accepting a proposal without
-- that mark is refused, so the app can't skip the charge.

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------

alter table public.payments drop constraint payments_kind_check;
alter table public.payments add constraint payments_kind_check check (kind in (
  'rental', 'rental_change', 'sale', 'late_fee', 'missing_item_fee'
));

alter table public.payments
  -- The change of plans a rental_change payment is for.
  add column proposal_id uuid references public.rental_proposals on delete set null,
  -- Partial refunds so far (when a paid borrow got shorter). The amount columns hold what's left.
  add column refunded_cents integer not null default 0 check (refunded_cents >= 0);

-- A borrow can have several changes of plans, so rental_change payments are one per proposal
-- instead of one per borrow.
drop index public.payments_one_live_rental_charge;
create unique index payments_one_live_rental_charge on public.payments (rental_id, kind)
  where rental_id is not null and kind <> 'rental_change'
    and status in ('creating', 'processing', 'succeeded', 'requires_action', 'disputed');
create unique index payments_one_live_proposal_charge on public.payments (proposal_id)
  where proposal_id is not null and status in ('creating', 'processing', 'succeeded', 'requires_action', 'disputed');

grant select (proposal_id, refunded_cents) on public.payments to authenticated;

-- ---------------------------------------------------------------------------
-- Proposals
-- ---------------------------------------------------------------------------

-- Set (by the payments Edge Function, as service role) once the money for accepting this proposal
-- is settled. People can't write it: rental_proposals only grants select.
alter table public.rental_proposals add column payment_cleared_at timestamptz;

-- Same as respond_to_rental_proposal in 20261111120000_rental_proposals.sql, plus: once payments
-- are required, accepting needs payment_cleared_at.
create or replace function public.respond_to_rental_proposal(target_id uuid, accept boolean)
returns public.rentals
language plpgsql security definer set search_path = ''
as $$
declare
  proposal public.rental_proposals;
  rental public.rentals;
begin
  select * into proposal from public.rental_proposals where id = target_id;
  if proposal.id is null then raise exception 'Proposal not found.'; end if;
  rental := public.rental_for_update(proposal.rental_id);
  perform public.assert_can_transact();
  if auth.uid() not in (rental.borrower_id, rental.lender_id) or auth.uid() = proposal.proposer_id then
    raise exception 'Only the other person can answer this.';
  end if;
  if proposal.status <> 'pending' then raise exception 'This proposal was already answered.'; end if;
  if rental.status not in ('requested', 'accepted') then raise exception 'This borrow can''t be changed anymore.'; end if;

  if not accept then
    update public.rental_proposals set status = 'declined', responded_at = now() where id = proposal.id;
    return rental;
  end if;

  if public.payments_required() and proposal.payment_cleared_at is null then
    raise exception 'Accept from the app so the payment goes through first.';
  end if;

  -- Dates may have been taken since it was proposed.
  perform public.assert_valid_rental_terms(
    rental, proposal.start_date, proposal.end_date, proposal.pickup_spot, proposal.pickup_time,
    proposal.return_time, proposal.price_per_day, true
  );
  update public.rentals set
    start_date = proposal.start_date, end_date = proposal.end_date, pickup_spot = proposal.pickup_spot,
    pickup_time = proposal.pickup_time, return_time = proposal.return_time,
    offered_price_per_day = proposal.price_per_day
  where id = rental.id;
  update public.rental_proposals set status = 'accepted', responded_at = now() where id = proposal.id;

  if rental.status = 'requested' then
    insert into public.rental_codes (rental_id, kind, holder_id, code) values
      (rental.id, 'pickup', rental.lender_id, (1000 + floor(random() * 9000))::int::text),
      (rental.id, 'return', rental.borrower_id, (1000 + floor(random() * 9000))::int::text);
    update public.rentals set status = 'accepted' where id = rental.id;
  end if;
  select * into rental from public.rentals where id = rental.id;
  return rental;
end;
$$;

revoke execute on function public.respond_to_rental_proposal(uuid, boolean) from public, anon;
