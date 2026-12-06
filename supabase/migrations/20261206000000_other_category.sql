-- "Other" as a listing type, for pieces that fit none of the others. The app has it in CATEGORIES
-- (src/lib/data/types.ts); run this before shipping that, or posting an "Other" listing fails.
-- Only widens the allowed list, so every existing listing still passes.

-- Drop the old check on category, whatever Postgres named it.
do $$
declare
  name text;
begin
  for name in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.listings'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) like '%category%'
  loop
    execute format('alter table public.listings drop constraint %I', name);
  end loop;
end $$;

alter table public.listings add constraint listings_category_check check (category in (
  'Tops', 'Bottoms', 'Dresses', 'Suits & Blazers', 'Outerwear', 'Shoes', 'Accessories', 'Costumes', 'Other'
));
