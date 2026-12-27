-- Weekly leaderboard: the villages of Google sign-ins, ranked by this week's contest points from the server's town.
create table if not exists public.village_names (
  user_id uuid primary key references auth.users(id) on delete cascade,
  -- shown to everyone; a rude one is deleted here by hand
  name text not null check (name = btrim(name) and char_length(name) between 3 and 20)
);

alter table public.village_names enable row level security;

create policy "Users can read own village name" on public.village_names for select using (auth.uid() = user_id);
-- guests hold an account too, so "signed in" is not enough
create policy "Google users can name their village" on public.village_names for insert
  with check (auth.uid() = user_id and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false));
create policy "Google users can rename their village" on public.village_names for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false));

revoke all on public.village_names from anon, authenticated;
grant select, insert, update on public.village_names to authenticated;
grant select, insert, update, delete on public.village_names to service_role;

-- The top 50 of a week, and the caller's own row wherever it is. Only names, places and points leave the database.
-- shortcut: ranks every named town on each call; add a stored score column and index when that is ever slow
create or replace function public.weekly_board(p_week bigint)
returns table (place bigint, name text, points bigint, me boolean)
language sql stable security definer set search_path = public as $$
  select * from (
    select row_number() over (order by (t.town -> 'league' ->> 'points')::bigint desc, t."at") as place,
           n.name,
           (t.town -> 'league' ->> 'points')::bigint as points,
           coalesce(n.user_id = auth.uid(), false) as me
    from village_names n
    join towns t on t.user_id = n.user_id
    join auth.users u on u.id = n.user_id
    where not coalesce(u.is_anonymous, false)
      and (t.town -> 'league' ->> 'week')::bigint = p_week
      and (t.town -> 'league' ->> 'points')::bigint > 0
  ) ranked
  where ranked.place <= 50 or ranked.me
  order by ranked.place;
$$;

revoke all on function public.weekly_board(bigint) from public;
grant execute on function public.weekly_board(bigint) to anon, authenticated;
