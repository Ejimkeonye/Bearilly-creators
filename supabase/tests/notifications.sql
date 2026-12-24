-- Isolated Supabase only. Run as migration owner with one unused test profile.
begin;
do $$
declare
  recipient uuid;
  n public.notifications;
begin
  select id into strict recipient from public.profiles p where not exists
    (select 1 from public.notifications where user_id = p.id) limit 1;
  perform set_config('test.recipient', recipient::text, true);
  insert into public.notifications(user_id,title,message,category)
    values (recipient,'Test','Test','account') returning * into n;
  if n.id is null or n.created_at is null or n.is_read or n.read_at is not null then
    raise exception 'Bad defaults';
  end if;
  begin
    update public.notifications set category='unknown' where id=n.id;
    raise exception 'Category accepted';
  exception when check_violation then null;
  end;
  begin
    update public.notifications set is_read=true where id=n.id;
    raise exception 'Missing timestamp accepted';
  exception when check_violation then null;
  end;
  begin
    update public.notifications set title='  ' where id=n.id;
    raise exception 'Blank title accepted';
  exception when check_violation then null;
  end;
  begin
    update public.notifications set metadata='[]' where id=n.id;
    raise exception 'Array accepted';
  exception when check_violation then null;
  end;
end;
$$;
set local role service_role;
insert into public.notifications(user_id,title,message,category,metadata)
 values (current_setting('test.recipient')::uuid,'Test','Test','commission','{}');
reset role;
do $$
begin
  if (select count(*) from public.notifications where user_id=current_setting('test.recipient')::uuid
      and not is_read) <> 2 then raise exception 'Unexpected unread count'; end if;
end;
$$;
rollback;
