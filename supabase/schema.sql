create table if not exists public.user_libraries (
  user_id uuid primary key references auth.users (id) on delete cascade,
  favorites jsonb not null default '[]'::jsonb,
  favorite_songs jsonb not null default '[]'::jsonb,
  playlists jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_libraries enable row level security;

grant select, insert, update on public.user_libraries to authenticated;
revoke all on public.user_libraries from anon;

drop policy if exists "Users can read their own library" on public.user_libraries;
create policy "Users can read their own library"
  on public.user_libraries
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own library" on public.user_libraries;
create policy "Users can create their own library"
  on public.user_libraries
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own library" on public.user_libraries;
create policy "Users can update their own library"
  on public.user_libraries
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
