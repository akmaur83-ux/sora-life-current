-- Undo 0086: only Platinum and Ruby have a welcome film.
create or replace function public.membership_welcome_tiers()
returns text[] language sql immutable as $$ select array['platinum','royal']::text[] $$;
