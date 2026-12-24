-- Undo 0080: only Platinum has a welcome film.
create or replace function public.membership_welcome_tiers()
returns text[] language sql immutable as $$ select array['platinum']::text[] $$;
