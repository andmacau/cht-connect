-- =====================================================================
-- CHT Connect v1.5 : full Supabase setup (v1.0 setup, then the v1.1, v1.3 and v1.5 updates)
-- Staff and learner social network for Complete Hospitality Training
-- Run once on a fresh project (CHT-Connect). Safe to re-run: policies
-- and functions are replaced, tables are only created if missing.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  role text not null default 'learner' check (role in ('learner','staff','admin')),
  status text not null default 'pending' check (status in ('pending','active','suspended')),
  job_title text,
  department text,
  campus text,
  course text,
  intake text,
  bio text,
  phone text,
  avatar_url text,
  cover_url text,
  birthday date,
  started_on date,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  privacy text not null default 'open' check (privacy in ('open','closed','secret')),
  audience text not null default 'everyone' check (audience in ('everyone','staff')),
  kind text not null default 'interest' check (kind in ('team','class','interest','announcement')),
  posting text not null default 'members' check (posting in ('members','admins')),
  auto_join text not null default 'none' check (auto_join in ('none','everyone','staff','learners')),
  colour text default '#072b31',
  cover_url text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('member','admin')),
  status text not null default 'active' check (status in ('active','pending')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null,
  group_id uuid,
  audience text not null default 'everyone' check (audience in ('everyone','staff')),
  type text not null default 'update' check (type in ('update','announcement','shoutout','event','poll','question')),
  body text not null default '',
  media jsonb not null default '[]'::jsonb,
  link_url text,
  shoutout_to uuid,
  badge text,
  event_start timestamptz,
  event_end timestamptz,
  event_location text,
  poll_options jsonb not null default '[]'::jsonb,
  require_ack boolean not null default false,
  pinned boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  constraint posts_author_id_fkey foreign key (author_id) references public.profiles(id) on delete cascade,
  constraint posts_group_id_fkey foreign key (group_id) references public.groups(id) on delete cascade,
  constraint posts_shoutout_to_fkey foreign key (shoutout_to) references public.profiles(id) on delete set null
);
create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists posts_group_idx on public.posts (group_id, created_at desc);
create index if not exists posts_author_idx on public.posts (author_id, created_at desc);
create index if not exists posts_shoutee_idx on public.posts (shoutout_to);

create table if not exists public.reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null default 'like' check (type in ('like','love','celebrate','clap','insightful','haha')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  constraint comments_author_id_fkey foreign key (author_id) references public.profiles(id) on delete cascade
);
create index if not exists comments_post_idx on public.comments (post_id, created_at);

create table if not exists public.acknowledgements (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.poll_votes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index int not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.rsvps (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('going','maybe','no')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.saved_posts (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  is_group boolean not null default false,
  name text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz
);

create table if not exists public.chat_members (
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz,
  primary key (chat_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists messages_chat_idx on public.messages (chat_id, created_at);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid,
  type text not null,
  post_id uuid references public.posts(id) on delete cascade,
  group_id uuid references public.groups(id) on delete cascade,
  text text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_actor_id_fkey foreign key (actor_id) references public.profiles(id) on delete set null
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references public.posts(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  reporter_id uuid,
  reason text not null,
  status text not null default 'open' check (status in ('open','actioned','dismissed')),
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint reports_reporter_id_fkey foreign key (reporter_id) references public.profiles(id) on delete set null
);

-- ---------------------------------------------------------------------
-- Helper functions (security definer so policies never recurse)
-- ---------------------------------------------------------------------
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and status = 'active'
$$;

create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active')
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('staff','admin'), false)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'admin', false)
$$;

create or replace function public.setting_on(k text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value)::text = 'true' from public.settings where key = k), false)
$$;

create or replace function public.is_group_member(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members
                 where group_id = g and user_id = auth.uid() and status = 'active')
$$;

create or replace function public.is_group_admin(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members
                 where group_id = g and user_id = auth.uid() and status = 'active' and role = 'admin')
$$;

-- can the user see the group exists (directory)
create or replace function public.can_see_group(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active() and exists (
    select 1 from public.groups gr where gr.id = g and (
      public.is_admin() or public.is_group_member(g)
      or exists (select 1 from public.group_members m where m.group_id = g and m.user_id = auth.uid())
      or (gr.privacy <> 'secret' and (gr.audience = 'everyone' or public.is_staff()))
    ))
$$;

-- can the user read posts in the group
create or replace function public.can_read_group(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active() and exists (
    select 1 from public.groups gr where gr.id = g and (
      public.is_admin() or public.is_group_member(g)
      or (gr.privacy = 'open' and (gr.audience = 'everyone' or public.is_staff()))
    ))
$$;

create or replace function public.can_see_post(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active() and exists (
    select 1 from public.posts po where po.id = p
      and (po.hidden = false or po.author_id = auth.uid() or public.is_admin())
      and (po.audience = 'everyone' or public.is_staff())
      and (po.group_id is null or public.can_read_group(po.group_id)))
$$;

create or replace function public.is_chat_member(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chat_members where chat_id = c and user_id = auth.uid())
$$;

-- ---------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.posts enable row level security;
alter table public.reactions enable row level security;
alter table public.comments enable row level security;
alter table public.acknowledgements enable row level security;
alter table public.poll_votes enable row level security;
alter table public.rsvps enable row level security;
alter table public.saved_posts enable row level security;
alter table public.chats enable row level security;
alter table public.chat_members enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;

-- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin() or (public.is_active() and status = 'active'));
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- settings
drop policy if exists settings_select on public.settings;
create policy settings_select on public.settings for select to authenticated using (true);
drop policy if exists settings_admin on public.settings;
create policy settings_admin on public.settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- groups
drop policy if exists groups_select on public.groups;
create policy groups_select on public.groups for select to authenticated using (public.can_see_group(id));
drop policy if exists groups_insert on public.groups;
create policy groups_insert on public.groups for insert to authenticated
  with check (public.is_active() and created_by = auth.uid()
              and (public.is_staff() or public.setting_on('learner_create_groups'))
              and (audience = 'everyone' or public.is_staff()));
drop policy if exists groups_update on public.groups;
create policy groups_update on public.groups for update to authenticated
  using (public.is_admin() or public.is_group_admin(id)) with check (public.is_admin() or public.is_group_admin(id));
drop policy if exists groups_delete on public.groups;
create policy groups_delete on public.groups for delete to authenticated
  using (public.is_admin() or public.is_group_admin(id));

-- group_members
drop policy if exists gm_select on public.group_members;
create policy gm_select on public.group_members for select to authenticated
  using (user_id = auth.uid() or public.can_see_group(group_id));
drop policy if exists gm_insert on public.group_members;
create policy gm_insert on public.group_members for insert to authenticated
  with check (public.is_admin() or public.is_group_admin(group_id));
drop policy if exists gm_update on public.group_members;
create policy gm_update on public.group_members for update to authenticated
  using (public.is_admin() or public.is_group_admin(group_id));
drop policy if exists gm_delete on public.group_members;
create policy gm_delete on public.group_members for delete to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.is_group_admin(group_id));

-- posts
drop policy if exists posts_select on public.posts;
create policy posts_select on public.posts for select to authenticated
  using (public.is_active()
         and (hidden = false or author_id = auth.uid() or public.is_admin())
         and (audience = 'everyone' or public.is_staff())
         and (group_id is null or public.can_read_group(group_id)));
drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated
  with check (
    author_id = auth.uid() and public.is_active()
    and (type <> 'announcement' or public.is_staff())
    and (audience = 'everyone' or public.is_staff())
  );
-- group / home posting rules enforced by trigger below (clearer errors)
drop policy if exists posts_update on public.posts;
create policy posts_update on public.posts for update to authenticated
  using (author_id = auth.uid() or public.is_admin() or (group_id is not null and public.is_group_admin(group_id)));
drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts for delete to authenticated
  using (author_id = auth.uid() or public.is_admin() or (group_id is not null and public.is_group_admin(group_id)));

-- reactions, acknowledgements, poll votes, rsvps (same shape)
drop policy if exists reactions_select on public.reactions;
create policy reactions_select on public.reactions for select to authenticated using (public.can_see_post(post_id));
drop policy if exists reactions_write on public.reactions;
create policy reactions_write on public.reactions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_see_post(post_id));

drop policy if exists acks_select on public.acknowledgements;
create policy acks_select on public.acknowledgements for select to authenticated using (public.can_see_post(post_id));
drop policy if exists acks_write on public.acknowledgements;
create policy acks_write on public.acknowledgements for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_see_post(post_id));

drop policy if exists votes_select on public.poll_votes;
create policy votes_select on public.poll_votes for select to authenticated using (public.can_see_post(post_id));
drop policy if exists votes_write on public.poll_votes;
create policy votes_write on public.poll_votes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_see_post(post_id));

drop policy if exists rsvps_select on public.rsvps;
create policy rsvps_select on public.rsvps for select to authenticated using (public.can_see_post(post_id));
drop policy if exists rsvps_write on public.rsvps;
create policy rsvps_write on public.rsvps for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_see_post(post_id));

drop policy if exists saved_own on public.saved_posts;
create policy saved_own on public.saved_posts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_see_post(post_id));

-- comments
drop policy if exists comments_select on public.comments;
create policy comments_select on public.comments for select to authenticated
  using (public.can_see_post(post_id) and (hidden = false or author_id = auth.uid() or public.is_admin()));
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments for insert to authenticated
  with check (author_id = auth.uid() and public.is_active() and public.can_see_post(post_id));
drop policy if exists comments_update on public.comments;
create policy comments_update on public.comments for update to authenticated
  using (author_id = auth.uid() or public.is_admin());
drop policy if exists comments_delete on public.comments;
create policy comments_delete on public.comments for delete to authenticated
  using (author_id = auth.uid() or public.is_admin());

-- chats
drop policy if exists chats_select on public.chats;
create policy chats_select on public.chats for select to authenticated using (public.is_chat_member(id));
drop policy if exists chats_update on public.chats;
create policy chats_update on public.chats for update to authenticated using (public.is_chat_member(id));
drop policy if exists cm_select on public.chat_members;
create policy cm_select on public.chat_members for select to authenticated using (public.is_chat_member(chat_id));
drop policy if exists cm_update on public.chat_members;
create policy cm_update on public.chat_members for update to authenticated using (user_id = auth.uid());
drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated using (public.is_chat_member(chat_id));
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_active() and public.is_chat_member(chat_id));

-- notifications
drop policy if exists notif_own on public.notifications;
create policy notif_own on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists notif_update on public.notifications;
create policy notif_update on public.notifications for update to authenticated using (user_id = auth.uid());
drop policy if exists notif_delete on public.notifications;
create policy notif_delete on public.notifications for delete to authenticated using (user_id = auth.uid());

-- reports
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and public.is_active());
drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());
drop policy if exists reports_update on public.reports;
create policy reports_update on public.reports for update to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------

-- New sign up: create profile. @cht.edu.au = staff (active), others = learner (pending approval)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role text := 'learner';
  v_status text := 'pending';
  v_email text := lower(coalesce(new.email, ''));
begin
  if v_email = 'andrew@cht.edu.au' then
    v_role := 'admin'; v_status := 'active';
  elsif v_email like '%@cht.edu.au' then
    v_role := 'staff'; v_status := 'active';
  elsif public.setting_on('learner_auto_approve') then
    v_status := 'active';
  end if;

  insert into public.profiles (id, email, full_name, role, status, course)
  values (new.id, v_email,
          coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(v_email, '@', 1)),
          v_role, v_status, nullif(new.raw_user_meta_data->>'course', ''))
  on conflict (id) do nothing;

  -- auto join groups
  insert into public.group_members (group_id, user_id, role, status)
  select g.id, new.id, 'member', 'active' from public.groups g
  where g.auto_join = 'everyone'
     or (g.auto_join = 'staff' and v_role in ('staff','admin'))
     or (g.auto_join = 'learners' and v_role = 'learner')
  on conflict do nothing;

  -- tell admins someone is waiting
  if v_status = 'pending' then
    insert into public.notifications (user_id, actor_id, type, text)
    select p.id, new.id, 'signup', 'is waiting for approval to join CHT Connect'
    from public.profiles p where p.role = 'admin' and p.status = 'active';
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Stop non admins changing their own role or status
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    new.role := old.role;
    new.status := old.status;
    new.email := old.email;
  end if;
  -- role change can re-sync auto groups
  if new.role is distinct from old.role or (new.status = 'active' and old.status <> 'active') then
    insert into public.group_members (group_id, user_id, role, status)
    select g.id, new.id, 'member', 'active' from public.groups g
    where g.auto_join = 'everyone'
       or (g.auto_join = 'staff' and new.role in ('staff','admin'))
       or (g.auto_join = 'learners' and new.role = 'learner')
    on conflict do nothing;
  end if;
  if new.status = 'active' and old.status = 'pending' then
    insert into public.notifications (user_id, actor_id, type, text)
    values (new.id, auth.uid(), 'approved', 'approved your account. Welcome to CHT Connect!');
  end if;
  return new;
end $$;
drop trigger if exists protect_profile on public.profiles;
create trigger protect_profile before update on public.profiles
  for each row execute function public.protect_profile();

-- Group creator becomes group admin
create or replace function public.handle_new_group() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is not null then
    insert into public.group_members (group_id, user_id, role, status)
    values (new.id, new.created_by, 'admin', 'active') on conflict do nothing;
  end if;
  if new.auto_join <> 'none' then
    insert into public.group_members (group_id, user_id, role, status)
    select new.id, p.id, 'member', 'active' from public.profiles p
    where p.status = 'active' and (new.auto_join = 'everyone'
       or (new.auto_join = 'staff' and p.role in ('staff','admin'))
       or (new.auto_join = 'learners' and p.role = 'learner'))
    on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists on_group_created on public.groups;
create trigger on_group_created after insert on public.groups
  for each row execute function public.handle_new_group();

-- Posting rules
create or replace function public.check_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare g record;
begin
  if new.group_id is null then
    if not (public.is_staff() or public.setting_on('learner_home_posts')) then
      raise exception 'Learners post in groups. Pick a group to post to.';
    end if;
  else
    select * into g from public.groups where id = new.group_id;
    if not (public.is_admin() or public.is_group_member(new.group_id)) then
      raise exception 'Join this group before posting in it.';
    end if;
    if g.posting = 'admins' and not (public.is_admin() or public.is_group_admin(new.group_id)) then
      raise exception 'Only group admins can post in %.', g.name;
    end if;
    if g.audience = 'staff' then new.audience := 'staff'; end if;
  end if;
  if new.pinned and not public.is_staff() then new.pinned := false; end if;
  return new;
end $$;
drop trigger if exists check_post on public.posts;
create trigger check_post before insert on public.posts
  for each row execute function public.check_post();

-- Notifications from activity
create or replace function public.notify_post() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.type = 'shoutout' and new.shoutout_to is not null and new.shoutout_to <> new.author_id then
    insert into public.notifications (user_id, actor_id, type, post_id, text)
    values (new.shoutout_to, new.author_id, 'shoutout', new.id, 'gave you a shout-out');
  end if;
  if new.type = 'announcement' then
    insert into public.notifications (user_id, actor_id, type, post_id, group_id, text)
    select p.id, new.author_id, 'announcement', new.id, new.group_id,
           case when new.require_ack then 'posted an announcement that needs your acknowledgement'
                else 'posted an announcement' end
    from public.profiles p
    where p.status = 'active' and p.id <> new.author_id
      and (new.audience = 'everyone' or p.role in ('staff','admin'))
      and (new.group_id is null or exists (select 1 from public.group_members m
            where m.group_id = new.group_id and m.user_id = p.id and m.status = 'active'));
  end if;
  return new;
end $$;
drop trigger if exists notify_post on public.posts;
create trigger notify_post after insert on public.posts
  for each row execute function public.notify_post();

create or replace function public.notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_author uuid; v_parent uuid;
begin
  select author_id into v_author from public.posts where id = new.post_id;
  if v_author is not null and v_author <> new.author_id then
    insert into public.notifications (user_id, actor_id, type, post_id, text)
    values (v_author, new.author_id, 'comment', new.post_id, 'commented on your post');
  end if;
  if new.parent_id is not null then
    select author_id into v_parent from public.comments where id = new.parent_id;
    if v_parent is not null and v_parent <> new.author_id and v_parent is distinct from v_author then
      insert into public.notifications (user_id, actor_id, type, post_id, text)
      values (v_parent, new.author_id, 'reply', new.post_id, 'replied to your comment');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists notify_comment on public.comments;
create trigger notify_comment after insert on public.comments
  for each row execute function public.notify_comment();

create or replace function public.notify_reaction() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_author uuid;
begin
  select author_id into v_author from public.posts where id = new.post_id;
  if v_author is not null and v_author <> new.user_id
     and not exists (select 1 from public.notifications n where n.user_id = v_author
        and n.actor_id = new.user_id and n.post_id = new.post_id and n.type = 'reaction') then
    insert into public.notifications (user_id, actor_id, type, post_id, text)
    values (v_author, new.user_id, 'reaction', new.post_id, 'reacted to your post');
  end if;
  return new;
end $$;
drop trigger if exists notify_reaction on public.reactions;
create trigger notify_reaction after insert on public.reactions
  for each row execute function public.notify_reaction();

create or replace function public.notify_membership() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    insert into public.notifications (user_id, actor_id, type, group_id, text)
    select m.user_id, new.user_id, 'join_request', new.group_id, 'asked to join your group'
    from public.group_members m where m.group_id = new.group_id and m.role = 'admin' and m.status = 'active';
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'active' then
    insert into public.notifications (user_id, actor_id, type, group_id, text)
    values (new.user_id, auth.uid(), 'join_approved', new.group_id, 'approved your request to join');
  end if;
  return new;
end $$;
drop trigger if exists notify_membership on public.group_members;
create trigger notify_membership after insert or update on public.group_members
  for each row execute function public.notify_membership();

create or replace function public.touch_chat() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.chats set last_message_at = new.created_at where id = new.chat_id;
  update public.chat_members set last_read_at = new.created_at where chat_id = new.chat_id and user_id = new.sender_id;
  return new;
end $$;
drop trigger if exists touch_chat on public.messages;
create trigger touch_chat after insert on public.messages
  for each row execute function public.touch_chat();

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------
create or replace function public.join_group(g uuid) returns text
language plpgsql security definer set search_path = public as $$
declare gr record; v_status text;
begin
  if not public.is_active() then raise exception 'Your account is not active yet.'; end if;
  select * into gr from public.groups where id = g;
  if gr is null then raise exception 'Group not found.'; end if;
  if gr.audience = 'staff' and not public.is_staff() then raise exception 'This group is for staff only.'; end if;
  if gr.privacy = 'secret' and not public.is_admin() then raise exception 'This group is invite only.'; end if;
  v_status := case when gr.privacy = 'open' or public.is_admin() then 'active' else 'pending' end;
  insert into public.group_members (group_id, user_id, role, status)
  values (g, auth.uid(), 'member', v_status)
  on conflict (group_id, user_id) do nothing;
  return v_status;
end $$;

create or replace function public.add_group_member(g uuid, u uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.is_group_admin(g)) then raise exception 'Only group admins can add people.'; end if;
  insert into public.group_members (group_id, user_id, role, status) values (g, u, 'member', 'active')
  on conflict (group_id, user_id) do update set status = 'active';
  insert into public.notifications (user_id, actor_id, type, group_id, text)
  values (u, auth.uid(), 'group_added', g, 'added you to a group');
end $$;

create or replace function public.start_direct_chat(other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_chat uuid; me_role text; other_role text;
begin
  if not public.is_active() then raise exception 'Your account is not active yet.'; end if;
  if other = auth.uid() then raise exception 'You cannot message yourself.'; end if;
  select role into me_role from public.profiles where id = auth.uid();
  select role into other_role from public.profiles where id = other and status = 'active';
  if other_role is null then raise exception 'That person is not available.'; end if;
  if me_role = 'learner' and other_role = 'learner' and not public.setting_on('learner_dm') then
    raise exception 'Learner to learner messages are turned off. Use your class group instead.';
  end if;
  select c.id into v_chat from public.chats c
   where c.is_group = false
     and exists (select 1 from public.chat_members a where a.chat_id = c.id and a.user_id = auth.uid())
     and exists (select 1 from public.chat_members b where b.chat_id = c.id and b.user_id = other)
     and (select count(*) from public.chat_members x where x.chat_id = c.id) = 2
   limit 1;
  if v_chat is null then
    insert into public.chats (is_group, created_by) values (false, auth.uid()) returning id into v_chat;
    insert into public.chat_members (chat_id, user_id) values (v_chat, auth.uid()), (v_chat, other);
  end if;
  return v_chat;
end $$;

create or replace function public.my_chats()
returns table (id uuid, name text, is_group boolean, last_message_at timestamptz,
               last_body text, last_sender uuid, unread int, members jsonb)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.is_group, c.last_message_at,
    (select m.body from public.messages m where m.chat_id = c.id order by m.created_at desc limit 1),
    (select m.sender_id from public.messages m where m.chat_id = c.id order by m.created_at desc limit 1),
    (select count(*)::int from public.messages m where m.chat_id = c.id
       and m.created_at > coalesce(cm.last_read_at, 'epoch'::timestamptz) and m.sender_id <> auth.uid()),
    (select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_url', p.avatar_url,
                                         'role', p.role, 'job_title', p.job_title, 'course', p.course))
       from public.chat_members x join public.profiles p on p.id = x.user_id where x.chat_id = c.id)
  from public.chats c
  join public.chat_members cm on cm.chat_id = c.id and cm.user_id = auth.uid()
  order by c.last_message_at desc nulls last, c.created_at desc
$$;

create or replace function public.mark_chat_read(c uuid) returns void
language sql security definer set search_path = public as $$
  update public.chat_members set last_read_at = now() where chat_id = c and user_id = auth.uid()
$$;

create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return jsonb_build_object(
    'members', (select count(*) from public.profiles where status = 'active'),
    'staff', (select count(*) from public.profiles where status = 'active' and role in ('staff','admin')),
    'learners', (select count(*) from public.profiles where status = 'active' and role = 'learner'),
    'pending', (select count(*) from public.profiles where status = 'pending'),
    'posts_7d', (select count(*) from public.posts where created_at > now() - interval '7 days'),
    'comments_7d', (select count(*) from public.comments where created_at > now() - interval '7 days'),
    'shoutouts_30d', (select count(*) from public.posts where type = 'shoutout' and created_at > now() - interval '30 days'),
    'active_7d', (select count(*) from public.profiles where last_seen_at > now() - interval '7 days'),
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'groups', (select count(*) from public.groups)
  );
end $$;

create or replace function public.touch_seen() returns void
language sql security definer set search_path = public as $$
  update public.profiles set last_seen_at = now() where id = auth.uid()
$$;

-- ---------------------------------------------------------------------
-- Storage for photos, avatars and covers
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 10485760, array['image/png','image/jpeg','image/gif','image/webp'])
on conflict (id) do nothing;

drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects for select using (bucket_id = 'media');
drop policy if exists media_insert on storage.objects;
create policy media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text and public.is_active());
drop policy if exists media_delete on storage.objects;
create policy media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- ---------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['messages','notifications','posts','comments'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Seed: settings and starter groups
-- ---------------------------------------------------------------------
insert into public.settings (key, value) values
  ('learner_dm', 'false'),
  ('learner_home_posts', 'true'),
  ('learner_create_groups', 'false'),
  ('learner_auto_approve', 'false'),
  ('community_guidelines', '"Be kind, be professional and keep it hospitality. Posts here are seen by CHT staff and learners. Do not share personal details, assessment answers or anything you would not say in class. Report anything that worries you and the CHT team will look at it."')
on conflict (key) do nothing;

insert into public.groups (name, description, privacy, audience, kind, posting, auto_join, colour)
select * from (values
  ('CHT Announcements', 'Official news from the CHT team. Only admins post here.', 'open', 'everyone', 'announcement', 'admins', 'everyone', '#072b31'),
  ('CHT Community', 'Everyone at CHT, staff and learners. Say hello, share wins and ask questions.', 'open', 'everyone', 'interest', 'members', 'everyone', '#0f5560'),
  ('Staff Lounge', 'For CHT staff only. Team updates, shout-outs and the odd cake alert.', 'closed', 'staff', 'team', 'members', 'staff', '#3b4a6b'),
  ('Learner Lounge', 'For CHT learners. Study tips, placement stories and meeting your classmates.', 'open', 'everyone', 'class', 'members', 'learners', '#8a5a2b'),
  ('Commercial Cookery', 'SIT30821 learners and trainers. Kitchen tips, menus and placement chat.', 'open', 'everyone', 'class', 'members', 'none', '#7a3e48'),
  ('Bar and Barista', 'Cocktails, coffee and the 6 Day Bar and Barista crew.', 'open', 'everyone', 'class', 'members', 'none', '#4b5d2e'),
  ('Jobs Board', 'Hospitality jobs and work placement opportunities shared by CHT.', 'open', 'everyone', 'interest', 'admins', 'everyone', '#235a7a')
) as v(name, description, privacy, audience, kind, posting, auto_join, colour)
where not exists (select 1 from public.groups);

-- ---------------------------------------------------------------------
-- Lock down function access (nothing callable signed out; trigger
-- functions not callable at all)
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
revoke execute on function public.handle_new_user(), public.protect_profile(), public.handle_new_group(),
  public.check_post(), public.notify_post(), public.notify_comment(), public.notify_reaction(),
  public.notify_membership(), public.touch_chat() from authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;
-- =====================================================================
-- CHT Connect v1.1 update (run after the v1.0 setup)
-- Viva Engage style reactions (30), comment reactions, @mentions,
-- Q and A best answers, Seen by counts, onboarding checklist
-- =====================================================================

-- Full reaction set (Viva Engage 30 plus CHT extras)
alter table public.reactions drop constraint if exists reactions_type_check;
alter table public.reactions add constraint reactions_type_check check (type in (
  'like','love','laugh','celebrate','thanks','sad',
  'excited','happy','smile','rofl','silly','starstruck',
  'goofy','thinking','surprised','mindblown','scared','crying',
  'shocked','angry','agree','praise','notes','heartbroken',
  'support','confirmed','watching','brain','medal','bullseye',
  'clap','insightful','haha'));

create table if not exists public.comment_reactions (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
alter table public.comment_reactions enable row level security;
create policy creact_select on public.comment_reactions for select to authenticated
  using (exists (select 1 from public.comments c where c.id = comment_id and public.can_see_post(c.post_id)));
create policy creact_write on public.comment_reactions for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.comments c where c.id = comment_id and public.can_see_post(c.post_id)));

create table if not exists public.post_views (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_views enable row level security;
create policy views_select on public.post_views for select to authenticated using (public.can_see_post(post_id));
create policy views_insert on public.post_views for insert to authenticated with check (user_id = auth.uid() and public.can_see_post(post_id));

alter table public.posts add column if not exists best_comment_id uuid references public.comments(id) on delete set null;
alter table public.notifications add column if not exists emoji text;
alter table public.profiles add column if not exists onboarded_at timestamptz;

-- Reaction notifications now carry the reaction used
create or replace function public.notify_reaction() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_author uuid;
begin
  select author_id into v_author from public.posts where id = new.post_id;
  if v_author is not null and v_author <> new.user_id
     and not exists (select 1 from public.notifications n where n.user_id = v_author
        and n.actor_id = new.user_id and n.post_id = new.post_id and n.type = 'reaction') then
    insert into public.notifications (user_id, actor_id, type, post_id, text, emoji)
    values (v_author, new.user_id, 'reaction', new.post_id, 'reacted to your post', new.type);
  end if;
  return new;
end $$;

create or replace function public.notify_comment_reaction() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_author uuid; v_post uuid;
begin
  select author_id, post_id into v_author, v_post from public.comments where id = new.comment_id;
  if v_author is not null and v_author <> new.user_id
     and not exists (select 1 from public.notifications n where n.user_id = v_author and n.actor_id = new.user_id
        and n.post_id = v_post and n.type = 'comment_reaction') then
    insert into public.notifications (user_id, actor_id, type, post_id, text, emoji)
    values (v_author, new.user_id, 'comment_reaction', v_post, 'reacted to your comment', new.type);
  end if;
  return new;
end $$;
create trigger notify_comment_reaction after insert on public.comment_reactions
  for each row execute function public.notify_comment_reaction();

-- @mentions are stored in the text as @[Full Name](uuid)
create or replace function public.notify_mentions() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_post uuid; v_author uuid;
begin
  if tg_table_name = 'posts' then v_post := new.id; v_author := new.author_id;
  else v_post := new.post_id; v_author := new.author_id; end if;
  insert into public.notifications (user_id, actor_id, type, post_id, text)
  select distinct (m[1])::uuid, v_author, 'mention', v_post,
         case when tg_table_name = 'posts' then 'mentioned you in a post' else 'mentioned you in a comment' end
  from regexp_matches(coalesce(new.body, ''), '@\[[^\]]+\]\(([0-9a-fA-F-]{36})\)', 'g') as m
  where (m[1])::uuid <> v_author
    and exists (select 1 from public.profiles p where p.id = (m[1])::uuid and p.status = 'active');
  return new;
end $$;
create trigger notify_mentions_posts after insert on public.posts
  for each row execute function public.notify_mentions();
create trigger notify_mentions_comments after insert on public.comments
  for each row execute function public.notify_mentions();

-- Best answer on questions
create or replace function public.notify_best_answer() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_author uuid;
begin
  if new.best_comment_id is not null and new.best_comment_id is distinct from old.best_comment_id then
    select author_id into v_author from public.comments where id = new.best_comment_id;
    if v_author is not null and v_author <> auth.uid() then
      insert into public.notifications (user_id, actor_id, type, post_id, text)
      values (v_author, auth.uid(), 'best_answer', new.id, 'marked your reply as the best answer');
    end if;
  end if;
  return new;
end $$;
create trigger notify_best_answer after update on public.posts
  for each row execute function public.notify_best_answer();

-- Onboarding activity counts for the Get started checklist
create or replace function public.my_activity() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'posts', (select count(*) from public.posts where author_id = auth.uid()),
    'comments', (select count(*) from public.comments where author_id = auth.uid()),
    'reactions', (select count(*) from public.reactions where user_id = auth.uid()),
    'shoutouts', (select count(*) from public.posts where author_id = auth.uid() and type = 'shoutout'),
    'acks', (select count(*) from public.acknowledgements where user_id = auth.uid()))
$$;

-- Permissions
revoke execute on all functions in schema public from public, anon;
revoke execute on function public.notify_comment_reaction(), public.notify_mentions(), public.notify_best_answer()
  from authenticated;
grant execute on function public.my_activity() to authenticated;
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
-- =====================================================================
-- CHT Connect v1.5 update: in-app live streaming, YouTube Live and
-- Facebook Live sources. Live video signalling runs over Supabase
-- Realtime broadcast channels (no table needed).
-- =====================================================================
alter table public.posts add column if not exists live_source text check (live_source in ('app','youtube','facebook','vimeo','teams','other'));

-- What's new first: important flag and unseen counts per group
alter table public.posts add column if not exists priority text not null default 'normal' check (priority in ('normal','important'));

create or replace function public.unseen_counts()
returns table (group_id uuid, n int)
language sql stable set search_path = public as $$
  select p.group_id, count(*)::int
  from public.posts p
  where p.created_at > now() - interval '30 days'
    and p.author_id <> auth.uid()
    and not exists (select 1 from public.post_views v where v.post_id = p.id and v.user_id = auth.uid())
  group by p.group_id
$$;
revoke execute on function public.unseen_counts() from public, anon;
grant execute on function public.unseen_counts() to authenticated;

create index if not exists post_views_user_idx on public.post_views (user_id, post_id);
-- =====================================================================
-- CHT Connect v1.6 update: admin trends, email privacy
-- =====================================================================
create or replace function public.admin_trends() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return jsonb_build_object(
    'members', (select jsonb_agg(c order by d) from (select d, (select count(*) from public.profiles p where p.status = 'active' and p.created_at < d + interval '1 day')::int c from generate_series(current_date - 13, current_date, interval '1 day') d) x),
    'posts', (select jsonb_agg(c order by d) from (select d, (select count(*) from public.posts p where p.created_at >= d and p.created_at < d + interval '1 day')::int c from generate_series(current_date - 13, current_date, interval '1 day') d) x),
    'pending', (select jsonb_agg(c order by d) from (select d, (select count(*) from public.profiles p where p.status = 'pending' and p.created_at < d + interval '1 day')::int c from generate_series(current_date - 13, current_date, interval '1 day') d) x),
    'reports', (select jsonb_agg(c order by d) from (select d, (select count(*) from public.reports r where r.created_at >= d and r.created_at < d + interval '1 day')::int c from generate_series(current_date - 13, current_date, interval '1 day') d) x)
  );
end $$;
revoke execute on function public.admin_trends() from public, anon;
grant execute on function public.admin_trends() to authenticated;

insert into public.settings (key, value) values ('show_staff_emails', 'false') on conflict (key) do nothing;

-- Email privacy: the email column is no longer readable directly
revoke select on public.profiles from anon, authenticated;
grant select (id, full_name, role, status, job_title, department, campus, course, intake, bio, phone, avatar_url, cover_url, birthday, started_on, created_at, last_seen_at, onboarded_at) on public.profiles to authenticated;

create or replace function public.contact_email(u uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p.id = auth.uid() or public.is_admin() then p.email
    when p.role in ('staff','admin') and (public.is_staff() or public.setting_on('show_staff_emails')) then p.email
    else null end
  from public.profiles p where p.id = u and public.is_active()
$$;
revoke execute on function public.contact_email(uuid) from public, anon;
grant execute on function public.contact_email(uuid) to authenticated;

create or replace function public.admin_users()
returns setof public.profiles
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query select * from public.profiles order by created_at desc;
end $$;
revoke execute on function public.admin_users() from public, anon;
grant execute on function public.admin_users() to authenticated;
-- =====================================================================
-- CHT Connect v1.7 update: one-click demo data (load and delete)
-- Demo people are created with @demo.chtconnect.test emails and no
-- password, so nobody can sign in as them. Everything they create, and
-- the demo groups and chats, is removed by demo_clear().
-- =====================================================================

create table if not exists public.demo_items (
  kind text not null,
  id uuid not null,
  primary key (kind, id)
);
alter table public.demo_items enable row level security;
revoke all on public.demo_items from anon, authenticated;

create or replace function public.demo_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return jsonb_build_object(
    'people', (select count(*) from public.profiles where email like '%@demo.chtconnect.test'),
    'groups', (select count(*) from public.demo_items where kind = 'group'),
    'posts', (select count(*) from public.posts p join public.profiles u on u.id = p.author_id where u.email like '%@demo.chtconnect.test'),
    'chats', (select count(*) from public.demo_items where kind = 'chat'));
end $$;

create or replace function public.demo_clear() returns jsonb
language plpgsql volatile security definer set search_path = public, auth as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select count(*) into n from public.profiles where email like '%@demo.chtconnect.test';
  delete from public.notifications where actor_id in (select id from public.profiles where email like '%@demo.chtconnect.test');
  delete from public.chats where id in (select id from public.demo_items where kind = 'chat');
  delete from public.groups where id in (select id from public.demo_items where kind = 'group');
  delete from public.demo_items;
  delete from auth.users where email like '%@demo.chtconnect.test';
  return jsonb_build_object('removed_people', n);
end $$;

create or replace function public.demo_load() returns jsonb
language plpgsql volatile security definer set search_path = public, auth, extensions as $$
declare
  me uuid := auth.uid();
  u jsonb := '{}'::jsonb;
  ppl text[][] := array[
    -- key, name, role, status, job title or course, department or intake, campus, bio
    ['sarah','Sarah Nguyen','staff','active','Head Trainer','Commercial Cookery','Melbourne','Twenty years in kitchens from Flinders Lane to Hong Kong. Ask me about stocks and sauces.'],
    ['tom','Tom Barrett','staff','active','Bar and Barista Trainer','Bar and Barista','Melbourne','Former head bartender. Latte art, classic cocktails and RSA.'],
    ['lucia','Lucia Romano','staff','active','Cookery Trainer','Commercial Cookery','Melbourne','Pastry nerd. If it has butter and patience in it, I am in.'],
    ['priya','Priya Sharma','staff','active','Student Services Officer','Student Services','Melbourne','First stop for enrolments, timetables and anything you are not sure about.'],
    ['james','James O''Connor','staff','active','Hospitality Trainer','Hospitality','Online','I look after our online learners and the front of house units.'],
    ['jack','Jack Wilson','learner','active','SIT30821 Certificate III in Commercial Cookery','Feb 2026','Melbourne','Apprentice at a CBD bistro. Loving the butchery units.'],
    ['mei','Mei Chen','learner','active','SIT30821 Certificate III in Commercial Cookery','Feb 2026','Melbourne','Working towards my own dumpling bar one day.'],
    ['aisha','Aisha Rahman','learner','active','SIT40521 Certificate IV in Kitchen Management','Jul 2026','Melbourne','Sous chef learning the management side.'],
    ['liam','Liam Kelly','learner','active','Bar and Barista short course','Nov 2026','Melbourne','Career change from retail. Coffee obsessed.'],
    ['olivia','Olivia Martin','learner','active','SIT30821 Certificate III in Commercial Cookery','Feb 2026','Melbourne',''],
    ['noah','Noah Patel','learner','active','SIT20421 Certificate II in Cookery','Oct 2026','Online','Just started. Keen to learn everything.'],
    ['zara','Zara Ahmed','learner','active','SIT40521 Certificate IV in Kitchen Management','Jul 2026','Online',''],
    ['ana','Ana Silva','learner','pending','SIT30821 Certificate III in Commercial Cookery','Feb 2027','Melbourne',''],
    ['daniel','Daniel Lee','learner','pending','Bar and Barista short course','Jan 2027','Melbourne','']];
  i int; uid uuid; k text;
  g_class uuid; g_cocktail uuid; g_trainers uuid;
  g_ann uuid; g_comm uuid; g_staff uuid; g_learn uuid; g_cook uuid; g_bar uuid; g_jobs uuid;
  p uuid; p2 uuid; c uuid; c2 uuid; ch uuid;
  img text := 'https://images.unsplash.com/photo-%s?w=1400&q=75&auto=format&fit=crop';
  rx text[] := array['like','love','celebrate','like','thanks','excited','like','love','praise','happy'];
  ts timestamptz;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if exists (select 1 from public.profiles where email like '%@demo.chtconnect.test') then
    raise exception 'Demo data is already loaded. Delete it first if you want a fresh set.';
  end if;

  -- people
  for i in 1 .. array_length(ppl, 1) loop
    uid := gen_random_uuid(); k := ppl[i][1];
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
    values (uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@demo.chtconnect.test', '',
            now(), jsonb_build_object('full_name', ppl[i][2]), '{"provider":"email","providers":["email"]}'::jsonb,
            now() - ((array_length(ppl, 1) - i) || ' days')::interval, now());
    update public.profiles set full_name = ppl[i][2], role = ppl[i][3], status = ppl[i][4],
      job_title = case when ppl[i][3] = 'staff' then ppl[i][5] end,
      department = case when ppl[i][3] = 'staff' then ppl[i][6] end,
      course = case when ppl[i][3] = 'learner' then ppl[i][5] end,
      intake = case when ppl[i][3] = 'learner' then ppl[i][6] end,
      campus = ppl[i][7], bio = nullif(ppl[i][8], ''),
      phone = case when ppl[i][3] = 'staff' then '(03) 9654 15' || lpad(i::text, 2, '0') end,
      created_at = now() - ((40 - i * 2) || ' days')::interval,
      last_seen_at = now() - (i || ' hours')::interval,
      onboarded_at = case when ppl[i][4] = 'active' then now() end
    where id = uid;
    u := u || jsonb_build_object(k, uid);
  end loop;
  -- celebrations: a birthday tomorrow and a work anniversary in a few days
  update public.profiles set birthday = make_date(2003, extract(month from current_date + 1)::int, extract(day from current_date + 1)::int) where id = (u->>'mei')::uuid;
  update public.profiles set birthday = make_date(1988, extract(month from current_date)::int, extract(day from current_date)::int) where id = (u->>'lucia')::uuid;
  update public.profiles set started_on = (current_date + 3) - interval '5 years' where id = (u->>'tom')::uuid;
  update public.profiles set started_on = current_date - interval '8 years 2 months' where id = (u->>'sarah')::uuid;

  -- existing groups
  select id into g_ann from public.groups where name = 'CHT Announcements';
  select id into g_comm from public.groups where name = 'CHT Community';
  select id into g_staff from public.groups where name = 'Staff Lounge';
  select id into g_learn from public.groups where name = 'Learner Lounge';
  select id into g_cook from public.groups where name = 'Commercial Cookery';
  select id into g_bar from public.groups where name = 'Bar and Barista';
  select id into g_jobs from public.groups where name = 'Jobs Board';

  -- demo members in the course groups (removed with the demo people)
  insert into public.group_members (group_id, user_id, role) select g_cook, (u->>x)::uuid, case when x in ('sarah','lucia') then 'admin' else 'member' end
    from unnest(array['sarah','lucia','jack','mei','aisha','olivia','noah','zara']) x where g_cook is not null on conflict do nothing;
  insert into public.group_members (group_id, user_id, role) select g_bar, (u->>x)::uuid, case when x = 'tom' then 'admin' else 'member' end
    from unnest(array['tom','liam','jack','james']) x where g_bar is not null on conflict do nothing;

  -- demo groups
  insert into public.groups (name, description, privacy, audience, kind, posting, colour, created_by, cover_url)
  values ('Feb 2026 Cookery Class', 'SIT30821 learners in the February 2026 intake with Sarah and Lucia. Class notes, menus and placement questions.', 'closed', 'everyone', 'class', 'members', '#7a2e3a', (u->>'sarah')::uuid, format(img, '1556910103-1c02745aae4d'))
  returning id into g_class;
  insert into public.groups (name, description, privacy, audience, kind, posting, colour, created_by)
  values ('Cocktail Club', 'Recipes, techniques and the odd competition. Staff and learners welcome.', 'open', 'everyone', 'interest', 'members', '#4a5a2a', (u->>'tom')::uuid)
  returning id into g_cocktail;
  insert into public.groups (name, description, privacy, audience, kind, posting, colour, created_by)
  values ('Trainers Room', 'Private space for trainers and assessors. Moderation, validation and PD.', 'secret', 'staff', 'team', 'members', '#1f4e5f', (u->>'lucia')::uuid)
  returning id into g_trainers;
  insert into public.demo_items values ('group', g_class), ('group', g_cocktail), ('group', g_trainers);

  insert into public.group_members (group_id, user_id, role) select g_class, (u->>x)::uuid, case when x = 'lucia' then 'admin' else 'member' end
    from unnest(array['lucia','jack','mei','olivia']) x on conflict do nothing;
  insert into public.group_members (group_id, user_id, role) values (g_class, me, 'member') on conflict do nothing;
  insert into public.group_members (group_id, user_id, role, status) values (g_class, (u->>'noah')::uuid, 'member', 'pending'), (g_class, (u->>'ana')::uuid, 'member', 'pending') on conflict do nothing;
  insert into public.group_members (group_id, user_id) select g_cocktail, (u->>x)::uuid from unnest(array['liam','jack','priya','aisha','zara','mei']) x on conflict do nothing;
  insert into public.group_members (group_id, user_id) values (g_cocktail, me) on conflict do nothing;
  insert into public.group_members (group_id, user_id) select g_trainers, (u->>x)::uuid from unnest(array['sarah','tom','james']) x on conflict do nothing;
  insert into public.group_members (group_id, user_id, role) values (g_trainers, me, 'admin') on conflict do nothing;

  -- ---------------- posts ----------------
  -- important announcement with acknowledgement, Home
  insert into public.posts (author_id, type, priority, require_ack, pinned, body, created_at)
  values ((u->>'priya')::uuid, 'announcement', 'important', true, true,
    E'Campus closed over the Christmas break\nCHT is closed from 24/12/2026 and reopens on 05/01/2027. Classes, assessments and Student Services pause over this time. If you have an assessment due in that window, talk to your trainer before Friday so we can sort out a new date.', now() - interval '3 hours')
  returning id into p;
  insert into public.acknowledgements (post_id, user_id) select p, (u->>x)::uuid from unnest(array['sarah','tom','lucia','jack','mei','james']) x;
  insert into public.comments (post_id, author_id, body, created_at) values (p, (u->>'jack')::uuid, 'Does this include the Saturday practical class on the 27th?', now() - interval '2 hours') returning id into c;
  insert into public.comments (post_id, author_id, parent_id, body, created_at) values (p, (u->>'priya')::uuid, c, 'Yes Jack, that one moves to 10/01/2027. Sarah will confirm in your class group.', now() - interval '100 minutes');

  -- normal announcement in CHT Announcements
  if g_ann is not null then
    insert into public.posts (author_id, group_id, type, body, created_at) values ((u->>'sarah')::uuid, g_ann, 'announcement',
      E'New kitchen uniform from February\nAll cookery learners will get the new CHT chef jacket and apron at their first class in 2027. Black non-slip shoes are still required. #uniform', now() - interval '2 days')
    returning id into p;
    insert into public.reactions (post_id, user_id, type) select p, (u->>x)::uuid, 'like' from unnest(array['jack','mei','olivia','aisha']) x;
  end if;

  -- shout-outs
  insert into public.posts (author_id, type, shoutout_to, badge, body, created_at) values ((u->>'tom')::uuid, 'shoutout', me, 'above',
    'For jumping in on the Saturday bar class when we were a trainer down. The learners did not miss a beat.', now() - interval '5 hours') returning id into p;
  insert into public.reactions (post_id, user_id, type) select p, (u->>x)::uuid, rx[o::int] from unnest(array['sarah','lucia','priya','liam','jack','james']) with ordinality t(x, o);
  insert into public.comments (post_id, author_id, body, created_at) values (p, (u->>'sarah')::uuid, 'Legend 🙌', now() - interval '4 hours');

  insert into public.posts (author_id, type, shoutout_to, badge, body, group_id, created_at) values ((u->>'sarah')::uuid, 'shoutout', (u->>'jack')::uuid, 'learner',
    'Jack ran the pass on Thursday night service like he had been doing it for years. Calm, clear and kind to the team.', g_class, now() - interval '1 day') returning id into p;
  insert into public.reactions (post_id, user_id, type) select p, (u->>x)::uuid, rx[o::int + 2] from unnest(array['mei','olivia','lucia']) with ordinality t(x, o);
  insert into public.reactions (post_id, user_id, type) values (p, me, 'celebrate');

  insert into public.posts (author_id, type, shoutout_to, badge, body, created_at) values ((u->>'priya')::uuid, 'shoutout', (u->>'lucia')::uuid, 'team',
    'Lucia stayed back to help three learners finish their portfolio photos before the deadline. Thank you!', now() - interval '3 days') returning id into p;
  insert into public.reactions (post_id, user_id, type) select p, (u->>x)::uuid, 'love' from unnest(array['sarah','tom','james','aisha']) x;

  insert into public.posts (author_id, type, shoutout_to, badge, body, created_at) values ((u->>'lucia')::uuid, 'shoutout', (u->>'mei')::uuid, 'milestone',
    'Mei has signed off every unit in her first block. Halfway there!', now() - interval '6 days') returning id into p;
  insert into public.reactions (post_id, user_id, type) select p, (u->>x)::uuid, 'celebrate' from unnest(array['jack','olivia','sarah']) x;

  insert into public.posts (author_id, type, shoutout_to, badge, body, created_at) values ((u->>'sarah')::uuid, 'shoutout', (u->>'liam')::uuid, 'welcome',
    'Welcome to CHT, Liam. Great first day on the machines.', now() - interval '8 days');
  insert into public.posts (author_id, type, shoutout_to, badge, body, group_id, created_at) values ((u->>'james')::uuid, 'shoutout', (u->>'tom')::uuid, 'trainer',
    'Tom''s RSA refresher had the whole room engaged. Best feedback scores this term.', g_trainers, now() - interval '4 days');

  -- events
  insert into public.posts (author_id, type, body, event_start, event_end, event_location, created_at) values ((u->>'priya')::uuid, 'event',
    E'End of year graduation\nCelebrate our graduates with family and friends. Canapés made by the Certificate IV class.', date_trunc('day', now()) + interval '3 days 17 hours 30 minutes', date_trunc('day', now()) + interval '3 days 20 hours', 'Level 3, 28 Elizabeth Street, Melbourne', now() - interval '4 days')
  returning id into p;
  insert into public.rsvps (post_id, user_id, status) select p, (u->>x)::uuid, s from (values ('sarah','going'),('tom','going'),('jack','going'),('mei','going'),('aisha','maybe'),('olivia','going'),('james','no')) v(x, s);
  insert into public.posts (author_id, type, body, event_start, event_end, event_location, group_id, created_at) values ((u->>'tom')::uuid, 'event',
    E'Cocktail masterclass: summer spritzes\nThree spritzes, one non-alcoholic. Bring your RSA card.', date_trunc('day', now()) + interval '1 day 18 hours', date_trunc('day', now()) + interval '1 day 20 hours', 'Training bar, Level 3', g_cocktail, now() - interval '2 days')
  returning id into p;
  insert into public.rsvps (post_id, user_id, status) select p, (u->>x)::uuid, 'going' from unnest(array['liam','jack','priya','zara']) x;
  insert into public.posts (author_id, type, body, event_start, event_end, event_location, group_id, created_at) values ((u->>'lucia')::uuid, 'event',
    E'Trainer PD: assessing with the 2025 Standards\nShort session on evidence and validation. Lunch provided.', date_trunc('day', now()) + interval '5 days 12 hours', date_trunc('day', now()) + interval '5 days 14 hours', 'Boardroom', g_trainers, now() - interval '1 day');
  insert into public.posts (author_id, type, body, event_start, event_end, event_location, group_id, created_at) values ((u->>'sarah')::uuid, 'event',
    E'Knife skills practical\nBring your full kit. Brunoise, julienne and chiffonade.', date_trunc('day', now()) - interval '5 days' + interval '9 hours', date_trunc('day', now()) - interval '5 days' + interval '13 hours', 'Kitchen 2', g_class, now() - interval '9 days');

  -- polls
  insert into public.posts (author_id, type, body, poll_options, group_id, created_at) values ((u->>'tom')::uuid, 'poll', 'What should next month''s masterclass be?',
    '["Classic martinis","Tiki night","Low and no alcohol","Coffee cocktails"]'::jsonb, g_cocktail, now() - interval '20 hours') returning id into p;
  insert into public.poll_votes (post_id, user_id, option_index) select p, (u->>x)::uuid, o from (values ('liam',3),('jack',1),('priya',2),('aisha',1),('zara',1),('mei',0)) v(x, o);
  insert into public.posts (author_id, type, body, poll_options, created_at) values ((u->>'priya')::uuid, 'poll', 'Which day suits you best for the learner barbecue?',
    '["Friday lunch","Saturday afternoon","Not fussed"]'::jsonb, now() - interval '30 hours') returning id into p;
  insert into public.poll_votes (post_id, user_id, option_index) select p, (u->>x)::uuid, o from (values ('jack',0),('mei',0),('olivia',1),('noah',2),('liam',0),('sarah',0)) v(x, o);

  -- question with best answer
  insert into public.posts (author_id, type, body, group_id, created_at) values ((u->>'jack')::uuid, 'question',
    'How long should we rest a brisket after it comes out? Getting mixed advice at work. #butchery', g_class, now() - interval '7 hours') returning id into p;
  insert into public.comments (post_id, author_id, body, created_at) values (p, (u->>'mei')::uuid, 'My chef says 30 minutes minimum.', now() - interval '6 hours');
  insert into public.comments (post_id, author_id, body, created_at) values (p, (u->>'lucia')::uuid, 'At least an hour, wrapped, ideally two in a warm esky or holding oven. It keeps cooking a little and the juices settle, so it slices clean.', now() - interval '5 hours') returning id into c;
  update public.posts set best_comment_id = c where id = p;
  insert into public.comment_reactions (comment_id, user_id, type) select c, (u->>x)::uuid, 'thanks' from unnest(array['jack','mei','olivia']) x;
  insert into public.comments (post_id, author_id, parent_id, body, created_at) values (p, (u->>'jack')::uuid, c, 'Thanks Lucia, trying it this weekend.', now() - interval '4 hours');

  -- photo posts
  if g_cook is not null then
    insert into public.posts (author_id, type, body, media, group_id, created_at) values ((u->>'lucia')::uuid, 'update',
      'Plating practice from today''s Certificate IV class. Look at the colour on these. #plating',
      jsonb_build_array(format(img, '1504674900247-0877df9cc836'), format(img, '1540189549336-e6e99c3679fe'), format(img, '1565299624946-b28f40a0ae38')), g_cook, now() - interval '9 hours') returning id into p;
    insert into public.reactions (post_id, user_id, type) select p, (u->>x)::uuid, rx[o::int] from unnest(array['sarah','jack','mei','aisha','zara','olivia','noah']) with ordinality t(x, o);
    insert into public.comments (post_id, author_id, body, created_at) values (p, (u->>'aisha')::uuid, 'The second one is mine! 😄', now() - interval '8 hours') returning id into c;
    insert into public.comment_reactions (comment_id, user_id, type) values (c, (u->>'lucia')::uuid, 'love');
  end if;
  if g_bar is not null then
    insert into public.posts (author_id, type, body, media, group_id, created_at) values ((u->>'tom')::uuid, 'update',
      'Latte art wall of fame from this week''s barista class ☕ Liam nailed his first rosetta.',
      jsonb_build_array(format(img, '1509042239860-f550ce710b93'), format(img, '1495474472287-4d71bcdd2085')), g_bar, now() - interval '26 hours') returning id into p;
    insert into public.reactions (post_id, user_id, type) select p, (u->>x)::uuid, 'love' from unnest(array['liam','jack','james']) x;
    insert into public.comments (post_id, author_id, body, created_at) values (p, (u->>'liam')::uuid, 'Took me 40 attempts but we got there', now() - interval '25 hours');
  end if;
  insert into public.posts (author_id, type, body, media, group_id, created_at) values ((u->>'tom')::uuid, 'update',
    'Tonight''s line-up for the club. Recipes in the comments.',
    jsonb_build_array(format(img, '1514362545857-3bc16c4c7d1b'), format(img, '1551024709-8f23befc6f87'), format(img, '1556679343-c7306c1976bc'), format(img, '1470337458703-46ad1756a187')), g_cocktail, now() - interval '3 days') returning id into p;
  insert into public.reactions (post_id, user_id, type) select p, (u->>x)::uuid, 'excited' from unnest(array['liam','zara','priya']) x;
  insert into public.comments (post_id, author_id, body, created_at) values (p, (u->>'tom')::uuid, E'Aperol spritz: 60 ml prosecco, 40 ml Aperol, 20 ml soda, orange wheel.', now() - interval '3 days');

  -- video and live
  if g_cook is not null then
    insert into public.posts (author_id, type, body, link_url, group_id, created_at) values ((u->>'lucia')::uuid, 'video',
      E'Knife skills refresher\nWatch this before Thursday''s practical, especially the claw grip.', 'https://www.youtube.com/watch?v=G-Fg7l7G1zw', g_cook, now() - interval '2 days')
    returning id into p;
    insert into public.reactions (post_id, user_id, type) select p, (u->>x)::uuid, 'notes' from unnest(array['jack','mei','noah']) x;
  end if;
  insert into public.posts (author_id, type, live_source, live_status, live_started_at, body, link_url, created_at) values ((u->>'sarah')::uuid, 'live', 'youtube', 'ended',
    now() - interval '6 days', E'Town hall: 2027 course calendar\nReplay of Wednesday''s town hall.', 'https://www.youtube.com/live/G-Fg7l7G1zw', now() - interval '6 days');
  if g_bar is not null then
    insert into public.posts (author_id, type, live_source, live_status, event_start, body, link_url, group_id, created_at) values ((u->>'tom')::uuid, 'live', 'facebook', 'scheduled',
      date_trunc('day', now()) + interval '2 days 15 hours', E'Live on Facebook: espresso dial-in demo\nJoin us live from the training bar.', 'https://www.facebook.com/CHTMelbourne/videos/1234567890/', g_bar, now() - interval '12 hours');
  end if;

  -- everyday updates with mentions and topics
  insert into public.posts (author_id, type, body, group_id, created_at) values ((u->>'priya')::uuid, 'update',
    format('Cake alert 🎂 in the staff kitchen for Lucia''s birthday. @[Andrew Macpherson](%s) you get first slice.', me), g_staff, now() - interval '50 minutes') returning id into p;
  insert into public.reactions (post_id, user_id, type) select p, (u->>x)::uuid, 'love' from unnest(array['sarah','tom','lucia','james']) x;
  insert into public.posts (author_id, type, body, group_id, created_at) values ((u->>'noah')::uuid, 'update',
    'Hi everyone, I''m Noah. Just started my Certificate II online. Anyone else studying from regional Victoria? #welcome', g_comm, now() - interval '15 hours') returning id into p;
  insert into public.comments (post_id, author_id, body, created_at) values (p, (u->>'zara')::uuid, 'Hi Noah! I''m in Ballarat, online too 👋', now() - interval '14 hours');
  insert into public.comments (post_id, author_id, body, created_at) values (p, (u->>'james')::uuid, 'Welcome Noah. I''m your online trainer, message me any time.', now() - interval '13 hours');
  insert into public.reactions (post_id, user_id, type) select p, (u->>x)::uuid, 'happy' from unnest(array['zara','james','priya','mei']) x;
  if g_jobs is not null then
    insert into public.posts (author_id, type, body, link_url, group_id, created_at) values ((u->>'priya')::uuid, 'update',
      E'Job: commis chef, full time, CBD restaurant\nGreat spot for Certificate III learners. Apply by 20/12/2026. Message me for the contact.', 'https://cht.edu.au', g_jobs, now() - interval '28 hours');
  end if;
  if g_learn is not null then
    insert into public.posts (author_id, type, body, group_id, created_at) values ((u->>'olivia')::uuid, 'update',
      'Study group for the food safety unit this Thursday in the library? 📚', g_learn, now() - interval '18 hours') returning id into p;
    insert into public.comments (post_id, author_id, body, created_at) values (p, (u->>'mei')::uuid, 'I''m in!', now() - interval '17 hours');
  end if;
  insert into public.posts (author_id, type, body, group_id, created_at) values ((u->>'mei')::uuid, 'update',
    'Can someone share the photos of the menu board from Tuesday? I forgot to take one.', g_class, now() - interval '40 minutes');

  -- a reported post for moderation testing
  insert into public.posts (author_id, type, body, group_id, created_at) values ((u->>'zara')::uuid, 'update',
    'Selling my knife kit cheap 💸 message me, cash only', g_comm, now() - interval '10 hours') returning id into p;
  insert into public.reports (post_id, reporter_id, reason, created_at) values (p, (u->>'noah')::uuid, 'Selling items is against the community guidelines', now() - interval '9 hours');

  -- engagement on your own posts so notifications have something to show
  for p in select id from public.posts where author_id = me loop
    insert into public.reactions (post_id, user_id, type) select p, (u->>x)::uuid, rx[o::int] from unnest(array['sarah','tom','priya','jack']) with ordinality t(x, o) on conflict do nothing;
    insert into public.comments (post_id, author_id, body) values (p, (u->>'sarah')::uuid, 'Testing, testing 👀');
  end loop;

  -- seen-by counts
  insert into public.post_views (post_id, user_id)
  select ps.id, pr.id from public.posts ps cross join public.profiles pr
  where pr.email like '%@demo.chtconnect.test' and pr.status = 'active' and random() < 0.6 and ps.author_id <> pr.id
  on conflict do nothing;

  -- saved by you
  insert into public.saved_posts (post_id, user_id) select id, me from public.posts where type in ('event','video') and author_id in (select id from public.profiles where email like '%@demo.chtconnect.test') limit 2;

  -- ---------------- chats ----------------
  insert into public.chats (is_group, created_by, created_at) values (false, (u->>'sarah')::uuid, now() - interval '1 day') returning id into ch;
  insert into public.demo_items values ('chat', ch);
  insert into public.chat_members (chat_id, user_id, last_read_at) values (ch, me, now() - interval '20 hours'), (ch, (u->>'sarah')::uuid, now());
  insert into public.messages (chat_id, sender_id, body, created_at) values
    (ch, (u->>'sarah')::uuid, 'Hi Andrew, quick one about the February timetable.', now() - interval '22 hours'),
    (ch, me, 'Sure, what do you need?', now() - interval '21 hours'),
    (ch, (u->>'sarah')::uuid, 'Can we move the Thursday practical to Kitchen 2? Kitchen 1 is booked for the Cert IV assessments.', now() - interval '30 minutes'),
    (ch, (u->>'sarah')::uuid, 'No rush, whenever you get a chance 🙏', now() - interval '29 minutes');
  update public.chat_members set last_read_at = now() - interval '20 hours' where chat_id = ch and user_id = me;

  insert into public.chats (is_group, name, created_by, created_at) values (true, 'Graduation planning', (u->>'priya')::uuid, now() - interval '3 days') returning id into ch;
  insert into public.demo_items values ('chat', ch);
  insert into public.chat_members (chat_id, user_id, last_read_at) select ch, x, now() - interval '2 days' from unnest(array[me, (u->>'priya')::uuid, (u->>'sarah')::uuid, (u->>'lucia')::uuid]) x;
  insert into public.messages (chat_id, sender_id, body, created_at) values
    (ch, (u->>'priya')::uuid, 'Venue is confirmed for the graduation 🎓', now() - interval '3 days'),
    (ch, (u->>'lucia')::uuid, 'Cert IV class is doing canapés. I need numbers by Monday.', now() - interval '2 days'),
    (ch, (u->>'sarah')::uuid, 'Currently 46 RSVPs plus families. Call it 120.', now() - interval '3 hours'),
    (ch, (u->>'priya')::uuid, 'Andrew, are you happy to say a few words?', now() - interval '2 hours');

  insert into public.chats (is_group, created_by, created_at) values (false, (u->>'jack')::uuid, now() - interval '2 days') returning id into ch;
  insert into public.demo_items values ('chat', ch);
  insert into public.chat_members (chat_id, user_id, last_read_at) values (ch, me, now()), (ch, (u->>'jack')::uuid, now());
  insert into public.messages (chat_id, sender_id, body, created_at) values
    (ch, (u->>'jack')::uuid, 'Hi Andrew, thanks for sorting my placement paperwork.', now() - interval '2 days'),
    (ch, me, 'No worries Jack, good luck with it.', now() - interval '47 hours');

  -- drop the sign-up alerts for demo people who are already approved
  delete from public.notifications where type = 'signup' and actor_id in (select id from public.profiles where email like '%@demo.chtconnect.test' and status = 'active');
  delete from public.notifications where type = 'approved' and user_id in (select id from public.profiles where email like '%@demo.chtconnect.test');

  -- keep notifications to you only (the triggers may notify other real people)
  delete from public.notifications where actor_id in (select id from public.profiles where email like '%@demo.chtconnect.test')
    and user_id <> me and user_id not in (select id from public.profiles where email like '%@demo.chtconnect.test');

  return public.demo_status();
end $$;

revoke execute on function public.demo_status() from public, anon;
revoke execute on function public.demo_load() from public, anon;
revoke execute on function public.demo_clear() from public, anon;
grant execute on function public.demo_status() to authenticated;
grant execute on function public.demo_load() to authenticated;
grant execute on function public.demo_clear() to authenticated;
