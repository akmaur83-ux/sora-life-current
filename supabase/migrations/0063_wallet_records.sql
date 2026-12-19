-- 0063 (2026-12-19, owner: "wallet mein sab details ache se add krna sab record vgera sab kuch").
-- Your full SORA Points record, read-only and only your own: every ledger line, newest first, a page at a time
-- (p_before = the last id you have), plus all-time totals and the date you applied, on the first page.
-- Nothing here writes, and nothing changes the balance or how points are spent.
create or replace function public.my_points_ledger(p_before bigint default null, p_limit int default 40)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); lim int := least(greatest(coalesce(p_limit, 40), 1), 100); rows jsonb; more boolean;
begin
  if uid is null then return null; end if;
  select coalesce(jsonb_agg(r order by r.id desc), '[]') into rows from (
    select id, delta, kind, note, created_at from public.sora_points_ledger
     where user_id = uid and (p_before is null or id < p_before)
     order by id desc limit lim) r;
  select exists (select 1 from public.sora_points_ledger where user_id = uid
    and id < coalesce((select min((x->>'id')::bigint) from jsonb_array_elements(rows) x), 0)) into more;
  return jsonb_build_object('rows', rows, 'more', more,
    'totals', case when p_before is null then (
      select jsonb_build_object(
        'balance', coalesce(sum(delta), 0),
        'earned', coalesce(sum(delta) filter (where delta > 0), 0),
        'used', coalesce(-sum(delta) filter (where kind = 'redeem'), 0),
        'expired', coalesce(-sum(delta) filter (where kind = 'expire'), 0),
        'adjusted', coalesce(-sum(delta) filter (where delta < 0 and kind not in ('redeem', 'expire')), 0),
        'entries', count(*),
        'first_at', min(created_at))
      from public.sora_points_ledger where user_id = uid) end,
    'applied_at', case when p_before is null then (
      select w.created_at from public.membership_members m join public.membership_waitlist w on w.id = m.application_id
       where m.user_id = uid) end);
end;
$$;
revoke all on function public.my_points_ledger(bigint, int) from public;
grant execute on function public.my_points_ledger(bigint, int) to authenticated;
