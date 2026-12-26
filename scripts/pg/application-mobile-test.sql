\set ON_ERROR_STOP on
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); j jsonb;
begin
  insert into auth.users(id,email) values (a,'pm-a@example.com'),(b,'pm-b@example.com');
  perform set_config('t.uid','',true); assert public.join_membership_waitlist('gold','A','9876501234')->>'reason'='signin';
  perform set_config('t.uid',a::text,true);
  assert public.join_membership_waitlist('gold','Asha','asha@example.com')->>'reason'='phone', 'an email is not enough';
  assert public.join_membership_waitlist('gold','Asha','')->>'reason'='phone'; assert public.join_membership_waitlist('gold','Asha','12345')->>'reason'='phone'; assert public.join_membership_waitlist('gold','Asha','1234567890')->>'reason'='phone';
  j := public.join_membership_waitlist('gold','Asha','+91 98765 01234'); assert (j->>'ok')::boolean, j::text;
  assert (select contact from membership_waitlist where user_id=a)='9876501234';
  assert public.join_membership_waitlist('gold','Asha','9876501234')->>'already'='true'; assert public.join_membership_waitlist('silver','Asha','9999900000')->>'reason'='pending', 'one at a time, whatever the number';
  update membership_waitlist set status='rejected' where user_id=a; assert public.join_membership_waitlist('gold','Asha','9999900000')->>'reason'='rejected'; assert (public.join_membership_waitlist('silver','Asha','9999900000')->>'ok')::boolean;
  insert into membership_waitlist(tier,name,contact,user_id,status) values ('platinum','Bela','pm-b@example.com',b,'pending'); perform set_config('t.uid',b::text,true);
  assert public.join_membership_waitlist('platinum','Bela','9811100000')->>'already'='true'; assert (select contact from membership_waitlist where user_id=b)='9811100000', 'an old application gains the number';
end $$;
select 'all passed' as result;
