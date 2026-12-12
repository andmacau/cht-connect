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
