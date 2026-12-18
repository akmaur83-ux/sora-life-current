-- Rollback of 0058_sora_points_members.sql. Drops the wallet and the cards: export both tables first if anyone is a member.
drop function if exists public.membership_members_admin();
drop function if exists public.sora_points_adjust(uuid, int, text);
drop function if exists public.membership_activate(bigint, text, text);
drop function if exists public.my_membership();
drop function if exists public.sora_points_balance(uuid);
drop function if exists public.membership_tier_points(text);
drop table if exists public.sora_points_ledger;
drop table if exists public.membership_members;
