-- 0079 (owner, 2026-12-24: "ruby card name krdo iska"): the tier above Platinum is called Ruby. Its id stays 'royal'; only what people read changes.
create or replace function public.membership_tier_name(p_tier text) returns text language sql immutable as $$
  select case p_tier when 'royal' then 'Ruby' else initcap(p_tier) end; $$;
