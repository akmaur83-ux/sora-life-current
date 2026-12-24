-- 0080 (owner, 2026-12-24: "ruby card ka animation bnana hoga jaise platinum ka hai"): Ruby (id 'royal') has its welcome film
-- too, so approving a Ruby member, or moving someone up to Ruby, queues it exactly as Platinum's (0068/0070).
create or replace function public.membership_welcome_tiers()
returns text[] language sql immutable as $$ select array['platinum','royal']::text[] $$;
