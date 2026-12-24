-- Puts 0079 back.
create or replace function public.membership_tier_name(p_tier text) returns text language sql immutable as $$
  select case p_tier when 'royal' then 'Platinum Royal' else initcap(p_tier) end; $$;
