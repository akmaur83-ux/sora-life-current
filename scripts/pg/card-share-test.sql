\set ON_ERROR_STOP on
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000a1','a1@example.com'),('00000000-0000-0000-0000-0000000000a2','a2@example.com');
insert into membership_members(user_id,tier,serial,card_name,expires_at,status) values ('00000000-0000-0000-0000-0000000000a1','gold',41,'Asha S',now()+interval '1 month','active');
do $$
declare j jsonb; c text; o uuid := '00000000-0000-0000-0000-0000000000a1'; h text := repeat('a',20);
begin
  assert public.my_card_share(true) is null, 'signed out';
  perform set_config('t.uid','00000000-0000-0000-0000-0000000000a2',true); assert public.my_card_share(true)->>'reason'='inactive';
  perform set_config('t.uid',o::text,true);
  assert public.my_card_share(false)->>'code' is null, 'no link until they ask'; j := public.my_card_share(true); c := j->>'code';
  assert c ~ '^[a-z2-9]{8}$', c; assert public.my_card_share(true)->>'code'=c;
  assert public.card_share_page(upper(c)) = '{"ok":true,"tier":"gold","card_name":"Asha S"}'::jsonb; assert public.card_share_page('nope')='{"ok":false}'::jsonb;
  assert public.card_share_open(c,h||'own',h||'own',o)->>'reason'='own';
  for i in 1..4 loop assert (public.card_share_open(c,h||i,h||i))->>'counted'='true'; end loop;
  assert (public.card_share_open(c,h||'1',h||'99'))->>'counted'='false', 'same device'; assert (public.card_share_open(c,h||'99',h||'2'))->>'counted'='false', 'same network';
  assert (select coalesce(sum(delta),0) from sora_points_ledger where user_id=o)=0, 'nothing before five';
  perform public.card_share_open(c,h||'5',h||'5'); assert (select sum(delta) from sora_points_ledger where user_id=o)=10;
  j := public.my_card_share(); assert (j->>'toward')::int=0 and (j->>'month')::int=10 and (j->>'opens')::int=5, j::text;
  for i in 6..60 loop perform public.card_share_open(c,h||i,h||i); end loop;
  assert (select sum(delta) from sora_points_ledger where user_id=o)=50, 'fifty a month at most';
  update card_share_opens set paid_at=paid_at-interval '40 days' where paid_at is not null; perform public.card_share_open(c,h||'61',h||'61');
  assert (select sum(delta) from sora_points_ledger where user_id=o)=60, 'next month counts again';
  update membership_members set expires_at=now()-interval '1 day' where user_id=o; assert public.card_share_open(c,h||'70',h||'70')->>'reason'='missing'; assert public.card_share_page(c)='{"ok":false}'::jsonb;
  assert not has_function_privilege('anon','public.card_share_open(text,text,text,uuid)','execute') and not has_function_privilege('authenticated','public.card_share_open(text,text,text,uuid)','execute') and not has_function_privilege('authenticated','public.card_share_state(uuid)','execute');
  assert not has_table_privilege('authenticated','public.card_share_opens','select');
end $$;
select 'all passed' as result;
