create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  terms_version text not null check (length(terms_version) > 0),
  agreed_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select, insert, update on public.profiles to authenticated;

create policy read_own_profile on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy insert_own_profile on public.profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy update_own_profile on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
