-- Rollback of 0057_membership_seats.sql: back to the 0054 waitlist (no statuses, no seats).
drop function if exists public.membership_application_decide(bigint, text);
drop function if exists public.membership_seats();
drop index if exists public.membership_waitlist_one_pending;
alter table public.membership_waitlist drop constraint if exists membership_waitlist_status_ck;
alter table public.membership_waitlist drop column if exists decided_at;
alter table public.membership_waitlist drop column if exists status;
drop function if exists public.membership_tier_seats(text);
-- join_membership_waitlist and membership_waitlist_admin: re-run 0054_membership_waitlist.sql to restore them.
