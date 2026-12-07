-- ============================================================
-- 0052 · Site analytics in the admin (owner, 2026-12-07: "humari site ke admin mein kuch aisa same system bn
-- sakta hai kya" → "1 kro"). Our own Vercel-style visitor counts, plus the shop funnel Vercel cannot see.
--
-- Privacy, as Vercel's: no cookies, no names, no phone, no IP stored. The browser keeps a random id that it
-- replaces every day; the server stores only an md5 of it with a salt that also changes every day, so a
-- visitor cannot be followed from one day to the next. Kept 120 days.
--
--   * site_events  — one row per page shown (kind 'view'), product page ('product'), add to cart ('cart')
--                    and checkout opened ('checkout'). Orders come from the orders table itself.
--                    Nobody reads or writes it directly; only the two functions below.
--   * track_site_event(...)  — anyone may call; it drops bots (User-Agent), signed-in admins, malformed
--                    input, and more than 400 events a visitor a day. Never raises.
--   * site_analytics(days)   — admin only: one JSON object with everything the Insights page draws.
-- Rollback: rollback/0052_site_analytics_down.sql
-- ============================================================
create table if not exists public.site_salts (
  day  date primary key,
  salt text not null default encode(extensions.gen_random_bytes(16), 'hex')
);
alter table public.site_salts enable row level security;
revoke all on public.site_salts from anon, authenticated;

create table if not exists public.site_events (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  day      date not null default (now() at time zone 'Asia/Kolkata')::date,
  visitor  text not null,
  session  text not null,
  kind     text not null check (kind in ('view', 'product', 'cart', 'checkout')),
  path     text not null,
  source   text not null default 'direct',
  device   text not null default 'desktop' check (device in ('mobile', 'tablet', 'desktop')),
  country  text
);
create index if not exists site_events_day_idx on public.site_events (day, kind);
create index if not exists site_events_visitor_idx on public.site_events (day, visitor);
alter table public.site_events enable row level security;
revoke all on public.site_events from anon, authenticated;

create or replace function public.track_site_event(p_kind text, p_path text, p_vid text, p_sid text, p_source text default null)
returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  h      json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  ua     text := lower(coalesce(h->>'user-agent', ''));
  today  date := (now() at time zone 'Asia/Kolkata')::date;
  s      text;
  v      text;
  dev    text;
  src    text;
begin
  if p_kind not in ('view', 'product', 'cart', 'checkout') then return; end if;
  if p_vid !~ '^[a-z0-9]{8,40}$' or p_sid !~ '^[a-z0-9]{8,40}$' then return; end if;
  if ua = '' or ua ~ '(bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|whatsapp|curl|wget|python|axios|node-fetch|go-http|java/|okhttp|monitor|uptime|scrapy|phantom|selenium|playwright|puppeteer)' then return; end if;
  if auth.uid() is not null and public.is_sora_admin() then return; end if;

  insert into public.site_salts (day) values (today) on conflict (day) do nothing;
  select salt into s from public.site_salts where day = today;
  v := md5(s || ':' || p_vid);
  if (select count(*) from public.site_events where day = today and visitor = v) >= 400 then return; end if;

  dev := case when ua ~ '(ipad|tablet)' then 'tablet' when ua ~ '(mobi|android|iphone)' then 'mobile' else 'desktop' end;
  src := lower(coalesce(nullif(trim(p_source), ''), 'direct'));
  src := case
    when src ~ '(instagram|^ig$)' then 'instagram'
    when src ~ 'facebook|fb\.' then 'facebook'
    when src ~ 'whatsapp|wa\.me' then 'whatsapp'
    when src ~ 'google' then 'google'
    when src ~ 'youtube|youtu\.be' then 'youtube'
    when src ~ 'bing|duckduckgo|yahoo' then 'other search'
    when src ~ '^[a-z0-9.-]{1,80}$' then src
    else 'other' end;

  insert into public.site_events (day, visitor, session, kind, path, source, device, country)
  values (today, v, md5(s || ':' || p_sid), p_kind, left(split_part(p_path, '?', 1), 200), src, dev,
          nullif(upper(left(coalesce(h->>'cf-ipcountry', h->>'x-vercel-ip-country', ''), 2)), ''));
exception when others then
  return;
end;
$$;
revoke all on function public.track_site_event(text, text, text, text, text) from public;
grant execute on function public.track_site_event(text, text, text, text, text) to anon, authenticated;

create or replace function public.site_analytics(days integer default 7)
returns json
language plpgsql security definer set search_path = public as $$
declare
  n     integer := least(greatest(coalesce(days, 7), 1), 90);
  since date := (now() at time zone 'Asia/Kolkata')::date - (n - 1);
  out   json;
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  -- 120 days are kept; older rows and old salts go whenever an admin opens the page (no cron needed).
  delete from public.site_events where day < (now() at time zone 'Asia/Kolkata')::date - 120;
  delete from public.site_salts where day < (now() at time zone 'Asia/Kolkata')::date - 2;
  with e as (select * from public.site_events where day >= since),
  sessions as (
    select session, count(*) filter (where kind = 'view') as views,
           bool_or(kind = 'product') as p, bool_or(kind = 'cart') as c, bool_or(kind = 'checkout') as k
    from e group by session
  ),
  ords as (
    select count(*) as cnt from public.orders o
    where (o.created_at at time zone 'Asia/Kolkata')::date >= since
      and (o.payment_method = 'cod' or o.payment_status = 'paid')
  )
  select json_build_object(
    'days', n,
    'visitors', (select count(distinct (day, visitor)) from e),
    'views', (select count(*) from e where kind = 'view'),
    'sessions', (select count(*) from sessions),
    'bounce', (select case when count(*) = 0 then 0 else round(100.0 * count(*) filter (where views <= 1) / count(*)) end from sessions),
    'by_day', (select coalesce(json_agg(x order by x.day), '[]') from (
        select g::date as day,
               (select count(distinct visitor) from e where e.day = g::date) as visitors,
               (select count(*) from e where e.day = g::date and kind = 'view') as views
        from generate_series(since, since + (n - 1), interval '1 day') g) x),
    'sources', (select coalesce(json_agg(x), '[]') from (
        select source, count(distinct (day, visitor)) as visitors from e group by source order by 2 desc limit 10) x),
    'devices', (select coalesce(json_agg(x), '[]') from (
        select device, count(distinct (day, visitor)) as visitors from e group by device order by 2 desc) x),
    'countries', (select coalesce(json_agg(x), '[]') from (
        select coalesce(country, '?') as country, count(distinct (day, visitor)) as visitors from e group by 1 order by 2 desc limit 8) x),
    'pages', (select coalesce(json_agg(x), '[]') from (
        select path, count(*) as views, count(distinct (day, visitor)) as visitors from e where kind = 'view' group by path order by 2 desc limit 15) x),
    'funnel', json_build_object(
        'visited', (select count(*) from sessions),
        'product', (select count(*) from sessions where p),
        'cart', (select count(*) from sessions where c),
        'checkout', (select count(*) from sessions where k),
        'orders', (select cnt from ords))
  ) into out;
  return out;
end;
$$;
revoke all on function public.site_analytics(integer) from public;
grant execute on function public.site_analytics(integer) to authenticated;
