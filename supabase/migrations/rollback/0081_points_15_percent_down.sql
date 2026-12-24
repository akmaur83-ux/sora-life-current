-- Undo 0081: 30% of an order, and 700 / 2,000 / 4,000 / 10,000 joining points.
create or replace function public.membership_tier_points(p_tier text) returns integer language sql immutable as $$
  select case p_tier when 'silver' then 700 when 'gold' then 2000 when 'platinum' then 4000 when 'royal' then 10000 else 0 end; $$;

create or replace function public.points_quote(p_user uuid, p_total numeric)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare act boolean; av int; cap int;
begin
  if p_user is null or p_total is null or p_total <= 0 then
    return jsonb_build_object('active', false, 'available', 0, 'cap', 0, 'usable', 0);
  end if;
  act := public.sora_points_member_active(p_user);
  av := public.sora_points_available(p_user);
  cap := floor(p_total * 0.30)::int;
  return jsonb_build_object('active', act, 'available', av, 'cap', cap,
    'usable', case when act then greatest(0, least(av, cap)) else 0 end);
end;
$$;
