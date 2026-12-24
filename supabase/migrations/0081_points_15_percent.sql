-- 0081 (owner, 2026-12-24: "30% ki jgah 15% kro points use and 499 ko 700 points gold wale ko 1600 points platinum ko 3000
-- points and ruby ko 7k"): SORA Points pay for up to 15% of an order (30% before), and the joining points are Silver 700,
-- Gold 1,600, Platinum 3,000, Ruby 7,000. Points already in anyone's wallet stay as they are; orders already placed are
-- untouched (their points are written on them). Grants are kept: create or replace does not change them.
create or replace function public.membership_tier_points(p_tier text) returns integer language sql immutable as $$
  select case p_tier when 'silver' then 700 when 'gold' then 1600 when 'platinum' then 3000 when 'royal' then 7000 else 0 end; $$;

create or replace function public.points_quote(p_user uuid, p_total numeric)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare act boolean; av int; cap int;
begin
  if p_user is null or p_total is null or p_total <= 0 then
    return jsonb_build_object('active', false, 'available', 0, 'cap', 0, 'usable', 0);
  end if;
  act := public.sora_points_member_active(p_user);
  av := public.sora_points_available(p_user);
  cap := floor(p_total * 0.15)::int;
  return jsonb_build_object('active', act, 'available', av, 'cap', cap,
    'usable', case when act then greatest(0, least(av, cap)) else 0 end);
end;
$$;
