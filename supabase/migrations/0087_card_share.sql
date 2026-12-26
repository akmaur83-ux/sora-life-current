-- ============================================================
-- 0087 (owner, 2026-12-26: "share your card with others ... 5 logo ko card share kroge to 10 sora points and points tabhi milenge
-- agar koi sora lifestyle ka link open krega"): a member shares their card film with their own link, /card/<code>.
--  * the link shows their name and tier only: no points, no dates, no contact;
--  * every 5 different people who open it give the member 10 SORA Points, at most 50 a calendar month (India time);
--  * a person counts once: one device id and one network, both kept only as salted hashes made on our server;
--  * the count is written by our server alone (service role); a browser can only read its own.
-- Rollback: rollback/0087_card_share_down.sql
-- ============================================================
create table if not exists public.card_shares (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[a-z2-9]{8}$'),
  created_at timestamptz not null default now()
);
create table if not exists public.card_share_opens (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  visitor text not null check (length(visitor) between 16 and 64),
  net text not null check (length(net) between 16 and 64),
  opened_at timestamptz not null default now(),
  paid_at timestamptz,
  unique (user_id, visitor), unique (user_id, net)
);
alter table public.card_shares enable row level security;
alter table public.card_share_opens enable row level security;
revoke all on public.card_shares, public.card_share_opens from anon, authenticated;

-- The numbers, in one place: 5 people, 10 points, 50 a month.
create or replace function public.card_share_state(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('need', 5, 'points', 10, 'month_cap', 50,
    'opens', (select count(*) from public.card_share_opens where user_id = p_user),
    'toward', (select count(*) from public.card_share_opens where user_id = p_user and paid_at is null),
    'month', (select count(*) / 5 * 10 from public.card_share_opens where user_id = p_user
               and paid_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'));
$$;
revoke all on function public.card_share_state(uuid) from public, anon, authenticated;

-- My link (made the first time I ask to share) and how it is doing. Active members only.
create or replace function public.my_card_share(p_make boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c text; abc constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
begin
  if uid is null then return null; end if;
  if not public.sora_points_member_active(uid) then return jsonb_build_object('ok', false, 'reason', 'inactive'); end if;
  select code into c from public.card_shares where user_id = uid;
  if c is null and p_make then
    for i in 1..8 loop
      select string_agg(substr(abc, 1 + (get_byte(b, g) % length(abc)), 1), '') into c from (select decode(md5(gen_random_uuid()::text), 'hex') b) x, generate_series(0, 7) g;
      begin insert into public.card_shares (user_id, code) values (uid, c) on conflict (user_id) do nothing; exit; exception when unique_violation then null; end;
    end loop;
    select code into c from public.card_shares where user_id = uid;
  end if;
  return jsonb_build_object('ok', true, 'code', c) || public.card_share_state(uid);
end;
$$;
revoke all on function public.my_card_share(boolean) from public, anon;
grant execute on function public.my_card_share(boolean) to authenticated;

-- What a friend sees: the name on the card and its tier, while the membership is active.
create or replace function public.card_share_page(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('ok', true, 'tier', m.tier, 'card_name', m.card_name)
    from public.card_shares s join public.membership_members m on m.user_id = s.user_id
   where s.code = lower(btrim(p_code)) and m.status = 'active' and m.expires_at > now()), jsonb_build_object('ok', false));
$$;
revoke all on function public.card_share_page(text) from public;
grant execute on function public.card_share_page(text) to anon, authenticated;

-- Somebody opened the link. Called by our server only, with hashes it made. The member's own opens never count.
create or replace function public.card_share_open(p_code text, p_visitor text, p_net text, p_viewer uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid; n int; st jsonb;
begin
  select user_id into uid from public.card_shares where code = lower(btrim(p_code));
  if uid is null or not public.sora_points_member_active(uid) then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  if p_viewer = uid then return jsonb_build_object('ok', false, 'reason', 'own'); end if;
  perform pg_advisory_xact_lock(hashtext('sora_points_' || uid::text));
  insert into public.card_share_opens (user_id, visitor, net) values (uid, p_visitor, p_net) on conflict do nothing;
  if not found then return jsonb_build_object('ok', true, 'counted', false); end if;
  st := public.card_share_state(uid);
  if (st->>'toward')::int >= 5 and (st->>'month')::int + 10 <= 50 then
    update public.card_share_opens set paid_at = now() where id in (select id from public.card_share_opens where user_id = uid and paid_at is null order by id limit 5);
    get diagnostics n = row_count;
    if n = 5 then
      insert into public.sora_points_ledger (user_id, delta, kind, note) values (uid, 10, 'bonus', '5 people opened your card');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'counted', true);
end;
$$;
revoke all on function public.card_share_open(text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.card_share_open(text, text, text, uuid) to service_role;
