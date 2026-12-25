-- The server's town (ADR-0006). A player may read their own row; only the `town` function writes it.
create table if not exists public.towns (
  user_id uuid primary key references auth.users(id) on delete cascade,
  town jsonb not null,
  revision bigint not null,
  "at" bigint not null,
  zone integer not null,
  undo jsonb,
  device text,
  seq bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.towns enable row level security;

create policy "Users can read own town"
  on public.towns
  for select
  using (auth.uid() = user_id);

revoke all on public.towns from anon, authenticated;
grant select on public.towns to authenticated;
grant select, insert, update, delete on public.towns to service_role;
