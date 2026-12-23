-- Kampung Kita: Optional Cloud Save Table & Row Level Security (GDD §23.4)
create table if not exists public.game_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  save_data jsonb not null,
  schema_version integer not null,
  revision bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.game_saves enable row level security;

create policy "Users can read own save"
  on public.game_saves
  for select
  using (auth.uid() = user_id);

create policy "Users can insert own save"
  on public.game_saves
  for insert
  with check (auth.uid() = user_id);

create policy "Users can update own save"
  on public.game_saves
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Projects no longer expose new tables by default: signed-in players need the privilege as well as a policy.
grant select, insert, update on public.game_saves to authenticated;
