-- =====================================================================
-- CHT Connect v1.3 update: video posts and live video
-- =====================================================================
alter table public.posts drop constraint if exists posts_type_check;
alter table public.posts add constraint posts_type_check check (type in ('update','announcement','shoutout','event','poll','question','video','live'));
alter table public.posts add column if not exists live_status text check (live_status in ('scheduled','live','ended'));
alter table public.posts add column if not exists live_started_at timestamptz;

-- Only staff can go live; tell everyone who can see it when a live starts
create or replace function public.check_live() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.type = 'live' and not public.is_staff() then
    raise exception 'Only CHT staff can go live.';
  end if;
  return new;
end $$;
create trigger check_live before insert on public.posts for each row execute function public.check_live();

create or replace function public.notify_live() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.type = 'live' and new.live_status = 'live'
     and (tg_op = 'INSERT' or old.live_status is distinct from 'live') then
    insert into public.notifications (user_id, actor_id, type, post_id, group_id, text)
    select p.id, new.author_id, 'live', new.id, new.group_id, 'is live now'
    from public.profiles p
    where p.status = 'active' and p.id <> new.author_id
      and (new.audience = 'everyone' or p.role in ('staff','admin'))
      and (new.group_id is null or exists (select 1 from public.group_members m
            where m.group_id = new.group_id and m.user_id = p.id and m.status = 'active'));
  end if;
  return new;
end $$;
create trigger notify_live after insert or update of live_status on public.posts
  for each row execute function public.notify_live();

revoke execute on function public.check_live(), public.notify_live() from public, anon, authenticated;
