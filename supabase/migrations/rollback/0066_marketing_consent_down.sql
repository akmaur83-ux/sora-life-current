drop function if exists public.admin_marketing_history(text);
drop function if exists public.set_my_marketing(text, boolean, text);
drop function if exists public.my_marketing();
-- admin_customers: re-run 0065 before dropping marketing_ok.
drop function if exists public.marketing_ok(text, text);
drop table if exists public.marketing_consents;
