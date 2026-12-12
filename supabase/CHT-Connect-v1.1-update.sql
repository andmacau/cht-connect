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
