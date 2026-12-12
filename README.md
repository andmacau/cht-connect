# CHT Connect

Staff and learner social network for Complete Hospitality Training. Workplace-style: home feed, groups, shout-outs, events, polls, announcements with read receipts, chats, notifications and an admin centre.

- Front end: static files (no build), deployed by Netlify from this repo.
- Back end: Supabase project **CHT-Connect** (`fhobnqrxyhxpgabbadqy`). Full setup SQL in `supabase/`.
- Emoji: Microsoft Fluent flat emoji (MIT licence), used for reactions, badges and typed emoji only. Reaction and badge images are bundled in `assets/emoji`; the rest load from jsDelivr.
- Demo mode: add `?demo=1` to the URL to try it with sample data (nothing is saved).

## Accounts
- `andrew@cht.edu.au` signs up as the admin.
- Any `@cht.edu.au` email signs up as staff and is live straight away.
- Everyone else signs up as a learner and waits for approval in Admin centre (unless auto approve is turned on in Settings).

## Version history
| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 12/12/2026 | Andrew Macpherson | First release |
| 1.1 | 12/12/2026 | Andrew Macpherson | Viva Engage style reactions (30, Fluent 3D emoji), comment reactions, emoji picker, @mentions, #topics, Q and A best answers, Seen by counts, Workplace style onboarding checklist, welcome tour and guides |
| 1.2 | 12/12/2026 | Andrew Macpherson | Refined look: flat Fluent emoji instead of 3D, line icons in the menu, composer, checklist and guides, CHT line illustrations for the welcome tour, shout-out badge medallion |
| 1.2.1 | 12/12/2026 | Andrew Macpherson | Fix: feed failed to load (ambiguous posts and comments link after best answers were added) |
| 1.3 | 12/12/2026 | Andrew Macpherson | Video posts (YouTube, Vimeo, Stream, mp4) with inline player, auto embed of video links, live video (live now, scheduled with countdown and reminders, replay), live chat, theatre view, Videos and live page |
| 1.4 | 12/12/2026 | Andrew Macpherson | Themes: CHT Teal, Hospitality, Fresh, Microsoft 365 and Midnight (dark). Personal choice under Appearance, admin sets the default for everyone |
| 1.5 | 12/12/2026 | Andrew Macpherson | Clean web addresses (/groups/staff-lounge, /posts/..., /people/...), in-app live streaming from camera or screen with studio, viewer and mini player, YouTube Live and Facebook Live sources, Facebook video embeds, what's new first Home (Important, Live, New, You are all caught up, For you and Latest), unseen counts on groups, important announcements, new Create post popup from Andrew's design |
| 1.5.1 | 12/12/2026 | Andrew Macpherson | Fix: app could sit on Loading in some browsers (sign-in lock); startup now shows the reason and a Try again button if anything fails |
| 1.6 | 12/12/2026 | Andrew Macpherson | Review changes: one navigation (sidebar on desktop, bottom bar on mobile), logomark with CHT Connect, slim setup progress bar, right column on Home only with empty boxes hidden, group icons and cover photos, member counts from 5, Your groups first, group starter prompts, fuller profiles with badges received, email privacy setting (show_staff_emails), People filters by campus and course, Chats start screen with suggestions, Events This week strip, Admin four key numbers with 14 day trend lines and Approve or Decline list, line icons for badges, consistent empty states |
| 1.6.1 | 12/12/2026 | Andrew Macpherson | Fix: sign-in after the email privacy change; logo legibility on small screens |
| 1.7 | 12/12/2026 | Andrew Macpherson | New shout-out popup (who, badge, why, live preview) with your own reason and icon option; shout-out posts restyled to match; badge picker fix; one-click Load test data and Delete test data in Admin centre > Settings |
| 1.7.1 | 12/12/2026 | Andrew Macpherson | Fix: page could hang when many posts arrived at once (new post counts and notification counts now refresh at most every couple of seconds) |
