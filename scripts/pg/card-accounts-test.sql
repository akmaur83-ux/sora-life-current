-- 0085: cards belong to accounts. Runs against a scratch database with the stubs loaded.
\set ON_ERROR_STOP on
insert into auth.users(id,email,phone,phone_confirmed_at) values
 ('00000000-0000-0000-0000-000000000001','asha@example.com',null,null),
 ('00000000-0000-0000-0000-000000000002',null,'919876543210',now()),
 ('00000000-0000-0000-0000-000000000003','ravi@example.com','919811111111',null),
 ('00000000-0000-0000-0000-000000000004','meera@example.com',null,null);
do $$
declare j jsonb; a bigint;
begin
  assert (public.join_membership_waitlist('gold','X','9000000001'))->>'reason' = 'signin', 'signed out is refused';
  assert (select count(*) from membership_waitlist) = 0;
  perform set_config('t.uid','00000000-0000-0000-0000-000000000001',true);
  assert (public.join_membership_waitlist('gold','Asha','+91 90000 00001'))->>'ok' = 'true';
  assert (public.join_membership_waitlist('gold','Asha','90000 00001'))->>'already' = 'true';
  assert (public.join_membership_waitlist('silver','Asha','asha@example.com'))->>'reason' = 'pending', 'one waiting application per account';
  begin perform public.membership_waitlist_admin(); raise exception 'open'; exception when others then assert sqlerrm = 'admin only'; end;
  -- an old application made signed out, with a mobile no account has
  insert into membership_waitlist(tier,name,contact,status) values ('gold','Old','9111111111','selected') returning id into a;
  perform set_config('t.admin','1',true);
  j := public.membership_waitlist_admin()->'rows';
  assert exists (select 1 from jsonb_array_elements(j) r where r->>'name'='Asha' and r->>'account'='asha@example.com' and (r->>'has_account')::bool);
  assert exists (select 1 from jsonb_array_elements(j) r where r->>'name'='Old' and not (r->>'has_account')::bool);
  assert (public.membership_activate(a,null,null))->>'reason' = 'no_account';
  assert (public.membership_activate(a,'9811111111',null))->>'reason' = 'no_account', 'an unconfirmed number never matches';
  assert (public.membership_activate(a,'98765 43210',null))->>'ok' = 'true', 'found by confirmed mobile';
  assert (select user_id from membership_members where application_id=a) = '00000000-0000-0000-0000-000000000002';
  assert exists (select 1 from jsonb_array_elements(public.membership_members_admin()) r where r->>'email'='+919876543210');
  -- the linked account is used with no email typed
  update membership_waitlist set status='selected' where name='Asha' returning id into a;
  assert (public.membership_activate(a,null,'Asha S'))->>'ok' = 'true';
  assert (select user_id from membership_members where application_id=a) = '00000000-0000-0000-0000-000000000001';
  assert (public.membership_activate(a,null,null))->>'reason' = 'already';
  -- add directly, by email
  assert (public.membership_add_member('MEERA@example.com','silver','Meera'))->>'ok' = 'true';
  assert (public.membership_add_member('9876543210','silver','Z'))->>'reason' = 'already';
  assert (public.membership_add_member('nobody@example.com','silver','Z'))->>'reason' = 'no_account';
  assert (select count(*) from sora_points_ledger where kind='join') = 3;
  assert not has_function_privilege('anon','public.account_by_contact(text)','execute') and not has_function_privilege('authenticated','public.account_by_contact(text)','execute');
end $$;
select 'all passed' as result;
