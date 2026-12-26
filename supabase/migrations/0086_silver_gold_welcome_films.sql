-- 0086 (owner, 2026-12-26: "silver or gold ke liye welcome animation"): Silver and Gold have their welcome films too, so approving
-- a member of any tier, or moving someone up, queues that tier's film (0068/0070/0080). Existing members see nothing new.
create or replace function public.membership_welcome_tiers()
returns text[] language sql immutable as $$ select array['silver','gold','platinum','royal']::text[] $$;
