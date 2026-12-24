-- Takes Chirpy Pool's online rooms away. The game against Chirpy and on one phone goes on working.
do $$ declare f record; begin for f in select oid::regprocedure p from pg_proc where pronamespace = 'public'::regnamespace and proname in ('pool_do', 'pool_now', 'pool_match', 'pool_join', 'pool_open', 'pool_new', 'pool_begin', 'pool_view', 'pool_save', 'pool_int') loop execute format('drop function if exists %s cascade', f.p); end loop; end $$;
drop table if exists public.pool_seats; drop table if exists public.pool_rooms;
