-- Kepeng wallet and purchase ledger (GDD §17.5, ADR-0005). NOT YET RUN against any database.
-- Nothing is sold: no payment provider is connected, and the legal review (Task 57) comes first.
-- Money only ever enters through apply_purchase / apply_refund, which only the server role may call.

create table if not exists public.wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  -- may go negative after a refund; it is earned back and never blocks play (GDD §17.4)
  kepeng integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.wallet_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('purchase', 'refund', 'spend')),
  kepeng integer not null,
  amount_idr integer not null default 0,
  item text,
  provider text,
  provider_event_id text,
  created_at timestamptz not null default now(),
  -- a payment provider may deliver the same event many times; it counts once
  unique (provider, provider_event_id),
  -- a look is bought once
  unique (user_id, item)
);

alter table public.wallets enable row level security;
alter table public.wallet_events enable row level security;

create policy "Users can read own wallet" on public.wallets for select using (auth.uid() = user_id);
create policy "Users can read own wallet events" on public.wallet_events for select using (auth.uid() = user_id);
-- no insert or update policies: clients change money only through the functions below

create or replace function public.month_spend_idr(p_user uuid) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount_idr), 0)::integer from wallet_events
  where user_id = p_user and kind in ('purchase', 'refund') and created_at >= date_trunc('month', now());
$$;

create or replace function public.apply_purchase(p_user uuid, p_provider text, p_event text, p_kepeng integer, p_idr integer)
returns integer language plpgsql security definer set search_path = public as $$
begin
  if p_kepeng <= 0 or p_idr <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  insert into wallet_events (user_id, kind, kepeng, amount_idr, provider, provider_event_id)
  values (p_user, 'purchase', p_kepeng, p_idr, p_provider, p_event)
  on conflict (provider, provider_event_id) do nothing;
  if found then
    insert into wallets (user_id, kepeng) values (p_user, p_kepeng)
    on conflict (user_id) do update set kepeng = wallets.kepeng + p_kepeng, updated_at = now();
  end if;
  return (select kepeng from wallets where user_id = p_user);
end $$;

create or replace function public.apply_refund(p_provider text, p_event text, p_original_event text)
returns integer language plpgsql security definer set search_path = public as $$
declare bought wallet_events%rowtype;
begin
  select * into bought from wallet_events where provider = p_provider and provider_event_id = p_original_event and kind = 'purchase';
  if not found then raise exception 'PURCHASE_NOT_FOUND'; end if;
  insert into wallet_events (user_id, kind, kepeng, amount_idr, provider, provider_event_id)
  values (bought.user_id, 'refund', -bought.kepeng, -bought.amount_idr, p_provider, p_event)
  on conflict (provider, provider_event_id) do nothing;
  if found then
    update wallets set kepeng = kepeng - bought.kepeng, updated_at = now() where user_id = bought.user_id;
  end if;
  return (select kepeng from wallets where user_id = bought.user_id);
end $$;

-- Spending bought Kepeng on a look. The price is passed by the server, never trusted from a client.
create or replace function public.spend_kepeng(p_user uuid, p_item text, p_price integer)
returns integer language plpgsql security definer set search_path = public as $$
begin
  if p_price <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  update wallets set kepeng = kepeng - p_price, updated_at = now() where user_id = p_user and kepeng >= p_price;
  if not found then raise exception 'INSUFFICIENT_KEPENG'; end if;
  insert into wallet_events (user_id, kind, kepeng, item) values (p_user, 'spend', -p_price, p_item);
  return (select kepeng from wallets where user_id = p_user);
end $$;

revoke all on function public.month_spend_idr(uuid) from public, anon, authenticated;
revoke all on function public.apply_purchase(uuid, text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.apply_refund(text, text, text) from public, anon, authenticated;
revoke all on function public.spend_kepeng(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.month_spend_idr(uuid) to service_role;
grant execute on function public.apply_purchase(uuid, text, text, integer, integer) to service_role;
grant execute on function public.apply_refund(text, text, text) to service_role;
grant execute on function public.spend_kepeng(uuid, text, integer) to service_role;
