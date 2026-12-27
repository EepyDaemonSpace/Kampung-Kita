-- Engagement events: anyone may add one, only the project owner can read them (SQL editor or table editor).
create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  player uuid not null,
  session uuid not null,
  event text not null check (event in ('game_loaded', 'game_started', 'session_1min', 'session_5min', 'session_15min', 'game_session_ended')),
  seconds integer not null check (seconds between 0 and 86400)
);

alter table public.analytics_events enable row level security;
create policy "Anyone can record an event" on public.analytics_events for insert to anon, authenticated with check (true);
revoke all on public.analytics_events from anon, authenticated;
-- the columns a browser may set: the time is always the server's
grant insert (player, session, event, seconds) on public.analytics_events to anon, authenticated;

-- One row a day (Indonesian time, WIB).
--   players    devices that opened the game
--   started    % of them that got past the start screens (conversion)
--   minutes    average time on screen per session
--   engaged    % of sessions that lasted a minute
--   d1, d7     % of the devices first seen that day that came back 1 and 7 days later; empty until that day is over
create or replace view public.analytics_summary with (security_invoker = true) as
with e as (
  select ("at" at time zone 'Asia/Jakarta')::date as day, player, session, event, seconds from public.analytics_events
),
sessions as (
  select min(day) as day, session, max(seconds) as seconds from e group by session
),
per_session as (
  select day,
         round(avg(seconds) / 60.0, 1) as minutes,
         round(100.0 * count(*) filter (where seconds >= 60) / count(*)) as engaged
  from sessions group by day
),
per_day as (
  select day,
         count(distinct player) as players,
         round(100.0 * count(distinct player) filter (where event = 'game_started') / count(distinct player)) as started
  from e group by day
),
firsts as (select player, min(day) as day from e group by player),
seen as (select distinct player, day from e),
retention as (
  select f.day,
         case when f.day + 1 < (now() at time zone 'Asia/Jakarta')::date
              then round(100.0 * count(d1.player) / count(*)) end as d1,
         case when f.day + 7 < (now() at time zone 'Asia/Jakarta')::date
              then round(100.0 * count(d7.player) / count(*)) end as d7
  from firsts f
  left join seen d1 on d1.player = f.player and d1.day = f.day + 1
  left join seen d7 on d7.player = f.player and d7.day = f.day + 7
  group by f.day
)
select p.day, p.players, p.started, s.minutes, s.engaged, r.d1, r.d7
from per_day p
left join per_session s using (day)
left join retention r using (day)
order by p.day desc;

revoke all on public.analytics_summary from anon, authenticated;
