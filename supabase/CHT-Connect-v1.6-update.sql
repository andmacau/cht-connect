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
