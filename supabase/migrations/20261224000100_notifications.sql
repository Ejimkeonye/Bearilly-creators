-- Review only. Requires profiles.id = auth.uid() and a trusted migration owner.
begin;
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 150 and title ~ '[^[:space:]]'),
  message text not null check (char_length(message) between 1 and 2000 and message ~ '[^[:space:]]'),
  category text not null check (category in
    ('account','product','marketplace','payment','commission','platform_announcement')),
  is_read boolean not null default false,
  created_at timestamptz not null default statement_timestamp(),
  read_at timestamptz,
  metadata jsonb check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 4096),
  check (is_read = (read_at is not null) and (read_at is null or read_at >= created_at))
);
create index notifications_history on public.notifications(user_id, created_at desc, id desc);
create index notifications_unread on public.notifications(user_id) where not is_read;

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated, service_role;
grant select (id,user_id,title,message,category,is_read,created_at,read_at)
  on public.notifications to authenticated;
grant insert (user_id,title,message,category,metadata) on public.notifications to service_role;
create policy recipient_history on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

-- Owner must own the table. Never accept an identity or a timestamp from callers.
create function public.read_notification(notification_id uuid)
returns timestamptz language plpgsql security definer set search_path = ''
as $$
declare
  recipient uuid := auth.uid();
  stamp timestamptz;
begin
  if recipient is null then raise insufficient_privilege; end if;
  select read_at into stamp from public.notifications
    where id = notification_id and user_id = recipient for update;
  if not found then return null; end if;
  if stamp is null then
    update public.notifications set is_read = true, read_at = greatest(clock_timestamp(), created_at)
      where id = notification_id and user_id = recipient returning read_at into stamp;
  end if;
  return stamp;
end;
$$;

create function public.read_all_notifications()
returns bigint language plpgsql security definer set search_path = ''
as $$
declare
  recipient uuid := auth.uid();
  changed bigint;
begin
  if recipient is null then raise insufficient_privilege; end if;
  update public.notifications set is_read = true, read_at = greatest(statement_timestamp(), created_at)
    where user_id = recipient and not is_read;
  get diagnostics changed = row_count;
  return changed;
end;
$$;
revoke all on function public.read_notification(uuid), public.read_all_notifications()
  from public, anon, authenticated, service_role;
grant execute on function public.read_notification(uuid), public.read_all_notifications() to authenticated;
commit;
