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
