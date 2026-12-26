-- ============================================================
-- 0089 (owner, 2026-12-26: "jitne customers hain unko hum pop up notification specific ek ek ke account mein bej ske ... kisi ne number
-- add nhi kiya to usko yeh notification beje ki number add kro, pop up type ya msg notification mein").
--  * the admin writes to one customer, or to the ones picked in Admin > Customers: into their bell, and if wanted as a pop-up that
--    shows once on their next visit;
--  * ask = 'phone': the pop-up has a box for their mobile number. Not sent to anyone whose number we have, nor twice while one waits,
--    and it stops showing as soon as the number is in;
--  * "{name}" in the words becomes the person's first name;
--  * the admin sees who has seen each message, and can take back one nobody has seen.
-- Same rules as 0068: people read only their own rows, every write is a function, links stay on our site.
-- Rollback: rollback/0089_personal_messages_down.sql
-- ============================================================
alter table public.user_notifications add column if not exists popup boolean not null default false;
alter table public.user_notifications add column if not exists popup_seen_at timestamptz;
alter table public.user_notifications add column if not exists ask text;
alter table public.user_notifications drop constraint if exists user_notifications_ask_check;
alter table public.user_notifications add constraint user_notifications_ask_check check (ask is null or ask in ('phone'));
create index if not exists user_notifications_popup_ix on public.user_notifications (user_id) where popup and popup_seen_at is null;

/** Write to these customers. { ok, sent, has_number, waiting } or { ok: false, reason }. */
create or replace function public.admin_notify_users(p_users uuid[], p_title text, p_body text, p_link text, p_popup boolean default true, p_ask text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t text := btrim(coalesce(p_title, '')); b text := nullif(btrim(coalesce(p_body, '')), ''); l text := nullif(btrim(coalesce(p_link, '')), '');
        u record; fn text; sent int := 0; known int := 0; waiting int := 0;
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if coalesce(array_length(p_users, 1), 0) not between 1 and 1000 then return jsonb_build_object('ok', false, 'reason', 'who'); end if;
  if length(t) not between 1 and 100 then return jsonb_build_object('ok', false, 'reason', 'title'); end if;
  if b is not null and length(b) > 360 then return jsonb_build_object('ok', false, 'reason', 'body'); end if;
  if l is not null and (length(l) > 300 or l !~ '^/([^/\\].*)?$') then return jsonb_build_object('ok', false, 'reason', 'link'); end if;
  if p_ask is not null and p_ask <> 'phone' then return jsonb_build_object('ok', false, 'reason', 'ask'); end if;
  for u in select id, raw_user_meta_data m from auth.users where id = any (p_users) loop
    if p_ask = 'phone' and public.account_reach_phone(u.id) is not null then known := known + 1; continue; end if;
    if p_ask = 'phone' and exists (select 1 from public.user_notifications n where n.user_id = u.id and n.ask = 'phone' and n.popup_seen_at is null and n.read_at is null
        and n.created_at > now() - interval '30 days') then waiting := waiting + 1; continue; end if;
    fn := left(coalesce(nullif(split_part(btrim(coalesce(nullif(u.m->>'sora_name', ''), nullif(u.m->>'full_name', ''), u.m->>'name', '')), ' ', 1), ''), 'there'), 20);
    insert into public.user_notifications (user_id, kind, title, body, link, popup, ask)
    values (u.id, 'message', left(replace(t, '{name}', fn), 120), left(replace(b, '{name}', fn), 400), coalesce(l, case when p_ask = 'phone' then '/account/profile' end), coalesce(p_popup, true) or p_ask is not null, p_ask);
    sent := sent + 1;
  end loop;
  return jsonb_build_object('ok', true, 'sent', sent, 'has_number', known, 'waiting', waiting);
end;
$$;

/** The pop-up waiting for you, oldest first, or null. */
create or replace function public.my_popup()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'link', n.link, 'ask', n.ask)
    from public.user_notifications n
   where n.user_id = auth.uid() and n.popup and n.popup_seen_at is null and n.read_at is null and n.created_at > now() - interval '30 days'
     and (n.ask is null or public.account_reach_phone(n.user_id) is null)
   order by n.id limit 1;
$$;

/** It was shown: never pop up again. With p_read it is read in the bell too; without, it stays there unread for later. */
create or replace function public.popup_seen(p_id bigint, p_read boolean default false)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  update public.user_notifications set popup_seen_at = coalesce(popup_seen_at, now()), read_at = case when p_read then coalesce(read_at, now()) else read_at end
   where id = p_id and user_id = auth.uid() and popup;
  return found;
end;
$$;

/** The last 100 messages to customers (or to one), and what became of each. */
create or replace function public.admin_user_messages(p_user uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]') from (
    select n.id, n.user_id, n.title, n.body, n.link, n.popup, n.ask, n.created_at, n.popup_seen_at, n.read_at, u.email,
           coalesce(nullif(u.raw_user_meta_data->>'sora_name', ''), nullif(u.raw_user_meta_data->>'full_name', ''), nullif(u.raw_user_meta_data->>'name', '')) as name,
           (n.ask = 'phone' and public.account_reach_phone(n.user_id) is not null) as answered
      from public.user_notifications n join auth.users u on u.id = n.user_id
     where n.kind = 'message' and (p_user is null or n.user_id = p_user) order by n.id desc limit 100) x);
end;
$$;

/** Take back a message its customer hasn't seen. */
create or replace function public.admin_message_withdraw(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  delete from public.user_notifications where id = p_id and kind = 'message' and read_at is null and popup_seen_at is null;
  return jsonb_build_object('ok', found);
end;
$$;

revoke all on function public.admin_notify_users(uuid[], text, text, text, boolean, text) from public, anon;
revoke all on function public.my_popup() from public, anon;
revoke all on function public.popup_seen(bigint, boolean) from public, anon;
revoke all on function public.admin_user_messages(uuid) from public, anon;
revoke all on function public.admin_message_withdraw(bigint) from public, anon;
grant execute on function public.admin_notify_users(uuid[], text, text, text, boolean, text) to authenticated;
grant execute on function public.my_popup() to authenticated;
grant execute on function public.popup_seen(bigint, boolean) to authenticated;
grant execute on function public.admin_user_messages(uuid) to authenticated;
grant execute on function public.admin_message_withdraw(bigint) to authenticated;
