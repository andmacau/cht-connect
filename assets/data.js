// CHT Connect data layer. Same API for Supabase (live) and demo (in memory).
const CFG = window.CHT_CONNECT_CONFIG || {}
const PROFILE_COLS = 'id,full_name,avatar_url,role,job_title,course,campus,department'
const PROFILE_ALL = 'id,full_name,role,status,job_title,department,campus,course,intake,bio,phone,avatar_url,cover_url,birthday,started_on,created_at,last_seen_at,onboarded_at'
const POST_SELECT = `*,
  author:profiles!posts_author_id_fkey(${PROFILE_COLS}),
  shoutee:profiles!posts_shoutout_to_fkey(${PROFILE_COLS}),
  grp:groups!posts_group_id_fkey(id,name,privacy,audience,colour),
  reactions(type,user_id),
  acknowledgements(user_id),
  poll_votes(option_index,user_id),
  rsvps(status,user_id),
  saved_posts(user_id),
  comments!comments_post_id_fkey(count),
  post_views(count)`

const norm = (r, me) => ({
  ...r,
  group: r.grp || null,
  media: r.media || [],
  poll_options: r.poll_options || [],
  reactions: r.reactions || [],
  acks: (r.acknowledgements || []).map(a => a.user_id),
  votes: r.poll_votes || [],
  rsvps: r.rsvps || [],
  saved: (r.saved_posts || []).some(s => s.user_id === me),
  comment_count: (r.comments && r.comments[0] && r.comments[0].count) || 0,
  views: (r.post_views && r.post_views[0] && r.post_views[0].count) || 0,
})

function err(e) { if (e) throw new Error(e.message || String(e)) }

// ---------------------------------------------------------------------
// Supabase (live)
// ---------------------------------------------------------------------
function supabaseApi() {
  const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
    // Simple in-tab lock: the default browser lock can hang forever after another tab or a crash
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, lock: async (_name, _timeout, fn) => await fn() },
  })
  let uid = null
  let channel = null

  const api = {
    mode: 'live',
    sb,
    async session() {
      const { data } = await sb.auth.getSession()
      uid = data.session?.user?.id || null
      if (!uid) return null
      const { data: p, error } = await sb.from('profiles').select(PROFILE_ALL).eq('id', uid).maybeSingle()
      err(error)
      sb.rpc('touch_seen').then(() => {})
      return p
    },
    onAuth(cb) { sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT' || ev === 'PASSWORD_RECOVERY') cb(ev) }) },
    async signIn(email, password) { const { error } = await sb.auth.signInWithPassword({ email, password }); err(error) },
    async signUp(full_name, email, password, course) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name, course }, emailRedirectTo: location.origin } })
      err(error); return data
    },
    async magicLink(email) { const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin, shouldCreateUser: false } }); err(error) },
    async resetPassword(email) { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/reset' }); err(error) },
    async setPassword(password) { const { error } = await sb.auth.updateUser({ password }); err(error) },
    async signOut() { if (channel) sb.removeChannel(channel); await sb.auth.signOut() },

    async settings() { const { data, error } = await sb.from('settings').select('*'); err(error); return Object.fromEntries(data.map(r => [r.key, r.value])) },
    async setSetting(key, value) { const { error } = await sb.from('settings').upsert({ key, value, updated_at: new Date().toISOString() }); err(error) },

    async myGroupIds() {
      const { data, error } = await sb.from('group_members').select('group_id,status,role').eq('user_id', uid); err(error); return data
    },
    async feed({ groupId, userId, type, saved, pinned, before, limit = 15, home } = {}) {
      let q = sb.from('posts').select(saved ? POST_SELECT.replace('saved_posts(user_id)', 'saved_posts!inner(user_id)') : POST_SELECT)
        .order('created_at', { ascending: false }).limit(limit)
      if (groupId) q = q.eq('group_id', groupId)
      if (userId) q = q.or(`author_id.eq.${userId},shoutout_to.eq.${userId}`)
      if (type) q = q.eq('type', type)
      if (saved) q = q.eq('saved_posts.user_id', uid)
      if (pinned) q = q.eq('pinned', true)
      if (before) q = q.lt('created_at', before)
      if (home) {
        const ids = home.filter(Boolean)
        q = ids.length ? q.or(`group_id.is.null,group_id.in.(${ids.join(',')})`) : q.is('group_id', null)
      }
      const { data, error } = await q; err(error)
      return data.map(r => norm(r, uid))
    },
    async post(id) {
      const { data, error } = await sb.from('posts').select(POST_SELECT).eq('id', id).maybeSingle(); err(error)
      return data ? norm(data, uid) : null
    },
    async createPost(p) {
      const { data, error } = await sb.from('posts').insert({ ...p, author_id: uid }).select('id').single(); err(error)
      return api.post(data.id)
    },
    async updatePost(id, patch) { const { error } = await sb.from('posts').update(patch).eq('id', id); err(error) },
    async deletePost(id) { const { error } = await sb.from('posts').delete().eq('id', id); err(error) },
    async react(postId, type) {
      if (!type) { const { error } = await sb.from('reactions').delete().match({ post_id: postId, user_id: uid }); err(error); return }
      const { error } = await sb.from('reactions').upsert({ post_id: postId, user_id: uid, type }); err(error)
    },
    async comments(postId) {
      const { data, error } = await sb.from('comments').select(`*, author:profiles!comments_author_id_fkey(${PROFILE_COLS}), reactions:comment_reactions(type,user_id)`).eq('post_id', postId).order('created_at'); err(error); return data
    },
    async addComment(postId, body, parentId) {
      const { error } = await sb.from('comments').insert({ post_id: postId, author_id: uid, body, parent_id: parentId || null }); err(error)
    },
    async deleteComment(id) { const { error } = await sb.from('comments').delete().eq('id', id); err(error) },
    async reactComment(commentId, type) {
      if (!type) { const { error } = await sb.from('comment_reactions').delete().match({ comment_id: commentId, user_id: uid }); err(error); return }
      const { error } = await sb.from('comment_reactions').upsert({ comment_id: commentId, user_id: uid, type }); err(error)
    },
    async commentReactors(commentId) {
      const { data, error } = await sb.from('comment_reactions').select(`type, user:profiles(${PROFILE_COLS})`).eq('comment_id', commentId); err(error); return data
    },
    async markBest(postId, commentId) { const { error } = await sb.from('posts').update({ best_comment_id: commentId }).eq('id', postId); err(error) },
    async seenIds(ids) {
      if (!ids.length) return new Set()
      const { data } = await sb.from('post_views').select('post_id').eq('user_id', uid).in('post_id', ids)
      return new Set((data || []).map(r => r.post_id))
    },
    async unseen() { const { data } = await sb.rpc('unseen_counts'); return data || [] },
    async view(ids) { if (!ids.length) return; await sb.from('post_views').upsert(ids.map(post_id => ({ post_id, user_id: uid })), { onConflict: 'post_id,user_id', ignoreDuplicates: true }) },
    async activity() { const { data, error } = await sb.rpc('my_activity'); err(error); return data },
    async ack(postId) { const { error } = await sb.from('acknowledgements').upsert({ post_id: postId, user_id: uid }); err(error) },
    async ackList(postId) {
      const { data, error } = await sb.from('acknowledgements').select(`created_at, user:profiles(${PROFILE_COLS})`).eq('post_id', postId).order('created_at'); err(error); return data
    },
    async vote(postId, idx) { const { error } = await sb.from('poll_votes').upsert({ post_id: postId, user_id: uid, option_index: idx }); err(error) },
    async rsvp(postId, status) { const { error } = await sb.from('rsvps').upsert({ post_id: postId, user_id: uid, status }); err(error) },
    async save(postId, on) {
      const r = on ? await sb.from('saved_posts').upsert({ post_id: postId, user_id: uid }) : await sb.from('saved_posts').delete().match({ post_id: postId, user_id: uid })
      err(r.error)
    },
    async reactors(postId) {
      const { data, error } = await sb.from('reactions').select(`type, user:profiles(${PROFILE_COLS})`).eq('post_id', postId); err(error); return data
    },

    async groups() {
      const [{ data, error }, mine] = await Promise.all([
        sb.from('groups').select('*, group_members(count)').order('name'), api.myGroupIds()])
      err(error)
      return data.map(g => {
        const m = mine.find(x => x.group_id === g.id)
        return { ...g, member_count: g.group_members?.[0]?.count || 0, my_status: m?.status || null, my_role: m?.role || null }
      })
    },
    async group(id) { return (await api.groups()).find(g => g.id === id) || null },
    async createGroup(g) {
      const { data, error } = await sb.from('groups').insert({ ...g, created_by: uid }).select('id').single(); err(error); return data.id
    },
    async updateGroup(id, patch) { const { error } = await sb.from('groups').update(patch).eq('id', id); err(error) },
    async deleteGroup(id) { const { error } = await sb.from('groups').delete().eq('id', id); err(error) },
    async joinGroup(id) { const { data, error } = await sb.rpc('join_group', { g: id }); err(error); return data },
    async leaveGroup(id) { const { error } = await sb.from('group_members').delete().match({ group_id: id, user_id: uid }); err(error) },
    async members(id) {
      const { data, error } = await sb.from('group_members').select(`role,status,joined_at, user:profiles(${PROFILE_COLS})`).eq('group_id', id); err(error)
      return data.filter(m => m.user)
    },
    async setMember(gid, userId, patch) { const { error } = await sb.from('group_members').update(patch).match({ group_id: gid, user_id: userId }); err(error) },
    async removeMember(gid, userId) { const { error } = await sb.from('group_members').delete().match({ group_id: gid, user_id: userId }); err(error) },
    async addMember(gid, userId) { const { error } = await sb.rpc('add_group_member', { g: gid, u: userId }); err(error) },

    async people({ q, role } = {}) {
      let x = sb.from('profiles').select(PROFILE_ALL).eq('status', 'active').order('full_name').limit(200)
      if (q) x = x.or(`full_name.ilike.%${q.replace(/[,()]/g, ' ')}%,job_title.ilike.%${q.replace(/[,()]/g, ' ')}%,course.ilike.%${q.replace(/[,()]/g, ' ')}%`)
      if (role === 'staff') x = x.in('role', ['staff', 'admin'])
      if (role === 'learner') x = x.eq('role', 'learner')
      const { data, error } = await x; err(error); return data
    },
    async profile(id) { const { data, error } = await sb.from('profiles').select(PROFILE_ALL).eq('id', id).maybeSingle(); err(error); return data },
    async email(id) { const { data } = await sb.rpc('contact_email', { u: id }); return data || null },
    async updateProfile(patch, id = uid) { const { error } = await sb.from('profiles').update(patch).eq('id', id); err(error) },
    async upload(file) {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
      const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
      const { error } = await sb.storage.from('media').upload(path, file, { cacheControl: '31536000', upsert: false }); err(error)
      return sb.storage.from('media').getPublicUrl(path).data.publicUrl
    },

    async chats() { const { data, error } = await sb.rpc('my_chats'); err(error); return data },
    async messages(chatId) {
      const { data, error } = await sb.from('messages').select('*').eq('chat_id', chatId).order('created_at').limit(500); err(error); return data
    },
    async send(chatId, body) { const { error } = await sb.from('messages').insert({ chat_id: chatId, sender_id: uid, body }); err(error) },
    async startChat(other) { const { data, error } = await sb.rpc('start_direct_chat', { other }); err(error); return data },
    async readChat(chatId) { await sb.rpc('mark_chat_read', { c: chatId }) },

    async notifications() {
      const { data, error } = await sb.from('notifications').select(`*, actor:profiles!notifications_actor_id_fkey(${PROFILE_COLS})`).eq('user_id', uid).order('created_at', { ascending: false }).limit(60); err(error); return data
    },
    async readNotifications(ids) {
      let q = sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', uid).is('read_at', null)
      if (ids) q = q.in('id', ids)
      const { error } = await q; err(error)
    },
    live({ onNotification, onMessage, onPost, onComment }) {
      if (channel) sb.removeChannel(channel)
      channel = sb.channel('cht-connect-' + uid)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, p => onNotification && onNotification(p.new))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, p => onMessage && onMessage(p.new))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, p => onPost && onPost(p.new))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comments' }, p => onComment && onComment(p.new))
        .subscribe()
    },

    // Live video signalling over Supabase Realtime broadcast + presence
    signal(postId, role, onEvent, onPresence) {
      const ch = sb.channel('live:' + postId, { config: { broadcast: { self: false }, presence: { key: uid + ':' + Math.random().toString(36).slice(2, 7) } } })
      ch.on('broadcast', { event: 'sig' }, ({ payload }) => onEvent(payload.t, payload))
      ch.on('presence', { event: 'sync' }, () => onPresence && onPresence(Object.values(ch.presenceState()).flat()))
      const ready = new Promise(res => ch.subscribe(st => { if (st === 'SUBSCRIBED') { ch.track({ role, user: uid }); res() } }))
      return { ready, send: (t, payload = {}) => ch.send({ type: 'broadcast', event: 'sig', payload: { ...payload, t } }), close: () => { try { ch.untrack(); sb.removeChannel(ch) } catch { } } }
    },
    async report(postId, commentId, reason) {
      const { error } = await sb.from('reports').insert({ post_id: postId || null, comment_id: commentId || null, reporter_id: uid, reason }); err(error)
    },
    async reports() {
      const { data, error } = await sb.from('reports').select(`*, reporter:profiles!reports_reporter_id_fkey(${PROFILE_COLS}), post:posts!reports_post_id_fkey(id,body,type,author_id,hidden), comment:comments!reports_comment_id_fkey(id,body,hidden)`).order('created_at', { ascending: false }).limit(100); err(error); return data
    },
    async resolveReport(r, action) {
      if (action === 'hide') {
        if (r.comment_id) err((await sb.from('comments').update({ hidden: true }).eq('id', r.comment_id)).error)
        else if (r.post_id) err((await sb.from('posts').update({ hidden: true }).eq('id', r.post_id)).error)
      }
      const { error } = await sb.from('reports').update({ status: action === 'hide' ? 'actioned' : 'dismissed', resolved_by: uid, resolved_at: new Date().toISOString() }).eq('id', r.id); err(error)
    },
    async allUsers() { const { data, error } = await sb.rpc('admin_users'); err(error); return data },
    async trends() { const { data } = await sb.rpc('admin_trends'); return data || {} },
    async demoStatus() { const { data, error } = await sb.rpc('demo_status'); if (error) return { missing: true }; return data },
    async demoLoad() { const { data, error } = await sb.rpc('demo_load'); err(error); return data },
    async demoClear() { const { data, error } = await sb.rpc('demo_clear'); err(error); return data },
    async stats() { const { data, error } = await sb.rpc('admin_stats'); err(error); return data },

    async search(q) {
      const s = q.replace(/[,()%]/g, ' ').trim()
      const [people, groups, posts] = await Promise.all([
        api.people({ q: s }),
        sb.from('groups').select('*').ilike('name', `%${s}%`).limit(20).then(r => (err(r.error), r.data)),
        sb.from('posts').select(POST_SELECT).ilike('body', `%${s}%`).order('created_at', { ascending: false }).limit(20).then(r => (err(r.error), r.data.map(x => norm(x, uid)))),
      ])
      return { people, groups, posts }
    },
    async events() {
      const { data, error } = await sb.from('posts').select(POST_SELECT).eq('type', 'event').gte('event_start', new Date(Date.now() - 864e5).toISOString()).order('event_start').limit(30); err(error)
      return data.map(r => norm(r, uid))
    },
    async recognition(days = 30) {
      const since = new Date(Date.now() - days * 864e5).toISOString()
      const { data, error } = await sb.from('posts').select(POST_SELECT).eq('type', 'shoutout').gte('created_at', since).order('created_at', { ascending: false }).limit(100); err(error)
      return data.map(r => norm(r, uid))
    },
  }
  return api
}

// ---------------------------------------------------------------------
// Demo (in memory, resets on reload)
// ---------------------------------------------------------------------
function demoApi() {
  const now = Date.now()
  const ago = (h) => new Date(now - h * 36e5).toISOString()
  const ahead = (d, h = 10) => { const x = new Date(now + d * 864e5); x.setHours(h, 0, 0, 0); return x.toISOString() }
  const id = () => Math.random().toString(36).slice(2, 10)
  const P = (pid, full_name, role, job_title, extra = {}) => ({ onboarded_at: null, id: pid, full_name, role, job_title, status: 'active', email: pid + '@demo', avatar_url: null, cover_url: null, campus: 'Melbourne', department: role === 'learner' ? null : 'Operations', course: null, bio: '', created_at: ago(900), ...extra })
  const db = {
    settings: { learner_dm: false, learner_home_posts: true, learner_create_groups: false, learner_auto_approve: false, community_guidelines: 'Be kind, be professional and keep it hospitality. Posts here are seen by CHT staff and learners. Do not share personal details, assessment answers or anything you would not say in class. Report anything that worries you and the CHT team will look at it.' },
    profiles: [
      P('andrew', 'Andrew Macpherson', 'admin', 'Group General Manager', { department: 'Leadership', bio: 'Keeping CHT running. Originally from Scotland, now firmly Melbourne.', started_on: '2021-08-04' }),
      P('warrick', 'Warrick Steabben', 'staff', 'Director and CEO', { department: 'Leadership' }),
      P('marnie', 'Marnie Craig', 'staff', 'Finance Controller', { department: 'Finance' }),
      P('sophie', 'Sophie Lanham', 'staff', 'Group Compliance Coordinator', { department: 'Compliance' }),
      P('matthew', 'Matthew Heneke', 'staff', 'Executive Assistant', { department: 'Leadership' }),
      P('lucia', 'Lucia Romano', 'staff', 'Commercial Cookery Trainer', { department: 'Training' }),
      P('tom', 'Tom Nguyen', 'staff', 'Bar and Barista Trainer', { department: 'Training' }),
      P('priya', 'Priya Sharma', 'learner', null, { course: 'SIT30821 Certificate III in Commercial Cookery', intake: 'Feb 2026' }),
      P('jack', 'Jack O\'Brien', 'learner', null, { course: 'SIT30821 Certificate III in Commercial Cookery', intake: 'Feb 2026' }),
      P('mei', 'Mei Chen', 'learner', null, { course: '6 Day Bar and Barista Course', intake: 'Dec 2026' }),
      P('sam', 'Sam Wilson', 'learner', null, { course: 'SIT40521 Certificate IV in Kitchen Management', intake: 'Jul 2026' }),
      P('ana', 'Ana Silva', 'learner', null, { course: 'SIT30821 Certificate III in Commercial Cookery', status: 'pending' }),
    ],
    groups: [
      { auto_join: 'everyone', id: 'g-ann', name: 'CHT Announcements', description: 'Official news from the CHT team. Only admins post here.', privacy: 'open', audience: 'everyone', kind: 'announcement', posting: 'admins', colour: '#072b31' },
      { auto_join: 'everyone', id: 'g-com', name: 'CHT Community', description: 'Everyone at CHT, staff and learners. Say hello, share wins and ask questions.', privacy: 'open', audience: 'everyone', kind: 'interest', posting: 'members', colour: '#0f5560' },
      { auto_join: 'staff', id: 'g-staff', name: 'Staff Lounge', description: 'For CHT staff only. Team updates, shout-outs and the odd cake alert.', privacy: 'closed', audience: 'staff', kind: 'team', posting: 'members', colour: '#3b4a6b' },
      { auto_join: 'learners', id: 'g-learn', name: 'Learner Lounge', description: 'For CHT learners. Study tips, placement stories and meeting your classmates.', privacy: 'open', audience: 'everyone', kind: 'class', posting: 'members', colour: '#8a5a2b' },
      { auto_join: 'none', id: 'g-cook', name: 'Commercial Cookery', description: 'SIT30821 learners and trainers. Kitchen tips, menus and placement chat.', privacy: 'open', audience: 'everyone', kind: 'class', posting: 'members', colour: '#7a3e48' },
      { auto_join: 'none', id: 'g-bar', name: 'Bar and Barista', description: 'Cocktails, coffee and the 6 Day Bar and Barista crew.', privacy: 'open', audience: 'everyone', kind: 'class', posting: 'members', colour: '#4b5d2e' },
      { auto_join: 'everyone', id: 'g-jobs', name: 'Jobs Board', description: 'Hospitality jobs and work placement opportunities shared by CHT.', privacy: 'open', audience: 'everyone', kind: 'interest', posting: 'admins', colour: '#235a7a' },
    ],
    members: [], posts: [], reactions: [], comments: [], acks: [], votes: [], rsvps: [], saved: [], creacts: [], views: [],
    chats: [], chat_members: [], messages: [], notifications: [], reports: [],
  }
  db.groups.forEach(g => g.created_at = ago(2000))
  const staffIds = ['andrew', 'warrick', 'marnie', 'sophie', 'matthew', 'lucia', 'tom']
  const learnerIds = ['priya', 'jack', 'mei', 'sam']
  const addM = (g, u, role = 'member', status = 'active') => db.members.push({ group_id: g, user_id: u, role, status, joined_at: ago(500) })
  ;[...staffIds, ...learnerIds].forEach(u => { addM('g-ann', u, u === 'andrew' ? 'admin' : 'member'); addM('g-com', u, u === 'andrew' ? 'admin' : 'member'); addM('g-jobs', u, u === 'andrew' ? 'admin' : 'member') })
  staffIds.forEach(u => addM('g-staff', u, u === 'andrew' ? 'admin' : 'member'))
  learnerIds.forEach(u => addM('g-learn', u))
  ;['lucia', 'priya', 'jack', 'sam', 'andrew'].forEach(u => addM('g-cook', u, u === 'lucia' ? 'admin' : 'member'))
  ;['tom', 'mei', 'andrew'].forEach(u => addM('g-bar', u, u === 'tom' ? 'admin' : 'member'))
  addM('g-learn', 'lucia', 'admin')

  const post = (o) => { const p = { id: o.id || id(), audience: 'everyone', type: 'update', body: '', media: [], poll_options: [], require_ack: false, pinned: false, hidden: false, group_id: null, created_at: ago(1), ...o }; db.posts.push(p); return p }
  const pImp = post({ author_id: 'warrick', type: 'announcement', priority: 'important', require_ack: true, pinned: true, created_at: ago(1.5),
    body: 'Campus closure: Monday 22/12/2026\nLevel 3 at 28 Elizabeth Street is closed on Monday for electrical works. All Monday classes move online. Your trainer will email your Teams link by Friday.' })
  const p1 = post({ author_id: 'andrew', type: 'announcement', require_ack: true, pinned: true, created_at: ago(20),
    body: 'Welcome to CHT Connect!\n\nThis is our new home for news, shout-outs and staying in touch, for staff and learners alike. Have a look around, update your profile photo and join the groups for your course.\n\nPlease read the community guidelines and tap "I have read this" below so we know it has reached you.' })
  const p2 = post({ author_id: 'warrick', type: 'shoutout', shoutout_to: 'sophie', badge: 'above', created_at: ago(5), group_id: 'g-staff', audience: 'staff',
    body: 'Sophie pulled the whole Tiki policy suite together in record time and kept every one of us on track. Above and beyond, thank you.' })
  const p3 = post({ author_id: 'lucia', type: 'shoutout', shoutout_to: 'priya', badge: 'learner', created_at: ago(8), group_id: 'g-cook',
    body: 'Priya nailed her Savoury Perfection service today. Calm under pressure and the jus was spot on. Chef in the making!' })
  const p4 = post({ author_id: 'tom', type: 'event', created_at: ago(26), group_id: 'g-bar', event_start: ahead(6, 16), event_end: ahead(6, 18), event_location: 'Lucas Room, Level 3, 28 Elizabeth Street',
    body: 'Bar and Barista graduation drinks\nCome and celebrate the December crew finishing their 6 Day course. Mocktails made by the graduates.' })
  const p5 = post({ author_id: 'matthew', type: 'poll', created_at: ago(30), group_id: 'g-staff', audience: 'staff',
    body: 'End of year team breakfast. Where are we going?', poll_options: ['Hardware Société', 'Higher Ground', 'Brunetti on Flinders Lane', 'Office pastries, I am busy'] })
  const p6 = post({ author_id: 'priya', created_at: ago(3), group_id: 'g-learn', body: 'Anyone else doing their placement at a hotel kitchen next month? 🧑‍🍳 Keen to compare notes on rosters and what to bring on day one. #placement' })
  const p7 = post({ author_id: 'marnie', created_at: ago(50), body: 'Reminder for staff: expense claims for December need to be in by 19/12/2026 so they make the last pay run before the break.', audience: 'staff' })
  const p8 = post({ author_id: 'andrew', type: 'shoutout', shoutout_to: 'lucia', badge: 'trainer', created_at: ago(70),
    body: 'Lucia has had 100 percent completion on her last two Commercial Cookery intakes. That is what great training looks like.' })
  const p9 = post({ author_id: 'andrew', created_at: ago(2), group_id: 'g-jobs', body: 'Now hiring 🔥 Breakfast chef at a CBD hotel, full time, apprentices welcome. @[Lucia Romano](lucia) has the details, or message me if you would like a referral. #jobs #placement' })
  const p10 = post({ author_id: 'mei', type: 'question', created_at: ago(6), group_id: 'g-bar', body: 'What milk ratio are you all using for a flat white on the Synesso? My microfoam keeps going too thick.' })
  const p11 = post({ author_id: 'sophie', type: 'event', created_at: ago(40), event_start: ahead(3, 11), event_end: ahead(3, 12), event_location: 'Teams', audience: 'staff',
    body: '2025 Standards refresher (30 minutes)\nQuick run through of the Outcome Standards changes before the new year. Bring your questions.' })
  const v1 = post({ author_id: 'lucia', type: 'video', group_id: 'g-cook', created_at: ago(12), link_url: 'https://www.youtube.com/watch?v=G-Fg7l7G1zw',
    body: 'Knife skills refresher before Monday\nWatch this before our practical on Monday. Focus on the claw grip and keeping your knife on the board. We will do brunoise and julienne in class 🔪' })
  const appLive = post({ id: 'live-kitchen', author_id: 'andrew', type: 'live', live_source: 'app', live_status: 'live', created_at: ago(0.1), live_started_at: ago(0.1), group_id: null,
    body: 'Live from the CHT kitchen\nChristmas canapés with the Commercial Cookery crew. Ask questions in the chat 🎄' })
  const lv = post({ author_id: 'andrew', type: 'live', live_source: 'youtube', live_status: 'ended', created_at: ago(30), live_started_at: ago(30), link_url: 'https://www.youtube.com/live/G-Fg7l7G1zw',
    body: 'CHT end of year town hall\nWrapping up 2026 and what is coming in 2027 for CHT and Tiki. Questions in the live chat please, we will answer as many as we can.' })
  const lsch = post({ author_id: 'tom', type: 'live', live_source: 'facebook', live_status: 'scheduled', group_id: 'g-bar', created_at: ago(20), event_start: ahead(1, 15), link_url: 'https://www.facebook.com/CHTMelbourne/videos/1234567890/',
    body: 'Live masterclass: three classic sours\nWhisky, amaretto and pisco sours with Tom. Bring a shaker if you have one at home.' })
  const r = (p, u, t = 'like') => db.reactions.push({ post_id: p.id, user_id: u, type: t, created_at: ago(1) })
  ;['warrick', 'sophie', 'marnie', 'lucia', 'priya', 'jack', 'mei'].forEach((u, i) => r(p1, u, ['like', 'celebrate', 'love', 'thanks', 'celebrate', 'like', 'praise'][i]))
  ;['andrew', 'marnie', 'matthew', 'lucia', 'tom'].forEach((u, i) => r(p2, u, ['praise', 'love', 'celebrate', 'medal', 'love'][i]))
  ;['andrew', 'jack', 'sam'].forEach(u => r(p3, u, 'celebrate'))
  ;['warrick', 'sophie', 'tom', 'priya'].forEach(u => r(p8, u, ['praise','medal','love','starstruck'][['warrick', 'sophie', 'tom', 'priya'].indexOf(u)]))
  ;['jack', 'sam'].forEach(u => r(p6, u, 'like'))
  ;['priya', 'sophie', 'warrick'].forEach(u => db.acks.push({ post_id: p1.id, user_id: u, created_at: ago(10) }))
  ;[['andrew', 1], ['sophie', 0], ['marnie', 1], ['lucia', 2], ['tom', 1]].forEach(([u, i]) => db.votes.push({ post_id: p5.id, user_id: u, option_index: i }))
  ;['mei', 'andrew', 'lucia'].forEach(u => db.rsvps.push({ post_id: p4.id, user_id: u, status: 'going' }))
  const c = (p, u, body, h, parent) => { const x = { id: id(), post_id: p.id, author_id: u, body, parent_id: parent || null, hidden: false, created_at: ago(h) }; db.comments.push(x); return x }
  c(p2, 'andrew', 'Couldn\'t agree more. Legend.', 4)
  const cl = c(p2, 'lucia', 'Thank you Sophie! 👏👏', 3)
  db.creacts.push({ comment_id: cl.id, user_id: 'sophie', type: 'love' })
  const c1 = c(p6, 'jack', 'Me! Starting at the Langham on the 12th.', 2.5)
  c(p6, 'priya', 'Nice, we should catch up after week one.', 2, c1.id)
  const ct = c(p10, 'tom', 'Stretch less, roll more. Aim for wet paint texture ☕ I will show you tomorrow.', 5)
  c(p10, 'lucia', 'Tom is the microfoam wizard, listen to him 🧙', 4.5)
  p10.best_comment_id = ct.id
  db.creacts.push({ comment_id: ct.id, user_id: 'mei', type: 'thanks' }, { comment_id: ct.id, user_id: 'andrew', type: 'agree' })
  c(p3, 'priya', 'Thank you chef!! 😊', 7)
  ;[['warrick', 'Those canapés look amazing 👋', 0.09], ['sophie', 'Can we get the recipe card afterwards?', 0.085], ['priya', 'Hello from the Commercial Cookery class! 🧑‍🍳', 0.08], ['tom', 'Bar crew is watching too 🍸', 0.06], ['marnie', 'Save me one of those 😄', 0.04]].forEach(([u, b, h]) => c(appLive, u, b, h))
  ;['priya', 'jack', 'mei', 'warrick', 'sophie', 'marnie', 'lucia', 'tom', 'matthew', 'sam'].forEach(u => r(appLive, u, ['like', 'love', 'celebrate', 'like', 'thanks', 'love', 'like', 'celebrate', 'like', 'excited'][Math.floor(Math.random() * 10)]))
  ;['priya', 'jack', 'sam'].forEach(u => r(v1, u, 'like')); r(v1, 'mei', 'brain')
  ;['mei', 'andrew'].forEach(u => db.rsvps.push({ post_id: lsch.id, user_id: u, status: 'going' }))
  for (let i = 0; i < 24; i++) db.views.push({ post_id: lv.id, user_id: 'x' + i })
  for (let i = 0; i < 9; i++) db.views.push({ post_id: appLive.id, user_id: 'z' + i })
  const liveChat = [['jack', 'What goes in the blini batter?'], ['sam', 'Love the plating 🎉'], ['mei', 'Thank you chef 🙏'], ['lucia', 'Great work everyone ❤️'], ['priya', 'Can we make these in class next week? 😄']]
  let li = 0
  setInterval(() => { if (li >= liveChat.length || appLive.live_status !== 'live') return; const [u, b] = liveChat[li++]; const cm = c(appLive, u, b, 0); cm.created_at = new Date().toISOString(); db.views.push({ post_id: appLive.id, user_id: 'y' + li }); live.onComment && live.onComment(cm) }, 7000)

  const ch1 = { id: 'c1', is_group: false, name: null, created_at: ago(30), last_message_at: ago(1) }
  const ch2 = { id: 'c2', is_group: false, name: null, created_at: ago(60), last_message_at: ago(20) }
  db.chats.push(ch1, ch2)
  db.chat_members.push({ chat_id: 'c1', user_id: 'andrew', last_read_at: ago(3) }, { chat_id: 'c1', user_id: 'sophie', last_read_at: ago(1) },
    { chat_id: 'c2', user_id: 'andrew', last_read_at: ago(20) }, { chat_id: 'c2', user_id: 'marnie', last_read_at: ago(20) })
  const m = (cid, s, body, h) => db.messages.push({ id: id(), chat_id: cid, sender_id: s, body, created_at: ago(h) })
  m('c1', 'andrew', 'Morning Sophie, have you got 10 minutes for the Tiki CRICOS scope?', 4)
  m('c1', 'sophie', 'Yep, after 11 works. I have the draft ready.', 3.5)
  m('c1', 'sophie', 'Also the validation report is back, all clear 🎉', 1)
  m('c2', 'marnie', 'Offshore costings attached in Teams.', 21)
  m('c2', 'andrew', 'Cheers, looking now.', 20)

  const n = (u, actor, type, text, h, post_id, read) => db.notifications.push({ id: id(), user_id: u, actor_id: actor, type, text, post_id, created_at: ago(h), read_at: read ? ago(h) : null })
  n('priya', 'andrew', 'live', 'is live now', 0.1, appLive.id)
  n('andrew', 'sophie', 'comment', 'commented on your post', 0.6, p1.id)
  n('andrew', 'ana', 'signup', 'is waiting for approval to join CHT Connect', 1.2)
  n('andrew', 'warrick', 'reaction', 'reacted to your post', 2, p8.id); db.notifications[db.notifications.length - 1].emoji = 'praise'
  n('andrew', 'lucia', 'mention', 'mentioned you in a comment', 1.5, p6.id)
  n('andrew', 'matthew', 'reaction', 'reacted to your post', 9, p1.id, true)
  n('sophie', 'warrick', 'shoutout', 'gave you a shout-out', 5, p2.id)
  n('priya', 'lucia', 'shoutout', 'gave you a shout-out', 8, p3.id)
  db.reports.push({ id: id(), post_id: p10.id, comment_id: null, reporter_id: 'jack', reason: 'Spam or off topic', status: 'open', created_at: ago(1) })

  let me = 'andrew'
  try { const sv = sessionStorage.getItem('cht-demo-user'); if (sv) me = sv } catch { }
  const prof = (u) => db.profiles.find(x => x.id === u) || null
  const meP = () => prof(me)
  const isStaff = () => ['staff', 'admin'].includes(meP().role)
  const isAdmin = () => meP().role === 'admin'
  const memberOf = (g, u = me) => db.members.some(x => x.group_id === g && x.user_id === u && x.status === 'active')
  const canReadGroup = (gid) => { const g = db.groups.find(x => x.id === gid); return g && (isAdmin() || memberOf(gid) || (g.privacy === 'open' && (g.audience === 'everyone' || isStaff()))) }
  const canSeeGroup = (g) => isAdmin() || db.members.some(x => x.group_id === g.id && x.user_id === me) || (g.privacy !== 'secret' && (g.audience === 'everyone' || isStaff()))
  const canSee = (p) => (!p.hidden || p.author_id === me || isAdmin()) && (p.audience === 'everyone' || isStaff()) && (!p.group_id || canReadGroup(p.group_id))
  const full = (p) => ({
    ...p, author: prof(p.author_id), shoutee: p.shoutout_to ? prof(p.shoutout_to) : null,
    group: p.group_id ? db.groups.find(g => g.id === p.group_id) : null,
    reactions: db.reactions.filter(r => r.post_id === p.id), acks: db.acks.filter(a => a.post_id === p.id).map(a => a.user_id),
    votes: db.votes.filter(v => v.post_id === p.id), rsvps: db.rsvps.filter(v => v.post_id === p.id),
    saved: db.saved.some(s => s.post_id === p.id && s.user_id === me),
    comment_count: db.comments.filter(c => c.post_id === p.id && (!c.hidden || isAdmin())).length,
    views: Math.max(db.views.filter(v => v.post_id === p.id).length, p.reactions_seed || 0) + db.reactions.filter(r => r.post_id === p.id).length + 3,
  })
  const wait = (v) => new Promise(r => setTimeout(() => r(structuredClone(v)), 60))
  const fail = (msg) => { throw new Error(msg) }
  const notify = (u, type, text, extra = {}) => { if (u !== me) db.notifications.push({ id: id(), user_id: u, actor_id: me, type, text, created_at: new Date().toISOString(), read_at: null, ...extra }) }
  const live = {}

  const api = {
    mode: 'demo',
    demoUsers: () => db.profiles.filter(p => p.status === 'active').map(p => ({ id: p.id, name: p.full_name, role: p.role })),
    switchUser(u) { me = u; try { sessionStorage.setItem('cht-demo-user', u) } catch { } },
    async session() { return wait(meP()) },
    onAuth() {},
    async signIn() {}, async signUp() { return {} }, async magicLink() {}, async resetPassword() {}, async setPassword() {},
    async signOut() { location.reload() },
    async settings() { return wait(db.settings) },
    async setSetting(k, v) { db.settings[k] = v },
    async myGroupIds() { return wait(db.members.filter(m => m.user_id === me)) },
    async feed({ groupId, userId, type, saved, pinned, before, limit = 15, home } = {}) {
      let list = db.posts.filter(canSee)
      if (groupId) list = list.filter(p => p.group_id === groupId)
      if (userId) list = list.filter(p => p.author_id === userId || p.shoutout_to === userId)
      if (type) list = list.filter(p => p.type === type)
      if (saved) list = list.filter(p => db.saved.some(s => s.post_id === p.id && s.user_id === me))
      if (pinned) list = list.filter(p => p.pinned)
      if (home) list = list.filter(p => !p.group_id || home.includes(p.group_id))
      if (before) list = list.filter(p => p.created_at < before)
      list.sort((a, b) => b.created_at.localeCompare(a.created_at))
      return wait(list.slice(0, limit).map(full))
    },
    async post(pid) { const p = db.posts.find(x => x.id === pid); return wait(p && canSee(p) ? full(p) : null) },
    async createPost(o) {
      if (o.type === 'announcement' && !isStaff()) fail('Only staff can post announcements.')
      if (!o.group_id && !isStaff() && !db.settings.learner_home_posts) fail('Learners post in groups. Pick a group to post to.')
      if (o.group_id) {
        const g = db.groups.find(x => x.id === o.group_id)
        if (!isAdmin() && !memberOf(g.id)) fail('Join this group before posting in it.')
        if (g.posting === 'admins' && !isAdmin() && !db.members.some(m => m.group_id === g.id && m.user_id === me && m.role === 'admin')) fail('Only group admins can post in ' + g.name + '.')
        if (g.audience === 'staff') o.audience = 'staff'
      }
      const p = post({ ...o, author_id: me, created_at: new Date().toISOString() })
      if (p.type === 'shoutout' && p.shoutout_to) notify(p.shoutout_to, 'shoutout', 'gave you a shout-out', { post_id: p.id })
      return api.post(p.id)
    },
    async updatePost(pid, patch) { Object.assign(db.posts.find(p => p.id === pid), patch) },
    async deletePost(pid) { db.posts = db.posts.filter(p => p.id !== pid) },
    async react(pid, type) {
      db.reactions = db.reactions.filter(r => !(r.post_id === pid && r.user_id === me))
      if (type) { db.reactions.push({ post_id: pid, user_id: me, type }); notify(db.posts.find(p => p.id === pid).author_id, 'reaction', 'reacted to your post', { post_id: pid }) }
    },
    async comments(pid) { return wait(db.comments.filter(c => c.post_id === pid && (!c.hidden || isAdmin() || c.author_id === me)).sort((a, b) => a.created_at.localeCompare(b.created_at)).map(c => ({ ...c, author: prof(c.author_id), reactions: db.creacts.filter(r => r.comment_id === c.id) }))) },
    async reactComment(cid, type) { db.creacts = db.creacts.filter(r => !(r.comment_id === cid && r.user_id === me)); if (type) db.creacts.push({ comment_id: cid, user_id: me, type }) },
    async commentReactors(cid) { return wait(db.creacts.filter(r => r.comment_id === cid).map(r => ({ type: r.type, user: prof(r.user_id) }))) },
    async markBest(pid, cid) { db.posts.find(p => p.id === pid).best_comment_id = cid },
    async seenIds(ids) { const old = new Date(now - 26 * 36e5).toISOString(); return new Set(ids.filter(pid => { const p = db.posts.find(x => x.id === pid); return p && (p.created_at < old || p.author_id === me || db.views.some(v => v.post_id === pid && v.user_id === me)) })) },
    async unseen() { const old = new Date(now - 26 * 36e5).toISOString(); const m = {}; db.posts.filter(canSee).filter(p => p.created_at >= old && p.author_id !== me && !db.views.some(v => v.post_id === p.id && v.user_id === me)).forEach(p => { m[p.group_id || ''] = (m[p.group_id || ''] || 0) + 1 }); return Object.entries(m).map(([g, n]) => ({ group_id: g || null, n })) },
    async view(ids) { ids.forEach(post_id => { if (!db.views.some(v => v.post_id === post_id && v.user_id === me)) db.views.push({ post_id, user_id: me }) }) },
    async activity() { return wait({ posts: db.posts.filter(p => p.author_id === me).length, comments: db.comments.filter(c => c.author_id === me).length, reactions: db.reactions.filter(r => r.user_id === me).length, shoutouts: db.posts.filter(p => p.author_id === me && p.type === 'shoutout').length, acks: db.acks.filter(a => a.user_id === me).length }) },
    async addComment(pid, body, parent) {
      db.comments.push({ id: id(), post_id: pid, author_id: me, body, parent_id: parent || null, hidden: false, created_at: new Date().toISOString() })
      notify(db.posts.find(p => p.id === pid).author_id, 'comment', 'commented on your post', { post_id: pid })
    },
    async deleteComment(cid) { db.comments = db.comments.filter(c => c.id !== cid && c.parent_id !== cid) },
    async ack(pid) { if (!db.acks.some(a => a.post_id === pid && a.user_id === me)) db.acks.push({ post_id: pid, user_id: me, created_at: new Date().toISOString() }) },
    async ackList(pid) { return wait(db.acks.filter(a => a.post_id === pid).map(a => ({ created_at: a.created_at, user: prof(a.user_id) }))) },
    async vote(pid, i) { db.votes = db.votes.filter(v => !(v.post_id === pid && v.user_id === me)); db.votes.push({ post_id: pid, user_id: me, option_index: i }) },
    async rsvp(pid, s) { db.rsvps = db.rsvps.filter(v => !(v.post_id === pid && v.user_id === me)); db.rsvps.push({ post_id: pid, user_id: me, status: s }) },
    async save(pid, on) { db.saved = db.saved.filter(s => !(s.post_id === pid && s.user_id === me)); if (on) db.saved.push({ post_id: pid, user_id: me }) },
    async reactors(pid) { return wait(db.reactions.filter(r => r.post_id === pid).map(r => ({ type: r.type, user: prof(r.user_id) }))) },

    async groups() {
      return wait(db.groups.filter(canSeeGroup).map(g => {
        const m = db.members.find(x => x.group_id === g.id && x.user_id === me)
        return { ...g, member_count: db.members.filter(x => x.group_id === g.id && x.status === 'active').length, my_status: m?.status || null, my_role: m?.role || null }
      }).sort((a, b) => a.name.localeCompare(b.name)))
    },
    async group(gid) { return (await api.groups()).find(g => g.id === gid) || null },
    async createGroup(g) { const gid = 'g-' + id(); db.groups.push({ id: gid, created_at: new Date().toISOString(), created_by: me, ...g }); addM(gid, me, 'admin'); return gid },
    async updateGroup(gid, patch) { Object.assign(db.groups.find(g => g.id === gid), patch) },
    async deleteGroup(gid) { db.groups = db.groups.filter(g => g.id !== gid); db.posts = db.posts.filter(p => p.group_id !== gid) },
    async joinGroup(gid) { const g = db.groups.find(x => x.id === gid); const s = g.privacy === 'open' || isAdmin() ? 'active' : 'pending'; addM(gid, me, 'member', s); return s },
    async leaveGroup(gid) { db.members = db.members.filter(m => !(m.group_id === gid && m.user_id === me)) },
    async members(gid) { return wait(db.members.filter(m => m.group_id === gid).map(m => ({ ...m, user: prof(m.user_id) }))) },
    async setMember(gid, u, patch) { Object.assign(db.members.find(m => m.group_id === gid && m.user_id === u), patch) },
    async removeMember(gid, u) { db.members = db.members.filter(m => !(m.group_id === gid && m.user_id === u)) },
    async addMember(gid, u) { if (!db.members.some(m => m.group_id === gid && m.user_id === u)) addM(gid, u); notify(u, 'group_added', 'added you to a group', { group_id: gid }) },

    async people({ q, role } = {}) {
      let l = db.profiles.filter(p => p.status === 'active')
      if (role === 'staff') l = l.filter(p => p.role !== 'learner')
      if (role === 'learner') l = l.filter(p => p.role === 'learner')
      if (q) { const s = q.toLowerCase(); l = l.filter(p => [p.full_name, p.job_title, p.course].join(' ').toLowerCase().includes(s)) }
      return wait(l.sort((a, b) => a.full_name.localeCompare(b.full_name)))
    },
    async profile(u) { return wait(prof(u)) },
    async email(u) { const p = prof(u); return (u === me || isAdmin() || (p.role !== 'learner' && (isStaff() || db.settings.show_staff_emails))) ? p.id + '@cht.edu.au' : null },
    async demoStatus() { return { people: 0, groups: 0, posts: 0, chats: 0, demoMode: true } },
    async demoLoad() { return { people: 0 } },
    async demoClear() { return { removed_people: 0 } },
    async trends() { const r = (a) => Array.from({ length: 14 }, (_, i) => Math.max(0, Math.round(a + Math.sin(i / 2) * a / 3 + i * a / 20))); return { members: r(8).map((v, i) => 4 + i), posts: r(3), pending: r(1), reports: r(0.6) } },
    async updateProfile(patch, u = me) { Object.assign(prof(u), patch) },
    async upload(file) { return new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file) }) },

    async chats() {
      return wait(db.chat_members.filter(m => m.user_id === me).map(cm => {
        const c = db.chats.find(x => x.id === cm.chat_id)
        const msgs = db.messages.filter(x => x.chat_id === c.id).sort((a, b) => a.created_at.localeCompare(b.created_at))
        const last = msgs[msgs.length - 1]
        return { ...c, last_body: last?.body, last_sender: last?.sender_id, unread: msgs.filter(x => x.sender_id !== me && x.created_at > (cm.last_read_at || '')).length,
          members: db.chat_members.filter(x => x.chat_id === c.id).map(x => prof(x.user_id)) }
      }).sort((a, b) => (b.last_message_at || '').localeCompare(a.last_message_at || '')))
    },
    async messages(cid) { return wait(db.messages.filter(x => x.chat_id === cid).sort((a, b) => a.created_at.localeCompare(b.created_at))) },
    async send(cid, body) {
      const msg = { id: id(), chat_id: cid, sender_id: me, body, created_at: new Date().toISOString() }
      db.messages.push(msg); db.chats.find(c => c.id === cid).last_message_at = msg.created_at
      db.chat_members.find(m => m.chat_id === cid && m.user_id === me).last_read_at = msg.created_at
      live.onMessage && live.onMessage(msg)
    },
    async startChat(other) {
      if (meP().role === 'learner' && prof(other).role === 'learner' && !db.settings.learner_dm) fail('Learner to learner messages are turned off. Use your class group instead.')
      const ex = db.chats.find(c => !c.is_group && db.chat_members.some(m => m.chat_id === c.id && m.user_id === me) && db.chat_members.some(m => m.chat_id === c.id && m.user_id === other))
      if (ex) return ex.id
      const cid = 'c' + id(); db.chats.push({ id: cid, is_group: false, created_at: new Date().toISOString(), last_message_at: null })
      db.chat_members.push({ chat_id: cid, user_id: me, last_read_at: null }, { chat_id: cid, user_id: other, last_read_at: null })
      return cid
    },
    async readChat(cid) { const m = db.chat_members.find(x => x.chat_id === cid && x.user_id === me); if (m) m.last_read_at = new Date().toISOString() },
    async notifications() { return wait(db.notifications.filter(x => x.user_id === me).sort((a, b) => b.created_at.localeCompare(a.created_at)).map(x => ({ ...x, actor: prof(x.actor_id) }))) },
    async readNotifications(ids) { db.notifications.filter(x => x.user_id === me && !x.read_at && (!ids || ids.includes(x.id))).forEach(x => x.read_at = new Date().toISOString()) },
    live(h) { Object.assign(live, h) },

    signal(postId, role, onEvent, onPresence) {
      const bc = new BroadcastChannel('cht-live-' + postId); const me2 = me + ':' + Math.random().toString(36).slice(2, 7)
      const peers = new Map()
      bc.onmessage = (m) => { const d = m.data; if (d.t === '__presence') { if (d.gone) peers.delete(d.key); else peers.set(d.key, d.p); onPresence && onPresence([...peers.values()]); if (!d.gone && !d.reply) bc.postMessage({ t: '__presence', key: me2, p: { role, user: me }, reply: true }); return } onEvent(d.t, d) }
      peers.set(me2, { role, user: me })
      bc.postMessage({ t: '__presence', key: me2, p: { role, user: me } })
      return { ready: Promise.resolve(), send: (t, payload = {}) => bc.postMessage({ ...payload, t }), close: () => { bc.postMessage({ t: '__presence', key: me2, gone: true }); bc.close() } }
    },
    async report(pid, cid, reason) { db.reports.push({ id: id(), post_id: pid, comment_id: cid, reporter_id: me, reason, status: 'open', created_at: new Date().toISOString() }) },
    async reports() {
      return wait(db.reports.map(r => ({ ...r, reporter: prof(r.reporter_id), post: r.post_id ? db.posts.find(p => p.id === r.post_id) : null, comment: r.comment_id ? db.comments.find(c => c.id === r.comment_id) : null })).sort((a, b) => b.created_at.localeCompare(a.created_at)))
    },
    async resolveReport(r, action) {
      if (action === 'hide') { if (r.comment_id) db.comments.find(c => c.id === r.comment_id).hidden = true; else db.posts.find(p => p.id === r.post_id).hidden = true }
      Object.assign(db.reports.find(x => x.id === r.id), { status: action === 'hide' ? 'actioned' : 'dismissed' })
    },
    async allUsers() { return wait([...db.profiles].sort((a, b) => (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1))) },
    async stats() {
      const wk = new Date(now - 7 * 864e5).toISOString()
      return wait({ members: db.profiles.filter(p => p.status === 'active').length, staff: db.profiles.filter(p => p.status === 'active' && p.role !== 'learner').length,
        learners: db.profiles.filter(p => p.status === 'active' && p.role === 'learner').length, pending: db.profiles.filter(p => p.status === 'pending').length,
        posts_7d: db.posts.filter(p => p.created_at > wk).length, comments_7d: db.comments.filter(c => c.created_at > wk).length,
        shoutouts_30d: db.posts.filter(p => p.type === 'shoutout').length, active_7d: 9, open_reports: db.reports.filter(r => r.status === 'open').length, groups: db.groups.length })
    },
    async search(q) {
      const s = q.toLowerCase()
      return { people: await api.people({ q }), groups: (await api.groups()).filter(g => g.name.toLowerCase().includes(s)),
        posts: db.posts.filter(canSee).filter(p => p.body.toLowerCase().includes(s)).map(full) }
    },
    async events() { return wait(db.posts.filter(canSee).filter(p => p.type === 'event' && p.event_start > new Date(now - 864e5).toISOString()).sort((a, b) => a.event_start.localeCompare(b.event_start)).map(full)) },
    async recognition() { return wait(db.posts.filter(canSee).filter(p => p.type === 'shoutout').sort((a, b) => b.created_at.localeCompare(a.created_at)).map(full)) },
  }
  return api
}

export function createApi() {
  const forceDemo = new URLSearchParams(location.search).has('demo')
  if (!forceDemo && CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase) return supabaseApi()
  return demoApi()
}
