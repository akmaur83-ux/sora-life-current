-- Puts 0078 back. Refuses while anyone holds or has applied for a Platinum Royal seat.
do $$ begin
  if exists (select 1 from public.membership_members where tier = 'royal') or exists (select 1 from public.membership_waitlist where tier = 'royal') then raise exception 'Platinum Royal members or applications exist'; end if;
end $$;
delete from public.notification_broadcasts where audience = 'royal';
do $do$
declare f record; d text;
begin
  for f in select unnest(array['public.join_membership_waitlist(text,text,text)', 'public.membership_seats()', 'public.membership_member_manage(uuid,text,text,text)',
    'public.membership_add_member(text,text,text)', 'public.admin_notification_broadcast(text,text,text,text)', 'public.shop_may_open(uuid)',
    'public.membership_activate(bigint,text,text)', 'public.notify_due_reminders(uuid)', 'public.notify_on_waitlist_selected()', 'public.notify_on_membership_change()']) fn loop
    d := pg_get_functiondef(f.fn::regprocedure);
    d := replace(replace(replace(d, $a$'platinum', 'royal'$a$, $a$'platinum'$a$), $a$m.tier in ('platinum')$a$, $a$m.tier = 'platinum'$a$), 'public.membership_tier_name(', 'initcap(');
    execute d;
  end loop;
end $do$;
drop function public.membership_tier_name(text);
create or replace function public.membership_tier_seats(p_tier text) returns integer language sql immutable as $$
  select case p_tier when 'silver' then 1000 when 'gold' then 300 when 'platinum' then 50 else 0 end; $$;
create or replace function public.membership_tier_points(p_tier text) returns integer language sql immutable as $$
  select case p_tier when 'silver' then 700 when 'gold' then 2000 when 'platinum' then 4000 else 0 end; $$;
alter table public.membership_members drop constraint membership_members_tier_check, add constraint membership_members_tier_check check (tier in ('silver', 'gold', 'platinum'));
alter table public.membership_waitlist drop constraint membership_waitlist_tier_check, add constraint membership_waitlist_tier_check check (tier in ('silver', 'gold', 'platinum'));
alter table public.membership_welcome drop constraint membership_welcome_tier_check, add constraint membership_welcome_tier_check check (tier in ('silver', 'gold', 'platinum'));
alter table public.notification_broadcasts drop constraint notification_broadcasts_audience_check, add constraint notification_broadcasts_audience_check check (audience in ('everyone', 'members', 'silver', 'gold', 'platinum'));
