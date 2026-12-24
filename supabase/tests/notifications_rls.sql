-- Isolated Supabase only. Requires two unused test profiles and role switching.
begin;
do $$
declare
  users uuid[];
  mine uuid;
  other uuid;
begin
  select array_agg(id) into users from (select id from public.profiles p where not exists
    (select 1 from public.notifications where user_id=p.id) limit 2) u;
  if users[2] is null then raise exception 'Need two unused test profiles'; end if;
  insert into public.notifications(user_id,title,message,category)
    values (users[1],'A','First','account') returning id into mine;
  insert into public.notifications(user_id,title,message,category) values (users[1],'A','Second','product');
  insert into public.notifications(user_id,title,message,category)
    values (users[2],'B','Private','payment') returning id into other;
  perform set_config('test.mine',mine::text,true);
  perform set_config('test.other',other::text,true);
  perform set_config('test.second',users[2]::text,true);
  perform set_config('test.owner',users[1]::text,true);
end;
$$;
set local role anon;
do $$
begin
  begin
    perform id from public.notifications;
    raise exception 'Anonymous select allowed';
  exception when insufficient_privilege then null;
  end;
  if has_any_column_privilege(current_user,'public.notifications','SELECT,INSERT,UPDATE') or
     has_table_privilege(current_user,'public.notifications','DELETE,TRUNCATE') then
    raise exception 'Anonymous table privileges';
  end if;
  if has_function_privilege(current_user,'public.read_all_notifications()','EXECUTE') or
     has_function_privilege(current_user,'public.read_notification(uuid)','EXECUTE') then
    raise exception 'Anonymous execution allowed';
  end if;
end;
$$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('test.owner'),true);
set local role authenticated;
do $$
declare
  mine uuid := current_setting('test.mine')::uuid;
  other uuid := current_setting('test.other')::uuid;
  first_read timestamptz;
begin
  if auth.uid() is distinct from current_setting('test.owner')::uuid or
     (select count(id) from public.notifications) <> 2 or
     exists(select id from public.notifications where user_id <> auth.uid()) then
    raise exception 'Recipient isolation failed';
  end if;
  if has_any_column_privilege(current_user,'public.notifications','INSERT,UPDATE') or
     has_table_privilege(current_user,'public.notifications','DELETE,TRUNCATE') or
     has_column_privilege(current_user,'public.notifications','metadata','SELECT') then
    raise exception 'Excess grants';
  end if;
  begin
    insert into public.notifications(user_id,title,message,category) values (auth.uid(),'X','X','account');
    raise exception 'Client creation allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.notifications set is_read=true,read_at=now() where id=mine;
    raise exception 'Direct update allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform metadata from public.notifications where id=mine;
    raise exception 'Private metadata exposed';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.notifications where id=mine;
    raise exception 'Direct delete allowed';
  exception when insufficient_privilege then null;
  end;
  if public.read_notification(gen_random_uuid()) is not null then raise exception 'Missing ID disclosed'; end if;
  if public.read_notification(other) is not null then raise exception 'Foreign read'; end if;
  first_read := public.read_notification(mine);
  if first_read is null or public.read_notification(mine) is distinct from first_read then
    raise exception 'Unstable timestamp';
  end if;
  if public.read_all_notifications() is distinct from 1::bigint then raise exception 'Wrong count'; end if;
  if public.read_all_notifications() is distinct from 0::bigint then raise exception 'Not idempotent'; end if;
  if exists(select id from public.notifications where not is_read or read_at is null) then
    raise exception 'Missing read timestamp';
  end if;
end;
$$;
reset role;
do $$
begin
  if not exists(select 1 from public.notifications where id=current_setting('test.other')::uuid and not is_read)
    then raise exception 'Foreign row changed'; end if;
end;
$$;
-- Switch subjects in the same rollback-only transaction. Verify the reverse direction.
select set_config('request.jwt.claim.sub',current_setting('test.second'),true);
set local role authenticated;
do $$
declare
  mine uuid := current_setting('test.other')::uuid;
begin
  if auth.uid() is distinct from current_setting('test.second')::uuid or
     (select count(id) from public.notifications) <> 1 or
     not exists(select id from public.notifications where id=mine and user_id=auth.uid() and not is_read)
    then raise exception 'Second recipient isolation failed'; end if;
  if public.read_notification(current_setting('test.mine')::uuid) is not null
    then raise exception 'First recipient exposed to second'; end if;
  begin
    insert into public.notifications(user_id,title,message,category)
      values (current_setting('test.owner')::uuid,'X','X','account');
    raise exception 'Cross-recipient creation allowed';
  exception when insufficient_privilege then null;
  end;
  if public.read_all_notifications() is distinct from 1::bigint then raise exception 'Second bulk failed'; end if;
  if not exists(select id from public.notifications where id=mine and is_read and read_at is not null)
    then raise exception 'Second read failed'; end if;
end;
$$;
reset role;
rollback;
