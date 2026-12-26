\set ON_ERROR_STOP on
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); j jsonb; i bigint;
begin
  insert into auth.users(id,email,raw_user_meta_data) values (a,'ms-a@example.com','{"full_name":"Asha Rao"}'),(b,'ms-b@example.com','{"contact_phone":"9811100000"}'),(c,'ms-c@example.com',null);
  perform set_config('t.uid',a::text,true); perform set_config('t.admin','0',true);
  begin perform public.admin_notify_users(array[a],'x',null,null); assert false, 'a customer cannot send'; exception when raise_exception then null; end;
  begin perform public.admin_user_messages(); assert false; exception when raise_exception then null; end;
  begin perform public.admin_message_withdraw(1); assert false; exception when raise_exception then null; end;
  perform set_config('t.admin','1',true);
  assert public.admin_notify_users('{}','x',null,null)->>'reason'='who'; assert public.admin_notify_users(array[a],' ',null,null)->>'reason'='title';
  assert public.admin_notify_users(array[a],'x',null,'https://evil.example')->>'reason'='link'; assert public.admin_notify_users(array[a],'x',null,'//evil.example')->>'reason'='link'; assert public.admin_notify_users(array[a],'x',null,null,true,'card')->>'reason'='ask';
  j := public.admin_notify_users(array[a,b,c],'Hi {name}','Add it, {name}.',null,true,'phone'); assert j->>'sent'='2' and j->>'has_number'='1', j::text;
  j := public.admin_notify_users(array[a,c],'Again',null,null,true,'phone'); assert j->>'sent'='0' and j->>'waiting'='2', 'no nagging';
  j := public.my_popup(); assert j->>'title'='Hi Asha' and j->>'body'='Add it, Asha.' and j->>'link'='/account/profile' and j->>'ask'='phone', j::text; i := (j->>'id')::bigint;
  perform set_config('t.uid',c::text,true); assert public.my_popup()->>'title'='Hi there'; assert not public.popup_seen(i,true), 'nobody else''s';
  perform set_config('t.uid',b::text,true); assert public.my_popup() is null;
  perform set_config('t.uid',a::text,true); assert public.popup_seen(i,false); assert public.my_popup() is null; assert (select read_at is null from user_notifications where id=i), 'Later keeps it in the bell';
  assert public.admin_message_withdraw(i)->>'ok'='false', 'seen: too late';
  update auth.users set raw_user_meta_data='{"contact_phone":"9000000009"}' where id=c; perform set_config('t.uid',c::text,true); assert public.my_popup() is null, 'number in: it stops asking';
  assert (select x->>'answered' from jsonb_array_elements(public.admin_user_messages(c)) x)='true';
  j := public.admin_notify_users(array[c],'Bell only',null,'/offers',false); assert j->>'sent'='1'; assert public.my_popup() is null;
  assert jsonb_array_length(public.admin_user_messages(c))=2; assert public.admin_message_withdraw((public.admin_user_messages(c)->0->>'id')::bigint)->>'ok'='true'; assert jsonb_array_length(public.admin_user_messages(c))=1;
end $$;
select 'all passed' as result;
