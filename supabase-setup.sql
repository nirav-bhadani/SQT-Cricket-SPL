-- SPL Live: run this once in Supabase > SQL Editor > New query > Run.
-- One table, one row per match, the whole match stored as JSON.

create table if not exists public.matches (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.matches enable row level security;

grant select on public.matches to anon, authenticated;
grant insert, update on public.matches to authenticated;

-- Anyone can read the score
drop policy if exists "Anyone can read the score" on public.matches;
create policy "Anyone can read the score" on public.matches
  for select to anon, authenticated
  using (true);

-- Only the scorer account can write it
drop policy if exists "Scorer can insert" on public.matches;
create policy "Scorer can insert" on public.matches
  for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'scorer@spl-live.app');

drop policy if exists "Scorer can update" on public.matches;
create policy "Scorer can update" on public.matches
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'scorer@spl-live.app')
  with check ((auth.jwt() ->> 'email') = 'scorer@spl-live.app');

-- Live updates to everyone's phone
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'matches'
  ) then
    alter publication supabase_realtime add table public.matches;
  end if;
end $$;
