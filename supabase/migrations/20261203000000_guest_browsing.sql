-- Lendr: browse without an account.
-- Guests (the anon role) can read live listings, save counts, and each person's name and photo, so
-- the home feed, search and listing pages work signed out. Everything else (bios, reviews, chats,
-- borrows, sales, shelves) stays signed-in only, and every write still needs an account.
-- Safe to re-run.

-- Newer Supabase projects don't grant tables to anon by default, so the policy alone isn't enough.
grant select on public.listings to anon;

drop policy if exists "listings: guests read" on public.listings;
create policy "listings: guests read" on public.listings for select to anon
  using (deleted_at is null and not paused);

-- Profiles: only these columns. Supabase grants anon every column by default, so take that back first.
revoke select on public.profiles from anon;
grant select (id, name, avatar_url, created_at) on public.profiles to anon;

drop policy if exists "profiles: guests read" on public.profiles;
create policy "profiles: guests read" on public.profiles for select to anon using (true);

-- Heart counts for Trending. Counts only, no one's identity.
grant execute on function public.save_counts() to anon;
