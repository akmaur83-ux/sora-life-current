-- Rollback for 0052_site_analytics.sql
drop function if exists public.site_analytics(integer);
drop function if exists public.track_site_event(text, text, text, text, text);
drop table if exists public.site_events;
drop table if exists public.site_salts;
