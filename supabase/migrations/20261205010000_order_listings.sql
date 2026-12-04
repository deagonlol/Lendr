-- The listings behind a person's own borrows and sales, including ones the normal read policy hides
-- (deleted, or paused by their owner, as happens when an item is reported lost). Without them, past
-- orders and notifications fall back to "item" and lose their photo. Read only, and only for
-- listings in a rental or sale this person is part of. The app keeps these apart from the browsable
-- listings, so a deleted listing never comes back in search.
create or replace function public.order_listings()
returns setof public.listings
language sql stable security definer set search_path = ''
as $$
  select l.*
  from public.listings l
  where (l.deleted_at is not null or l.paused)
    and l.id in (
      select r.listing_id from public.rentals r where auth.uid() in (r.borrower_id, r.lender_id)
      union
      select s.listing_id from public.sales s where auth.uid() in (s.buyer_id, s.seller_id)
    );
$$;

revoke all on function public.order_listings() from public, anon;
grant execute on function public.order_listings() to authenticated;
