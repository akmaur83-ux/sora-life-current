-- Undo 0087. Points already given stay in the ledger.
drop function if exists public.card_share_open(text, text, text, uuid);
drop function if exists public.card_share_page(text);
drop function if exists public.my_card_share(boolean);
drop function if exists public.card_share_state(uuid);
drop table if exists public.card_share_opens;
drop table if exists public.card_shares;
