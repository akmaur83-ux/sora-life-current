-- 0078 (owner, 2026-12-24: "card 4999 ka hoga and isme 10k points honge ... live krdo"): a fourth membership above Platinum,
-- "Platinum Royal" (tier id 'royal'): 25 seats, 10,000 SORA Points on joining, the same three months. It carries every Platinum
-- benefit, so it can open a store too. Nothing about paying, points spending or existing members changes.
-- The bigger functions are edited in place from their live text, so nothing else in them can change; each edit must match.
alter table public.membership_members drop constraint membership_members_tier_check, add constraint membership_members_tier_check check (tier in ('silver', 'gold', 'platinum', 'royal'));
alter table public.membership_waitlist drop constraint membership_waitlist_tier_check, add constraint membership_waitlist_tier_check check (tier in ('silver', 'gold', 'platinum', 'royal'));
alter table public.membership_welcome drop constraint membership_welcome_tier_check, add constraint membership_welcome_tier_check check (tier in ('silver', 'gold', 'platinum', 'royal'));
alter table public.notification_broadcasts drop constraint notification_broadcasts_audience_check, add constraint notification_broadcasts_audience_check check (audience in ('everyone', 'members', 'silver', 'gold', 'platinum', 'royal'));

create or replace function public.membership_tier_seats(p_tier text) returns integer language sql immutable as $$
  select case p_tier when 'silver' then 1000 when 'gold' then 300 when 'platinum' then 50 when 'royal' then 25 else 0 end; $$;
create or replace function public.membership_tier_points(p_tier text) returns integer language sql immutable as $$
  select case p_tier when 'silver' then 700 when 'gold' then 2000 when 'platinum' then 4000 when 'royal' then 10000 else 0 end; $$;
/** What a tier is called in a message. */
create or replace function public.membership_tier_name(p_tier text) returns text language sql immutable as $$
  select case p_tier when 'royal' then 'Platinum Royal' else initcap(p_tier) end; $$;

do $do$
declare f record; d text; n text;
begin
  for f in select * from (values
      ('public.join_membership_waitlist(text,text,text)', $a$'silver', 'gold', 'platinum'$a$, $b$'silver', 'gold', 'platinum', 'royal'$b$),
      ('public.membership_seats()', $a$'silver', 'gold', 'platinum'$a$, $b$'silver', 'gold', 'platinum', 'royal'$b$),
      ('public.membership_member_manage(uuid,text,text,text)', $a$'silver', 'gold', 'platinum'$a$, $b$'silver', 'gold', 'platinum', 'royal'$b$),
      ('public.membership_add_member(text,text,text)', $a$'silver', 'gold', 'platinum'$a$, $b$'silver', 'gold', 'platinum', 'royal'$b$),
      ('public.admin_notification_broadcast(text,text,text,text)', $a$'silver', 'gold', 'platinum'$a$, $b$'silver', 'gold', 'platinum', 'royal'$b$),
      ('public.shop_may_open(uuid)', $a$m.tier = 'platinum'$a$, $b$m.tier in ('platinum', 'royal')$b$),
      ('public.membership_activate(bigint,text,text)', 'initcap(a.tier)', 'public.membership_tier_name(a.tier)'),
      ('public.notify_due_reminders(uuid)', 'initcap(m.tier)', 'public.membership_tier_name(m.tier)'),
      ('public.notify_on_waitlist_selected()', 'initcap(new.tier)', 'public.membership_tier_name(new.tier)'),
      ('public.notify_on_membership_change()', 'initcap(new.tier)', 'public.membership_tier_name(new.tier)')
    ) v(fn, was, now_) loop
    d := pg_get_functiondef(f.fn::regprocedure); n := replace(d, f.was, f.now_);
    if n = d then raise exception '0078: nothing to change in %', f.fn; end if;
    execute n;
  end loop;
end $do$;
