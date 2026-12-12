// CHT Connect v1.0 : app
import { icon } from './icons.js'
import { createApi } from './data.js'
import { fluent, emojify, onlyEmoji, REACTIONS, rx, openEmojiPicker, insertAtCursor, loadEmoji } from './emoji.js'

const CFG = window.CHT_CONNECT_CONFIG || {}
const LOGO = CFG.LOGO_URL || 'https://cht.edu.au/wp-content/uploads/2022/04/cht_logo_web_land.svg'
const LOGO_WHITE = CFG.LOGO_WHITE_URL || 'https://cht.edu.au/wp-content/uploads/2022/04/cht_logo_wht.svg'
const api = createApi()
const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]

const BADGES = [
  { k: 'above', e: '🚀', l: 'Above and beyond' }, { k: 'team', e: '🤝', l: 'Team player' }, { k: 'learner', e: '⭐', l: 'Learner star' },
  { k: 'service', e: '🍽️', l: 'Great service' }, { k: 'milestone', e: '🏆', l: 'Milestone' }, { k: 'welcome', e: '👋', l: 'Welcome aboard' },
  { k: 'trainer', e: '🎓', l: 'Top trainer' }, { k: 'idea', e: '💡', l: 'Bright idea' },
]
const GROUP_COLOURS = ['#072b31', '#0f5560', '#235a7a', '#3b4a6b', '#4b5d2e', '#7a3e48', '#8a5a2b', '#5b4a7a']
const AV_COLOURS = ['#0f5560', '#235a7a', '#3b4a6b', '#4b5d2e', '#7a3e48', '#8a5a2b', '#5b4a7a', '#145660', '#2d6a4f']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const S = { me: null, settings: {}, groups: [], notifUnread: 0, chatUnread: 0, posts: new Map(), openComments: new Set(), route: {}, feedCursor: null, chatId: null }

// ------------------------------------------------------------------ helpers
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const linkify = (s, opts) => emojify(esc(s)
  .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
  .replace(/@\[([^\]]+)\]\(([\w-]+)\)/g, '<a class="mention" href="#/u/$2">@$1</a>')
  .replace(/(^|[\s(])#([A-Za-z][\w-]{1,40})/g, '$1<a class="tag" href="#/search?q=%23$2">#$2</a>'), opts)
const plain = (s) => String(s || '').replace(/@\[([^\]]+)\]\([\w-]+\)/g, '@$1')
const initials = (n) => (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()
const colourFor = (id) => { let h = 0; for (const c of String(id || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AV_COLOURS[h % AV_COLOURS.length] }
const avatar = (p, size = 40) => p?.avatar_url
  ? `<span class="av s${size}"><img src="${esc(p.avatar_url)}" alt=""></span>`
  : `<span class="av s${size}" style="background:${colourFor(p?.id)}">${esc(initials(p?.full_name))}</span>`
const pad = (n) => String(n).padStart(2, '0')
const fmtDate = (d) => { d = new Date(d); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` }
const fmtTime = (d) => { d = new Date(d); let h = d.getHours(); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${pad(d.getMinutes())}${ap}` }
const ago = (d) => {
  const s = (Date.now() - new Date(d)) / 1000
  if (s < 60) return 'Just now'
  if (s < 3600) return Math.floor(s / 60) + 'm'
  if (s < 86400) return Math.floor(s / 3600) + 'h'
  if (s < 604800) return Math.floor(s / 86400) + 'd'
  return fmtDate(d)
}
const isStaff = () => ['staff', 'admin'].includes(S.me?.role)
const isAdmin = () => S.me?.role === 'admin'
const roleTag = (p) => p?.role === 'admin' ? '<span class="role-tag admin">Admin</span>' : p?.role === 'staff' ? '<span class="role-tag staff">CHT staff</span>' : ''
const subline = (p) => p?.role === 'learner' ? (p.course || 'Learner') : (p?.job_title || 'CHT staff')
const firstName = (p) => (p?.full_name || '').split(' ')[0]
const setting = (k) => { const v = S.settings[k]; return v === true || v === 'true' }
const myGroups = () => S.groups.filter(g => g.my_status === 'active')

function toast(msg, bad) {
  let box = $('.toasts'); if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box) }
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' err' : ''); t.innerHTML = (bad ? icon('info') : icon('check')) + esc(msg)
  box.appendChild(t); setTimeout(() => t.remove(), bad ? 5000 : 2600)
}
async function safe(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r } catch (e) { console.error(e); toast(e.message || 'Something went wrong', true); return undefined }
}
function closeFloating() { $$('.menu,.panel').forEach(m => m.remove()) }
function modal(html, cls = '') {
  closeFloating()
  const o = document.createElement('div'); o.className = 'overlay'
  o.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div>`
  o.addEventListener('mousedown', e => { if (e.target === o) o.remove() })
  document.body.appendChild(o)
  setTimeout(() => { const f = o.querySelector('[autofocus],textarea,input'); f && f.focus() }, 30)
  return o
}
const closeModal = () => $$('.overlay').forEach(o => o.remove())
function menuAt(el, html) {
  closeFloating()
  const m = document.createElement('div'); m.className = 'menu'; m.innerHTML = html; document.body.appendChild(m)
  const r = el.getBoundingClientRect(); const w = m.offsetWidth
  m.style.top = Math.min(r.bottom + 6, innerHeight - m.offsetHeight - 10) + 'px'
  m.style.left = Math.max(10, Math.min(r.right - w, innerWidth - w - 10)) + 'px'
  return m
}

// ------------------------------------------------------------------ routing
function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '')
  const [path, qs] = h.split('?')
  const parts = path.split('/').filter(Boolean)
  return { page: parts[0] || 'home', id: parts[1], tab: parts[2], q: new URLSearchParams(qs || '') }
}
const go = (h) => { if (location.hash === h) route(); else location.hash = h }

async function route() {
  closeFloating(); closeModal()
  S.route = parseRoute()
  if (S.route.page === 'reset') return renderReset()
  if (!S.me) return renderAuth()
  if (S.me.status !== 'active') return renderPending()
  renderShell()
  const p = S.route.page
  const pages = { home: pageHome, groups: pageGroups, g: pageGroup, people: pagePeople, u: pageProfile, events: pageEvents,
    recognition: pageRecognition, chats: pageChats, notifications: pageNotifications, saved: pageSaved, admin: pageAdmin, search: pageSearch, post: pagePost, guides: pageGuides, videos: pageVideos }
  const fn = pages[p] || pageHome
  const main = $('#main'); main.innerHTML = '<div class="feed"><div class="card card-pad muted">Loading…</div></div>'
  window.scrollTo(0, 0)
  try { await fn(main) } catch (e) { console.error(e); main.innerHTML = `<div class="feed"><div class="card empty">${icon('info')}<h3>That did not load</h3><p>${esc(e.message)}</p></div></div>` }
}

// ------------------------------------------------------------------ auth screens
function renderAuth(mode = 'in', msg = '') {
  document.body.innerHTML = `
  <div class="auth">
    <div class="side">
      <img src="${LOGO_WHITE}" alt="Complete Hospitality Training">
      <div class="big">CHT Connect</div>
      <div class="bar"></div>
      <div class="q">News, shout-outs and conversation for everyone who learns and works at CHT.</div>
      <div class="pts"><div><b>Stay in the loop</b>Announcements that reach everyone</div><div><b>Celebrate wins</b>Shout-outs for staff and learners</div><div><b>Find your crew</b>Groups for every course</div></div>
    </div>
    <div class="form"><div class="box" id="authBox"></div></div>
  </div>`
  const box = $('#authBox')
  const seg = `<div class="seg"><button data-m="in" class="${mode === 'in' ? 'on' : ''}">Sign in</button><button data-m="up" class="${mode === 'up' ? 'on' : ''}">Create account</button></div>`
  const note = msg ? `<div class="msg ${msg.startsWith('!') ? 'err' : 'ok'}">${esc(msg.replace(/^!/, ''))}</div>` : ''
  if (mode === 'in') box.innerHTML = `<h2>Welcome back</h2><p class="lead">Sign in to CHT Connect.</p>${seg}${note}
    <form id="f"><div class="field"><label>Email</label><input class="input" name="email" type="email" required autocomplete="email" autofocus></div>
    <div class="field"><label>Password</label><input class="input" name="password" type="password" required autocomplete="current-password"></div>
    <button class="btn btn-primary btn-block" type="submit">Sign in</button></form>
    <div class="alt"><button data-m="magic">Email me a sign-in link</button> · <button data-m="forgot">Forgot password</button></div>`
  if (mode === 'up') box.innerHTML = `<h2>Join CHT Connect</h2><p class="lead">Staff: use your @cht.edu.au email. Learners: use the email you enrolled with.</p>${seg}${note}
    <form id="f"><div class="field"><label>Full name</label><input class="input" name="full_name" required autocomplete="name" autofocus></div>
    <div class="field"><label>Email</label><input class="input" name="email" type="email" required autocomplete="email"></div>
    <div class="field"><label>Course (learners)</label><input class="input" name="course" placeholder="e.g. SIT30821 Certificate III in Commercial Cookery"></div>
    <div class="field"><label>Password</label><input class="input" name="password" type="password" minlength="8" required autocomplete="new-password"></div>
    <button class="btn btn-primary btn-block" type="submit">Create account</button></form>
    <div class="alt small">Learner accounts are checked by the CHT team before they go live.</div>`
  if (mode === 'magic' || mode === 'forgot') box.innerHTML = `<h2>${mode === 'magic' ? 'Sign-in link' : 'Reset password'}</h2>
    <p class="lead">${mode === 'magic' ? 'We will email you a link that signs you straight in.' : 'We will email you a link to set a new password.'}</p>${note}
    <form id="f"><div class="field"><label>Email</label><input class="input" name="email" type="email" required autofocus></div>
    <button class="btn btn-primary btn-block" type="submit">Send link</button></form><div class="alt"><button data-m="in">Back to sign in</button></div>`
  box.querySelectorAll('[data-m]').forEach(b => b.onclick = () => renderAuth(b.dataset.m))
  $('#f').onsubmit = async (e) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true
    try {
      if (mode === 'in') { await api.signIn(f.email, f.password); await boot() }
      if (mode === 'up') {
        const r = await api.signUp(f.full_name, f.email, f.password, f.course)
        if (r?.session) await boot(); else renderAuth('in', 'Check your inbox to confirm your email, then sign in.')
      }
      if (mode === 'magic') { await api.magicLink(f.email); renderAuth('magic', 'Link sent. Check your inbox.') }
      if (mode === 'forgot') { await api.resetPassword(f.email); renderAuth('forgot', 'Reset link sent. Check your inbox.') }
    } catch (er) { renderAuth(mode, '!' + er.message) }
  }
}
function renderReset() {
  document.body.innerHTML = `<div class="pending-wrap"><div class="card"><h2 style="font-weight:300;margin-top:0">Set a new password</h2>
    <form id="f"><div class="field"><input class="input" type="password" name="p" minlength="8" required placeholder="New password" autofocus></div>
    <button class="btn btn-primary btn-block">Save password</button></form></div></div>`
  $('#f').onsubmit = async (e) => { e.preventDefault(); await safe(() => api.setPassword(new FormData(e.target).get('p')), 'Password updated'); location.hash = '#/'; boot() }
}
function renderPending() {
  const s = S.me.status
  document.body.innerHTML = `<div class="pending-wrap"><div class="card">
    <img src="${LOGO}" alt="Complete Hospitality Training" style="height:40px;margin:0 auto 20px">
    <h2 style="font-weight:300;margin:0 0 8px">${s === 'suspended' ? 'Your account is paused' : 'Almost there, ' + esc(firstName(S.me))}</h2>
    <p class="muted">${s === 'suspended' ? 'Please contact the CHT team at info@cht.edu.au.' : 'The CHT team is checking your account. You will get access as soon as it is approved, usually within one business day.'}</p>
    <button class="btn btn-ghost" id="so">${icon('logout')} Sign out</button></div></div>`
  $('#so').onclick = () => api.signOut().then(() => { S.me = null; renderAuth() })
}

// ------------------------------------------------------------------ shell
function renderShell() {
  const r = S.route
  const nav = [
    ['home', '#/', 'home', 'Home'], ['groups', '#/groups', 'groups', 'Groups'], ['people', '#/people', 'people', 'People'],
    ['events', '#/events', 'calendar', 'Events'], ['chats', '#/chats', 'chat', 'Chats'],
  ]
  const act = (k) => (r.page === k || (k === 'groups' && r.page === 'g') || (k === 'people' && r.page === 'u')) ? 'active' : ''
  const wide = ['chats', 'admin', 'g', 'u', 'groups', 'people'].includes(r.page)
  if (!$('#app')) {
    document.body.innerHTML = `<header class="topbar" id="top"></header><div id="app"></div><nav class="bottom-nav" id="bnav"></nav>`
  }
  $('#top').innerHTML = `
    <a class="brand" href="#/"><img src="${LOGO}" alt="CHT"><span class="word">Connect</span></a>
    <nav class="topnav">${nav.map(([k, h, i, l]) => `<a href="${h}" class="${act(k)}" title="${l}" aria-label="${l}">${icon(i)}${k === 'chats' && S.chatUnread ? `<span class="dot">${S.chatUnread}</span>` : ''}</a>`).join('')}</nav>
    <div class="topright">
      <form class="search" id="searchForm" role="search">${icon('search')}<input id="q" placeholder="Search CHT Connect" value="${esc(r.page === 'search' ? r.q.get('q') || '' : '')}"></form>
      <button class="icon-btn" data-a="notifPanel" aria-label="Notifications">${icon('bell')}${S.notifUnread ? `<span class="dot">${S.notifUnread > 99 ? '99+' : S.notifUnread}</span>` : ''}</button>
      <button class="me-btn" data-a="meMenu" aria-label="Your account">${avatar(S.me, 36)}</button>
    </div>`
  $('#searchForm').onsubmit = (e) => { e.preventDefault(); const q = $('#q').value.trim(); if (q) go('#/search?q=' + encodeURIComponent(q)) }
  $('#bnav').innerHTML = [['home', '#/', 'home', 'Home'], ['groups', '#/groups', 'groups', 'Groups'], ['chats', '#/chats', 'chat', 'Chats'], ['notifications', '#/notifications', 'bell', 'Alerts'], ['people', '#/people', 'people', 'People']]
    .map(([k, h, i, l]) => `<a href="${h}" class="${act(k)}">${icon(i)}${l}${k === 'chats' && S.chatUnread ? `<span class="dot">${S.chatUnread}</span>` : ''}${k === 'notifications' && S.notifUnread ? `<span class="dot">${S.notifUnread}</span>` : ''}</a>`).join('')
  $('#app').innerHTML = `<div class="shell ${wide ? 'wide' : ''}">
    <aside class="left" id="left">${leftNav()}</aside>
    <main class="main ${wide ? 'full' : ''}" id="main"></main>
    ${wide ? '' : '<aside class="right" id="right"></aside>'}</div>
    ${api.mode === 'demo' ? demoBar() : ''}`
  if (!wide) renderRight()
  const ds = $('#demoUser'); if (ds) ds.onchange = async () => { api.switchUser(ds.value); await boot() }
}
function demoBar() {
  return `<div class="demo-bar">Demo mode · view as <select id="demoUser">${api.demoUsers().map(u => `<option value="${u.id}" ${u.id === S.me.id ? 'selected' : ''}>${esc(u.name)} (${u.role})</option>`).join('')}</select></div>`
}
function leftNav() {
  const r = S.route
  const item = (k, h, i, l, extra = '') => `<a href="${h}" class="${r.page === k ? 'active' : ''}"><span class="ico">${icon(i)}</span>${l}${extra}</a>`
  const gs = myGroups()
  return `<nav class="nav">
    <a href="#/u/${S.me.id}" class="${r.page === 'u' && r.id === S.me.id ? 'active' : ''}">${avatar(S.me, 36)}<span>${esc(S.me.full_name)}</span></a>
    ${item('home', '#/', 'home', 'Home')}
    ${item('notifications', '#/notifications', 'bell', 'Notifications', S.notifUnread ? `<span class="dot count">${S.notifUnread}</span>` : '')}
    ${item('chats', '#/chats', 'chat', 'Chats', S.chatUnread ? `<span class="dot count">${S.chatUnread}</span>` : '')}
    ${item('groups', '#/groups', 'groups', 'Groups')}
    ${item('people', '#/people', 'people', 'People')}
    ${item('events', '#/events', 'calendar', 'Events')}
    ${item('videos', '#/videos', 'video', 'Videos and live')}
    ${item('recognition', '#/recognition', 'award', 'Recognition')}
    ${item('saved', '#/saved', 'bookmark', 'Saved')}
    ${item('guides', '#/guides', 'book', 'Guides')}
    ${isAdmin() ? item('admin', '#/admin', 'shield', 'Admin centre') : ''}
    <div class="nav-title">Your groups ${isStaff() || setting('learner_create_groups') ? '<a href="#" data-a="newGroup">+ Create</a>' : ''}</div>
    ${gs.map(g => `<a href="#/g/${g.id}" class="${r.page === 'g' && r.id === g.id ? 'active' : ''}"><span class="gtile" style="background:${esc(g.colour || '#072b31')}">${esc(initials(g.name))}</span><span>${esc(g.name)}</span></a>`).join('') || '<div class="foot">You have not joined any groups yet.</div>'}
  </nav>
  <div class="foot">Complete Hospitality Training · RTO 3722<br><a href="#" data-a="guidelines">Community guidelines</a> · <a href="mailto:info@cht.edu.au">Help</a></div>`
}
async function renderRight() {
  const el = $('#right'); if (!el) return
  el.innerHTML = `<div class="card" id="rEvents"></div><div class="card" id="rRecog"></div><div class="card" id="rBdays"></div>
    <div class="card card-pad guide-card"><h3 style="margin:0 0 6px;font-size:15px">Community guidelines</h3><p>${esc(String(S.settings.community_guidelines || '').slice(0, 150))}…</p>
    <button class="btn btn-sm" style="margin-top:12px;background:rgba(240,255,254,.12);color:#f0fffe" data-a="guidelines">Read in full</button></div>`
  const [events, rec, people] = await Promise.all([api.events().catch(() => []), api.recognition(30).catch(() => []), api.people().catch(() => [])])
  if (!$('#rEvents')) return
  $('#rEvents').innerHTML = `<div class="card-h"><h3>Upcoming events</h3><a href="#/events">See all</a></div><div class="card-b w-list">${
    events.slice(0, 3).map(e => { const d = new Date(e.event_start); return `<a class="w-item" href="#/post/${e.id}"><span class="mini-date"><span class="m">${MONTHS[d.getMonth()]}</span><span class="d">${d.getDate()}</span></span><span class="t"><b>${esc(e.body.split('\n')[0])}</b><span>${DAYS[d.getDay()]} ${fmtTime(d)} · ${e.rsvps.filter(r => r.status === 'going').length} going</span></span></a>` }).join('')
    || '<div class="muted small" style="padding:6px 8px">Nothing coming up.</div>'}</div>`
  const tally = {}; rec.forEach(p => { if (p.shoutee) { tally[p.shoutee.id] = tally[p.shoutee.id] || { p: p.shoutee, n: 0 }; tally[p.shoutee.id].n++ } })
  const top = Object.values(tally).sort((a, b) => b.n - a.n).slice(0, 5)
  $('#rRecog').innerHTML = `<div class="card-h"><h3>Most recognised this month</h3><a href="#/recognition">Wall</a></div><div class="card-b">${
    top.map((t, i) => `<a class="leader" href="#/u/${t.p.id}"><span class="rank">${i + 1}</span>${avatar(t.p, 32)}<span class="n">${esc(t.p.full_name)}</span><span class="c">${t.n}</span></a>`).join('')
    || '<div class="muted small" style="padding:6px 8px">No shout-outs yet. Be the first.</div>'}
    <button class="btn btn-ghost btn-sm btn-block" style="margin-top:8px" data-a="compose" data-type="shoutout">${icon('star')} Give a shout-out</button></div>`
  const today = new Date(); const soon = people.filter(p => p.birthday).map(p => { const b = new Date(p.birthday); const n = new Date(today.getFullYear(), b.getMonth(), b.getDate()); if (n < new Date(today.toDateString())) n.setFullYear(n.getFullYear() + 1); return { p, n } }).filter(x => x.n - today < 8 * 864e5).sort((a, b) => a.n - b.n)
  const ann = people.filter(p => p.started_on && p.role !== 'learner').map(p => { const b = new Date(p.started_on); const n = new Date(today.getFullYear(), b.getMonth(), b.getDate()); return { p, n, y: today.getFullYear() - b.getFullYear() } }).filter(x => x.y > 0 && x.n >= new Date(today.toDateString()) && x.n - today < 8 * 864e5)
  $('#rBdays').innerHTML = `<div class="card-h"><h3>Celebrations</h3></div><div class="card-b w-list">${
    [...soon.map(x => `<a class="w-item" href="#/u/${x.p.id}">${avatar(x.p, 32)}<span class="t"><b>${esc(x.p.full_name)}</b><span>Birthday ${x.n.toDateString() === today.toDateString() ? 'today' : DAYS[x.n.getDay()]}</span></span></a>`),
      ...ann.map(x => `<a class="w-item" href="#/u/${x.p.id}">${avatar(x.p, 32)}<span class="t"><b>${esc(x.p.full_name)}</b><span>${x.y} year${x.y > 1 ? 's' : ''} at CHT · ${fmtDate(x.n)}</span></span></a>`)].join('')
    || `<div class="muted small" style="padding:6px 8px">No birthdays or work anniversaries this week.</div>`}</div>`
}

// ------------------------------------------------------------------ posts
function rxSummary(list, id, kind = 'post', post = '') {
  if (!list || !list.length) return '<span></span>'
  const counts = {}; list.forEach(r => { const k = rx(r.type).k; counts[k] = (counts[k] || 0) + 1 })
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3)
  const mine = list.some(r => r.user_id === S.me.id)
  const label = kind === 'comment' ? list.length : mine ? (list.length === 1 ? 'You' : `You and ${list.length - 1} other${list.length === 2 ? '' : 's'}`) : list.length
  return `<button class="rx-stack rk-${kind}" data-a="reactors" data-id="${id}" data-kind="${kind}" data-post="${post}">${top.map(([k]) => `<span class="e">${fluent(rx(k).e, 'emj')}</span>`).join('')}<span class="n">${label}</span></button>`
}
const rxBar = (id, kind, post = '') => `<div class="rx-pick" role="toolbar" aria-label="Reactions">${REACTIONS.slice(0, 6).map(r => `<button data-a="react" data-kind="${kind}" data-id="${id}" data-post="${post}" data-t="${r.k}" aria-label="${r.l}"><span class="tip">${r.l}</span>${fluent(r.e, 'emj')}</button>`).join('')}<button class="more" data-a="rxMore" data-kind="${kind}" data-id="${id}" data-post="${post}" aria-label="More reactions" title="More reactions">${icon('plus')}</button></div>`
function postHTML(p) {
  S.posts.set(p.id, p)
  const a = p.author || {}
  const myRx = p.reactions.find(r => r.user_id === S.me.id)
  const rxDef = myRx ? rx(myRx.type) : null
  const groupBit = p.group && S.route.page !== 'g' ? `<span class="arrow">▸</span><a href="#/g/${p.group.id}">${esc(p.group.name)}</a>` : ''
  const aud = p.audience === 'staff' ? `${icon('lock')} Staff only` : (p.group ? (p.group.privacy === 'open' ? icon('globe') : icon('lock')) : `${icon('globe')} Everyone`)
  let special = ''
  if (p.type === 'shoutout' && p.shoutee) {
    const b = BADGES.find(x => x.k === p.badge) || BADGES[0]
    special = `<div class="shout"><div class="medal"><span class="disc">${fluent(b.e, 'emj')}</span><span class="rib"></span></div><div class="lab"><span class="bar"></span>Shout-out</div>
      <a class="to" href="#/u/${p.shoutee.id}">${avatar(p.shoutee, 48)}<span><span class="n">For <b>${esc(p.shoutee.full_name)}</b></span><br><span class="r">${esc(subline(p.shoutee))}</span></span></a>
      <div class="q">“${linkify(p.body)}”</div>
      <span class="badge">${fluent(b.e, 'emj')}${esc(b.l)}</span></div>`
  }
  if (p.type === 'event' && p.event_start) {
    const d = new Date(p.event_start); const [title, ...rest] = p.body.split('\n'); const my = p.rsvps.find(r => r.user_id === S.me.id)?.status
    const going = p.rsvps.filter(r => r.status === 'going').length, maybe = p.rsvps.filter(r => r.status === 'maybe').length
    special = `<div class="event"><div class="date"><span class="m">${MONTHS[d.getMonth()]}</span><span class="d">${d.getDate()}</span><span class="w">${DAYS[d.getDay()]}</span></div>
      <div class="info"><h4>${linkify(title)}</h4>${rest.join('\n').trim() ? `<div class="muted" style="white-space:pre-wrap;font-size:14px">${linkify(rest.join('\n').trim())}</div>` : ''}
      <div class="l">${icon('clock')}${fmtDate(d)}, ${fmtTime(d)}${p.event_end ? ' to ' + fmtTime(p.event_end) : ''}</div>
      ${p.event_location ? `<div class="l">${icon('mappin')}${esc(p.event_location)}</div>` : ''}
      <div class="l">${icon('users')}${going} going${maybe ? ` · ${maybe} maybe` : ''}</div>
      <div class="rsvp">${[['going', 'Going'], ['maybe', 'Maybe'], ['no', 'Can\'t go']].map(([k, l]) => `<button class="btn btn-sm btn-outline ${my === k ? 'on' : ''}" data-a="rsvp" data-id="${p.id}" data-s="${k}">${my === k ? icon('check') : ''}${l}</button>`).join('')}</div></div></div>`
  }
  if (p.type === 'poll') {
    const total = p.votes.length; const my = p.votes.find(v => v.user_id === S.me.id)?.option_index
    special = `<div class="poll">${p.poll_options.map((o, i) => { const n = p.votes.filter(v => v.option_index === i).length; const pc = total ? Math.round(n / total * 100) : 0
      return `<button class="opt ${my === i ? 'mine' : ''}" data-a="vote" data-id="${p.id}" data-i="${i}"><span class="fill" style="width:${my != null ? pc : 0}%"></span><span>${my === i ? '✓ ' : ''}${linkify(o)}</span>${my != null ? `<span>${pc}%</span>` : ''}</button>` }).join('')}
      <div class="total">${total} vote${total === 1 ? '' : 's'}${my == null ? ' · vote to see results' : ''}</div></div>`
  }
  if (p.type === 'video') { const [vt, ...vr] = p.body.split('\n'); special = videoHTML(parseVideo(p.link_url), { title: vt }) }
  if (p.type === 'live') { special = liveHTML(p); if ((p.live_status || 'live') === 'live') S.openComments.add(p.id) }
  const autoVid = !['video', 'live', 'event', 'shoutout'].includes(p.type) && !p.media.length ? parseVideo(firstUrl(p.body)) : null
  if (autoVid) special += videoHTML(autoVid)
  const big = p.type === 'update' && !p.media.length && !autoVid && (onlyEmoji(p.body) || plain(p.body).length < 90)
  const body = ['shoutout', 'event', 'live'].includes(p.type) ? '' : p.type === 'video' ? (p.body.split('\n').slice(1).join('\n').trim() ? `<div class="post-body">${linkify(p.body.split('\n').slice(1).join('\n').trim())}</div>` : '') : p.body
    ? `<div class="post-body ${big ? 'big' : ''}">${p.type === 'question' ? `<span class="q-tag ${p.best_comment_id ? 'answered' : ''}">${p.best_comment_id ? icon('check') + 'Answered' : icon('question') + 'Question'}</span>` : ''}${linkify(p.body, { jumbo: onlyEmoji(p.body) })}</div>` : ''
  const media = p.media.length ? `<div class="media n${Math.min(p.media.length, 4)}">${p.media.slice(0, 4).map((u, i) => `<div class="m" data-a="lightbox" data-src="${esc(u)}"><img src="${esc(u)}" alt="" loading="lazy">${i === 3 && p.media.length > 4 ? `<span class="more">+${p.media.length - 4}</span>` : ''}</div>`).join('')}</div>` : ''
  const acked = p.acks.includes(S.me.id)
  const ack = p.require_ack ? `<div class="ack-box ${acked ? 'done' : ''}"><span class="t">${acked ? '✓ You have read this' : 'Please confirm you have read this announcement.'}<br><span class="muted small">Seen by ${p.acks.length}</span></span>
    ${acked ? '' : `<button class="btn btn-primary btn-sm" data-a="ack" data-id="${p.id}">${icon('check')} I have read this</button>`}
    ${isStaff() ? `<button class="btn btn-ghost btn-sm" data-a="ackList" data-id="${p.id}">${icon('eye')} Who</button>` : ''}</div>` : ''
  const right = [p.comment_count ? `<button data-a="toggleComments" data-id="${p.id}">${p.comment_count} comment${p.comment_count === 1 ? '' : 's'}</button>` : '', p.views ? `<span title="People who have seen this post">Seen by ${p.views}</span>` : ''].filter(Boolean).join('<span class="sep">·</span>')
  return `<article class="card post type-${p.type} ${p.type === 'live' ? 'live-' + (p.live_status || 'live') : ''}" id="post-${p.id}" data-pid="${p.id}">
    ${p.hidden ? '<div class="ann-band" style="background:var(--danger)">Hidden by an admin. Only you and admins can see this.</div>' : ''}
    ${p.type === 'announcement' ? `<div class="ann-band"><span class="bar"></span>${icon('megaphone')} Announcement</div>` : ''}
    ${p.pinned && p.type !== 'announcement' ? `<div class="pin-flag">${icon('pin')} Pinned</div>` : ''}
    <div class="post-h"><a href="#/u/${a.id}">${avatar(a, 40)}</a>
      <div class="who"><div class="name"><a href="#/u/${a.id}">${esc(a.full_name)}</a> ${roleTag(a)}${groupBit}</div>
      <div class="meta"><a href="#/post/${p.id}">${ago(p.created_at)}</a>${p.edited_at ? ' · Edited' : ''} · ${aud}</div></div>
      <button class="icon-btn" data-a="postMenu" data-id="${p.id}" aria-label="Post options">${icon('more')}</button></div>
    ${body}${special}${media}${ack}
    <div class="counts">${rxSummary(p.reactions, p.id, 'post')}<span class="r">${right}</span></div>
    <div class="actions">
      <div class="rx-wrap"><button class="rx-btn ${myRx ? 'on' : ''}" data-a="like" data-id="${p.id}" ${myRx ? `style="color:${rxColour(rxDef.k)}"` : ''}>${myRx ? fluent(rxDef.e, 'emj btn-emj') : icon('like')}<span>${myRx ? rxDef.l : 'Like'}</span></button>${rxBar(p.id, 'post')}</div>
      <button data-a="toggleComments" data-id="${p.id}">${icon('comment')}<span>${p.type === 'question' ? 'Answer' : 'Comment'}</span></button>
      <button class="${p.saved ? 'on' : ''}" data-a="save" data-id="${p.id}">${icon('bookmark', p.saved ? 'fill="currentColor"' : '')}<span>${p.saved ? 'Saved' : 'Save'}</span></button>
    </div>
    <div class="comments ${S.openComments.has(p.id) ? '' : 'hidden'}" id="cm-${p.id}"></div>
  </article>`
}
const rxColour = (k) => ({ love: '#d63346', heartbroken: '#d63346', laugh: '#c98a00', celebrate: '#c46a1a', sad: '#c98a00', thanks: '#b4741f', angry: '#c2410c' }[k] || 'var(--teal)')
async function refreshPost(id) {
  const p = await api.post(id); const el = $('#post-' + id); if (!el) return
  if (!p) { el.remove(); return }
  el.outerHTML = postHTML(p)
  observePosts()
  if (S.openComments.has(id)) loadComments(id)
}
async function loadComments(id) {
  const box = $('#cm-' + id); if (!box) return
  box.classList.remove('hidden')
  const post = S.posts.get(id) || {}
  const list = await api.comments(id)
  const canBest = post.type === 'question' && (post.author_id === S.me.id || isStaff())
  let top = list.filter(c => !c.parent_id)
  if (post.best_comment_id) top = [...top.filter(c => c.id === post.best_comment_id), ...top.filter(c => c.id !== post.best_comment_id)]
  const one = (c) => {
    const reps = list.filter(x => x.parent_id === c.id)
    const best = c.id === post.best_comment_id
    const mine = (c.reactions || []).find(r => r.user_id === S.me.id)
    const big = onlyEmoji(c.body)
    return `<div class="cmt ${best ? 'best' : ''}" id="c-${c.id}">${avatar(c.author, 32)}<div style="flex:1;min-width:0">
      ${best ? `<div class="best-flag">${icon('check')} Best answer</div>` : ''}
      <div class="bub-wrap"><div class="bub ${big ? 'jumbo' : ''}" ${c.hidden ? 'style="opacity:.55"' : ''}><a class="n" href="#/u/${c.author?.id}">${esc(c.author?.full_name)}</a> ${roleTag(c.author)}<div class="t">${linkify(c.body, { jumbo: big })}</div></div>
        ${(c.reactions || []).length ? rxSummary(c.reactions, c.id, 'comment', id) : ''}</div>
      <div class="cm-meta"><span class="rx-wrap mini"><button class="${mine ? 'on' : ''}" data-a="reactC" data-id="${c.id}" data-post="${id}" ${mine ? `style="color:${rxColour(rx(mine.type).k)}"` : ''}>${mine ? rx(mine.type).l : 'Like'}</button>${rxBar(c.id, 'comment', id)}</span>
      ${!c.parent_id ? `<button data-a="reply" data-id="${id}" data-c="${c.id}" data-n="${esc(firstName(c.author))}">Reply</button>` : ''}
      ${canBest && !c.parent_id ? `<button data-a="best" data-id="${id}" data-c="${best ? '' : c.id}">${best ? 'Unmark best answer' : 'Mark as best answer'}</button>` : ''}
      ${c.author_id === S.me.id || isAdmin() ? `<button data-a="delComment" data-id="${id}" data-c="${c.id}">Delete</button>` : `<button data-a="reportComment" data-id="${id}" data-c="${c.id}">Report</button>`}
      <span>${ago(c.created_at)}</span></div>
      ${reps.length ? `<div class="replies">${reps.map(one).join('')}</div>` : ''}<div id="rp-${c.id}"></div></div></div>`
  }
  const isLive = post.type === 'live' && (post.live_status || 'live') === 'live'
  box.classList.toggle('live-chat', isLive)
  box.innerHTML = (isLive ? `<div class="lc-h"><span class="live-dot"></span>Live chat <span class="muted small">${list.length} messages</span></div><div class="lc-list">` : '') + top.map(one).join('') + (isLive ? '</div>' : '') + commentInput(id, '', post.type === 'question' ? 'Write an answer…' : isLive ? 'Say something…' : 'Write a comment…')
  if (isLive) { const l = box.querySelector('.lc-list'); l.scrollTop = l.scrollHeight }
}
const commentInput = (id, parent = '', ph = 'Write a comment…') => `<form class="c-input" data-post="${id}" data-parent="${parent}">${avatar(S.me, 32)}<div class="box"><input class="mentionable" placeholder="${esc(ph)}" maxlength="2000" required><button type="button" class="send" data-a="emojiIn" aria-label="Insert emoji">${icon('smile')}</button><button class="send" aria-label="Send">${icon('send')}</button></div></form>`

async function renderFeed(container, opts, { empty } = {}) {
  const list = await api.feed(opts)
  if (!list.length && !opts.before) { container.innerHTML = empty || `<div class="card empty">${icon('comment')}<h3>Nothing here yet</h3><p>Posts will show up here.</p></div>`; return }
  const html = list.map(postHTML).join('')
  if (opts.before) container.insertAdjacentHTML('beforeend', html); else container.innerHTML = html
  list.forEach(p => { if (S.openComments.has(p.id)) loadComments(p.id) })
  observePosts()
  $('#more')?.remove()
  if (list.length === (opts.limit || 15)) {
    container.insertAdjacentHTML('afterend', `<button class="btn btn-ghost btn-block" id="more">Load more</button>`)
    $('#more').onclick = () => renderFeed(container, { ...opts, before: list[list.length - 1].created_at })
  }
}
// Seen by: record posts that stay on screen for a second
const viewQueue = new Set(), viewed = new Set()
let viewObs = null, viewTimer = null
function observePosts() {
  if (!('IntersectionObserver' in window)) return
  if (!viewObs) viewObs = new IntersectionObserver((entries) => entries.forEach(en => {
    const id = en.target.dataset.pid; if (!id || viewed.has(id)) return
    if (en.isIntersecting) en.target._t = setTimeout(() => { viewed.add(id); viewQueue.add(id); clearTimeout(viewTimer); viewTimer = setTimeout(flushViews, 1500) }, 1000)
    else clearTimeout(en.target._t)
  }), { threshold: 0.5 })
  $$('article.post[data-pid]').forEach(el => { if (!el._obs) { el._obs = 1; viewObs.observe(el) } })
}
function flushViews() { const ids = [...viewQueue]; viewQueue.clear(); api.view(ids).catch(() => {}) }

function composerHTML(groupId) {
  const g = groupId ? S.groups.find(x => x.id === groupId) : null
  const canPost = !g ? (isStaff() || setting('learner_home_posts')) : (isAdmin() || (g.my_status === 'active' && (g.posting === 'members' || g.my_role === 'admin')))
  if (!canPost) return ''
  const b = (type, i, l) => `<button data-a="compose" data-type="${type}" data-group="${groupId || ''}"><span class="c-${type}">${icon(i)}</span><span class="lbl">${l}</span></button>`
  return `<div class="card composer"><div class="top">${avatar(S.me, 40)}<div class="fake" data-a="compose" data-group="${groupId || ''}">${g ? 'Write something to the group…' : `What's on your mind, ${esc(firstName(S.me))}?`}</div></div>
    <div class="acts">${b('photo', 'image', 'Photo')}${b('video', 'video', 'Video')}${isStaff() ? b('live', 'live', 'Live') : ''}${b('shoutout', 'award', 'Shout-out')}${b('event', 'calendar', 'Event')}${b('poll', 'poll', 'Poll')}${isStaff() ? b('announcement', 'megaphone', 'Announce') : b('question', 'question', 'Question')}</div></div>`
}

// ------------------------------------------------------------------ pages
async function pageHome(main) {
  main.innerHTML = `<div class="feed"><div id="onb"></div>${composerHTML()}<div id="pinned"></div><div id="feed" style="display:flex;flex-direction:column;gap:16px"></div></div>`
  getStartedCard().then(h => { const o = $('#onb'); if (o) o.innerHTML = h })
  const pinned = (await api.feed({ pinned: true, limit: 5, home: myGroups().map(g => g.id) })).filter(p => !p.require_ack || !p.acks.includes(S.me.id) || Date.now() - new Date(p.created_at) < 14 * 864e5)
  const pinIds = new Set(pinned.map(p => p.id))
  $('#pinned').innerHTML = pinned.map(postHTML).join('')
  pinned.forEach(p => { if (S.openComments.has(p.id)) loadComments(p.id) })
  if (pinned.length) $('#pinned').style.cssText = 'display:flex;flex-direction:column;gap:16px'
  const feed = $('#feed')
  await renderFeed(feed, { home: myGroups().map(g => g.id) }, { empty: `<div class="card empty">${icon('home')}<h3>Welcome to CHT Connect</h3><p>Join a few groups and posts will start showing up here.</p><a class="btn btn-primary" href="#/groups" style="margin-top:12px">Browse groups</a></div>` })
  pinIds.forEach(id => $$(`#feed #post-${id}`).forEach(e => e.remove()))
}
async function pagePost(main) {
  const p = await api.post(S.route.id)
  if (!p) { main.innerHTML = `<div class="feed"><div class="card empty">${icon('info')}<h3>Post not available</h3><p>It may have been deleted, or it is in a group you are not in.</p></div></div>`; return }
  S.openComments.add(p.id)
  if (p.type === 'live' && (p.live_status || 'live') === 'live') { $('#right')?.remove(); $('.shell')?.classList.add('wide'); main.classList.add('full') }
  main.innerHTML = p.type === 'live' && (p.live_status || 'live') === 'live' ? `<div class="theatre">${postHTML(p)}</div>` : `<div class="feed">${postHTML(p)}</div>`; loadComments(p.id); tickCountdowns()
}
async function pageVideos(main) {
  const [live, vids] = await Promise.all([api.feed({ type: 'live', limit: 20 }), api.feed({ type: 'video', limit: 30 })])
  const now = live.filter(p => (p.live_status || 'live') === 'live'), soon = live.filter(p => p.live_status === 'scheduled'), past = live.filter(p => p.live_status === 'ended')
  main.innerHTML = `<div class="feed"><div class="page-h"><div><h1>Videos and live</h1><p>Live sessions, replays and training videos from across CHT.</p></div>${isStaff() ? `<button class="btn btn-live" data-a="compose" data-type="live">${icon('live')} Go live</button>` : ''}<button class="btn btn-primary" data-a="compose" data-type="video">${icon('plus')} Share a video</button></div>
    ${now.length ? `<h3 class="sec-h"><span class="live-dot"></span>Live now</h3>${now.map(postHTML).join('')}` : ''}
    ${soon.length ? `<h3 class="sec-h">Coming up</h3>${soon.map(postHTML).join('')}` : ''}
    <h3 class="sec-h">Videos</h3><div class="vgrid">${[...vids, ...past].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(p => { const v = parseVideo(p.link_url); return `<a class="card vcard" href="#/post/${p.id}"><div class="vthumb">${v?.thumb ? `<img src="${esc(v.thumb)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span class="play">${icon('play')}</span>${p.type === 'live' ? '<span class="live-pill replay sm">Replay</span>' : ''}</div><div class="vbody"><b>${esc(p.body.split('\n')[0])}</b><span>${esc(p.author?.full_name)}${p.group ? ' · ' + esc(p.group.name) : ''} · ${ago(p.created_at)}</span></div></a>` }).join('') || '<div class="muted">No videos yet.</div>'}</div></div>`
  tickCountdowns()
}
async function pageSaved(main) {
  main.innerHTML = `<div class="feed"><div class="page-h"><div><h1>Saved</h1><p>Posts you have saved for later.</p></div></div><div id="feed" style="display:flex;flex-direction:column;gap:16px"></div></div>`
  await renderFeed($('#feed'), { saved: true }, { empty: `<div class="card empty">${icon('bookmark')}<h3>Nothing saved</h3><p>Tap Save on any post to keep it here.</p></div>` })
}
async function pageEvents(main) {
  const ev = await api.events()
  main.innerHTML = `<div class="feed"><div class="page-h"><div><h1>Events</h1><p>Classes, graduations, training and team catch-ups.</p></div><button class="btn btn-primary" data-a="compose" data-type="event">${icon('plus')} Create event</button></div>
    <div id="feed" style="display:flex;flex-direction:column;gap:16px">${ev.map(postHTML).join('') || `<div class="card empty">${icon('calendar')}<h3>No upcoming events</h3><p>Create one to get people together.</p></div>`}</div></div>`
}
async function pageRecognition(main) {
  const list = await api.recognition(365)
  const tally = {}; list.forEach(p => { if (p.shoutee) { tally[p.shoutee.id] = tally[p.shoutee.id] || { p: p.shoutee, n: 0 }; tally[p.shoutee.id].n++ } })
  const top = Object.values(tally).sort((a, b) => b.n - a.n).slice(0, 8)
  const badgeCount = {}; list.forEach(p => badgeCount[p.badge] = (badgeCount[p.badge] || 0) + 1)
  main.innerHTML = `<div class="feed">
    <div class="card" style="background:var(--teal);border:0;color:#f0fffe;padding:28px;position:relative;overflow:hidden">
      <div style="font-size:12px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;opacity:.7;display:flex;align-items:center;gap:8px"><span style="width:22px;height:3px;background:var(--mint);border-radius:2px"></span>Recognition wall</div>
      <div style="font-size:30px;font-weight:300;margin:10px 0 6px">Celebrate the people who make CHT</div>
      <div style="font-family:var(--serif);font-style:italic;font-size:17px;opacity:.85">Staff and learners, big wins and small ones.</div>
      <button class="btn" style="margin-top:18px;background:#f0fffe;color:var(--teal)" data-a="compose" data-type="shoutout">${icon('star')} Give a shout-out</button></div>
    <div class="card"><div class="card-h"><h3>Most recognised</h3></div><div class="card-b" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:4px">
      ${top.map((t, i) => `<a class="leader" href="#/u/${t.p.id}"><span class="rank">${i + 1}</span>${avatar(t.p, 32)}<span class="n">${esc(t.p.full_name)}</span><span class="c">${t.n}</span></a>`).join('') || '<span class="muted">No shout-outs yet.</span>'}</div>
      <div class="card-b chips">${BADGES.map(b => `<span class="chip">${fluent(b.e, 'emj')} ${b.l} · ${badgeCount[b.k] || 0}</span>`).join('')}</div></div>
    <div id="feed" style="display:flex;flex-direction:column;gap:16px">${list.map(postHTML).join('')}</div></div>`
}
async function pageGroups(main) {
  S.groups = await api.groups()
  const tab = S.route.q.get('tab') || 'all'
  const filt = { all: () => true, mine: g => g.my_status === 'active', class: g => g.kind === 'class', team: g => g.kind === 'team' || g.audience === 'staff' }
  const card = (g) => `<a class="card g-card" href="#/g/${g.id}"><div class="cv" style="background:${esc(g.colour || '#072b31')}"><div class="pattern"></div></div>
    <div class="bd"><h4>${esc(g.name)}</h4><p>${esc(g.description || '')}</p>
    <div class="ft"><span>${g.privacy === 'open' ? icon('globe', 'style="width:13px;height:13px;vertical-align:-2px"') + ' Open' : icon('lock', 'style="width:13px;height:13px;vertical-align:-2px"') + (g.privacy === 'closed' ? ' Closed' : ' Secret')} · ${g.member_count} member${g.member_count === 1 ? '' : 's'}</span>
    ${g.my_status === 'active' ? '<span class="pill ok">Joined</span>' : g.my_status === 'pending' ? '<span class="pill warn">Requested</span>' : `<button class="btn btn-sm btn-ghost" data-a="join" data-id="${g.id}">Join</button>`}</div></div></a>`
  const list = S.groups.filter(filt[tab] || filt.all)
  main.innerHTML = `<div class="page-h"><div><h1>Groups</h1><p>Find your class, your team and the things you are into.</p></div>${isStaff() || setting('learner_create_groups') ? `<button class="btn btn-primary" data-a="newGroup">${icon('plus')} Create group</button>` : ''}</div>
    <div class="chips" style="margin:16px 0">${[['all', 'All groups'], ['mine', 'Your groups'], ['class', 'Classes'], ['team', 'Teams']].map(([k, l]) => `<a class="chip ${tab === k ? 'active' : ''}" href="#/groups?tab=${k}">${l}</a>`).join('')}</div>
    <div class="grid">${list.map(card).join('') || '<div class="muted">No groups here.</div>'}</div>`
}
async function pageGroup(main) {
  const g = await api.group(S.route.id)
  if (!g) { main.innerHTML = `<div class="card empty">${icon('lock')}<h3>Group not available</h3><p>It may be private, or it no longer exists.</p></div>`; return }
  const tab = S.route.tab || 'discussion'
  const amAdmin = isAdmin() || g.my_role === 'admin'
  const canRead = g.my_status === 'active' || isAdmin() || g.privacy === 'open'
  const joinBtn = g.my_status === 'active' ? `<button class="btn btn-ghost" data-a="groupMenu" data-id="${g.id}">${icon('check')} Joined</button>`
    : g.my_status === 'pending' ? `<button class="btn btn-ghost" disabled>Request sent</button>`
    : `<button class="btn btn-primary" data-a="join" data-id="${g.id}">${icon('plus')} ${g.privacy === 'open' ? 'Join group' : 'Ask to join'}</button>`
  main.innerHTML = `<div class="card hero"><div class="cover" style="background:${esc(g.colour || '#072b31')}">${g.cover_url ? `<img src="${esc(g.cover_url)}" alt="">` : '<div class="pattern"></div>'}</div>
    <div class="bar group"><span class="gtile lg" style="background:${esc(g.colour || '#072b31')}">${esc(initials(g.name))}</span>
      <div class="who"><h1>${esc(g.name)}</h1><div class="sub">${g.privacy === 'open' ? icon('globe') + 'Open group' : icon('lock') + (g.privacy === 'closed' ? 'Closed group' : 'Secret group')} · ${g.member_count} members${g.audience === 'staff' ? ' · Staff only' : ''}${g.posting === 'admins' ? ' · Admins post' : ''}</div></div>
      <div class="btns">${joinBtn}${amAdmin ? `<button class="btn btn-outline" data-a="editGroup" data-id="${g.id}">${icon('settings')} Manage</button>` : ''}</div></div>
    <nav class="tabs">${[['discussion', 'Discussion'], ['members', 'Members'], ['about', 'About']].map(([k, l]) => `<a href="#/g/${g.id}/${k}" class="${tab === k ? 'active' : ''}">${l}</a>`).join('')}</nav></div>
    <div id="gbody"></div>`
  const body = $('#gbody')
  if (tab === 'about') {
    body.innerHTML = `<div class="card card-pad" style="max-width:640px"><h3 style="margin-top:0">About this group</h3><p style="white-space:pre-wrap">${linkify(g.description || 'No description yet.')}</p>
      <div class="about-list"><div>${g.privacy === 'open' ? icon('globe') : icon('lock')}<span><b>${g.privacy[0].toUpperCase() + g.privacy.slice(1)}</b><br><span class="muted">${g.privacy === 'open' ? 'Anyone at CHT can see posts and join.' : g.privacy === 'closed' ? 'Anyone can find it, only members see posts.' : 'Only members can find it.'}</span></span></div>
      <div>${icon('calendar')}<span>Created ${fmtDate(g.created_at)}</span></div></div></div>`
    return
  }
  if (tab === 'members') {
    const ms = await api.members(g.id)
    const pend = ms.filter(m => m.status === 'pending'), act = ms.filter(m => m.status === 'active').sort((a, b) => (a.role === 'admin' ? -1 : 1) - (b.role === 'admin' ? -1 : 1))
    body.innerHTML = `${amAdmin && pend.length ? `<div class="card" style="margin-bottom:16px"><div class="card-h"><h3>Requests to join (${pend.length})</h3></div><div class="card-b w-list">${pend.map(m => `<div class="w-item">${avatar(m.user, 40)}<span class="t"><b>${esc(m.user.full_name)}</b><span>${esc(subline(m.user))}</span></span><button class="btn btn-primary btn-sm" data-a="approveMember" data-g="${g.id}" data-u="${m.user.id}">Approve</button><button class="btn btn-ghost btn-sm" data-a="removeMember" data-g="${g.id}" data-u="${m.user.id}">Decline</button></div>`).join('')}</div></div>` : ''}
      <div class="card"><div class="card-h"><h3>Members · ${act.length}</h3>${amAdmin ? `<button class="btn btn-sm btn-ghost" data-a="addMember" data-g="${g.id}">${icon('plus')} Add people</button>` : ''}</div><div class="card-b w-list">${act.map(m => `<div class="w-item"><a href="#/u/${m.user.id}">${avatar(m.user, 40)}</a><a class="t" href="#/u/${m.user.id}"><b>${esc(m.user.full_name)} ${m.role === 'admin' ? '<span class="role-tag staff">Group admin</span>' : ''}</b><span>${esc(subline(m.user))}</span></a>
        ${amAdmin && m.user.id !== S.me.id ? `<button class="icon-btn" data-a="memberMenu" data-g="${g.id}" data-u="${m.user.id}" data-r="${m.role}">${icon('more')}</button>` : ''}</div>`).join('')}</div></div>`
    return
  }
  body.innerHTML = `<div class="two-col"><div class="card card-pad"><h3 style="margin:0 0 8px;font-size:15px">About</h3><p class="muted" style="margin:0;white-space:pre-wrap">${esc(g.description || '')}</p></div>
    <div class="feed" style="margin:0;max-width:none">${composerHTML(g.id)}<div id="feed" style="display:flex;flex-direction:column;gap:16px"></div></div></div>`
  if (!canRead) { $('#feed').innerHTML = `<div class="card empty">${icon('lock')}<h3>This group is private</h3><p>Join to see what members are posting.</p></div>`; return }
  await renderFeed($('#feed'), { groupId: g.id }, { empty: `<div class="card empty">${icon('comment')}<h3>No posts yet</h3><p>Start the conversation.</p></div>` })
}
async function pagePeople(main) {
  const role = S.route.q.get('role') || ''
  const q = S.route.q.get('q') || ''
  main.innerHTML = `<div class="page-h"><div><h1>People</h1><p>Staff and learners across CHT.</p></div></div>
    <div style="display:flex;gap:12px;margin:16px 0;flex-wrap:wrap;align-items:center"><div class="chips">${[['', 'Everyone'], ['staff', 'Staff'], ['learner', 'Learners']].map(([k, l]) => `<a class="chip ${role === k ? 'active' : ''}" href="#/people?role=${k}">${l}</a>`).join('')}</div>
    <form id="pq" class="search" style="max-width:300px">${icon('search')}<input value="${esc(q)}" placeholder="Search by name, role or course"></form></div><div class="grid" id="pgrid"><div class="muted">Loading…</div></div>`
  $('#pq').onsubmit = (e) => { e.preventDefault(); go(`#/people?role=${role}&q=${encodeURIComponent(e.target.querySelector('input').value)}`) }
  const ppl = await api.people({ q, role })
  $('#pgrid').innerHTML = ppl.map(p => `<div class="card p-card"><a href="#/u/${p.id}">${avatar(p, 64)}</a><a class="n" href="#/u/${p.id}">${esc(p.full_name)}</a>${roleTag(p)}<div class="r">${esc(subline(p))}</div>
    <div class="btns">${p.id !== S.me.id ? `<button class="btn btn-sm btn-ghost" data-a="message" data-u="${p.id}">${icon('chat')} Message</button><button class="btn btn-sm btn-ghost" data-a="compose" data-type="shoutout" data-to="${p.id}" aria-label="Shout-out">${icon('star')}</button>` : '<span class="pill grey">You</span>'}</div></div>`).join('') || '<div class="muted">No one found.</div>'
}
async function pageProfile(main) {
  const p = await api.profile(S.route.id)
  if (!p) { main.innerHTML = `<div class="card empty">${icon('people')}<h3>Profile not found</h3></div>`; return }
  const me = p.id === S.me.id
  const tab = S.route.tab || 'posts'
  main.innerHTML = `<div class="card hero"><div class="cover">${p.cover_url ? `<img src="${esc(p.cover_url)}" alt="">` : '<div class="pattern"></div>'}${me ? `<button class="btn btn-sm edit" style="background:rgba(255,255,255,.9)" data-a="editProfile">${icon('image')} Edit cover</button>` : ''}</div>
    <div class="bar">${avatar(p, 140)}<div class="who"><h1>${esc(p.full_name)} ${roleTag(p)}</h1><div class="sub">${esc(subline(p))}${p.campus ? ` · ${icon('campus')}${esc(p.campus)}` : ''}</div></div>
      <div class="btns">${me ? `<button class="btn btn-primary" data-a="editProfile">${icon('edit')} Edit profile</button>` : `<button class="btn btn-primary" data-a="message" data-u="${p.id}">${icon('chat')} Message</button><button class="btn btn-ghost" data-a="compose" data-type="shoutout" data-to="${p.id}">${icon('star')} Shout-out</button>`}</div></div>
    <nav class="tabs">${[['posts', 'Posts'], ['recognition', 'Recognition'], ['about', 'About']].map(([k, l]) => `<a href="#/u/${p.id}/${k}" class="${tab === k ? 'active' : ''}">${l}</a>`).join('')}</nav></div>
    <div class="two-col"><div class="card card-pad"><h3 style="margin:0 0 12px;font-size:15px">Intro</h3>${p.bio ? `<p style="margin:0 0 14px;text-align:center">${esc(p.bio)}</p>` : ''}
      <div class="about-list">${p.role === 'learner' ? `${p.course ? `<div>${icon('book')}<span>Studying <b>${esc(p.course)}</b></span></div>` : ''}${p.intake ? `<div>${icon('calendar')}<span>Intake ${esc(p.intake)}</span></div>` : ''}`
        : `${p.job_title ? `<div>${icon('briefcase')}<span>${esc(p.job_title)}${p.department ? ` · ${esc(p.department)}` : ''}</span></div>` : ''}${p.started_on ? `<div>${icon('calendar')}<span>At CHT since ${fmtDate(p.started_on)}</span></div>` : ''}`}
        ${p.campus ? `<div>${icon('campus')}<span>${esc(p.campus)} campus</span></div>` : ''}${p.role !== 'learner' && p.email ? `<div>${icon('mail')}<a href="mailto:${esc(p.email)}">${esc(p.email)}</a></div>` : ''}
        ${p.role !== 'learner' && p.phone ? `<div>${icon('chat')}<span>${esc(p.phone)}</span></div>` : ''}</div></div>
      <div class="feed" style="margin:0;max-width:none"><div id="feed" style="display:flex;flex-direction:column;gap:16px"></div></div></div>`
  if (tab === 'about') { $('#feed').innerHTML = `<div class="card card-pad"><div class="about-list"><div>${icon('people')}<span>${esc(p.full_name)}, ${esc(p.role === 'learner' ? 'learner' : 'CHT staff')}</span></div><div>${icon('clock')}<span>Joined CHT Connect ${fmtDate(p.created_at)}</span></div></div></div>`; return }
  if (tab === 'recognition') { await renderFeed($('#feed'), { userId: p.id, type: 'shoutout' }, { empty: `<div class="card empty">${icon('award')}<h3>No shout-outs yet</h3>${me ? '' : `<button class="btn btn-primary" style="margin-top:10px" data-a="compose" data-type="shoutout" data-to="${p.id}">Be the first</button>`}</div>` }); return }
  await renderFeed($('#feed'), { userId: p.id }, { empty: `<div class="card empty">${icon('comment')}<h3>No posts yet</h3></div>` })
}
async function pageNotifications(main) {
  const list = await api.notifications()
  main.innerHTML = `<div class="feed"><div class="card"><div class="panel-like" style="padding:8px"><div class="card-h" style="padding:10px"><h3 style="font-size:20px;font-weight:300">Notifications</h3><button class="btn btn-sm btn-ghost" data-a="readAll">Mark all read</button></div>${notifList(list)}</div></div></div>`
}
const NOTIF_ICON = { live: ['live', '#d92d20'], shoutout: ['award', '#a8741a'], announcement: ['megaphone', '#072b31'], mention: ['chat', '#235a7a'], best_answer: ['check', '#2d6a4f'], comment_reaction: ['like', '#0f5560'], comment: ['comment', '#235a7a'], reply: ['comment', '#235a7a'], reaction: ['like', '#0f5560'], shoutout: ['star', '#b7791f'], announcement: ['megaphone', '#072b31'], join_request: ['groups', '#3b4a6b'], join_approved: ['groups', '#2d6a4f'], group_added: ['groups', '#2d6a4f'], signup: ['people', '#7a3e48'], approved: ['check', '#2d6a4f'] }
function notifList(list) {
  if (!list.length) return `<div class="empty">${icon('bell')}<h3>You are all caught up</h3></div>`
  return list.map(n => {
    const [ic, col] = NOTIF_ICON[n.type] || ['bell', '#072b31']
    const href = n.post_id ? `#/post/${n.post_id}` : n.type === 'signup' ? '#/admin/people' : n.group_id ? `#/g/${n.group_id}${n.type === 'join_request' ? '/members' : ''}` : '#/'
    const badge = n.emoji ? `<span class="badge-ico emo">${fluent(rx(n.emoji).e, 'emj')}</span>` : `<span class="badge-ico" style="background:${col}">${icon(ic)}</span>`
    return `<a class="n-item ${n.read_at ? '' : 'unread'}" href="${href}" data-a="openNotif" data-id="${n.id}"><span class="av-wrap">${avatar(n.actor, 48)}${badge}</span>
      <span class="t"><b>${esc(n.actor?.full_name || 'CHT Connect')}</b> ${esc(n.text || '')}<span class="tm">${ago(n.created_at)}</span></span></a>`
  }).join('')
}
async function pageSearch(main) {
  const q = S.route.q.get('q') || ''
  const r = await api.search(q)
  main.innerHTML = `<div class="feed"><div class="page-h"><div><h1>Results for “${esc(q)}”</h1></div></div>
    ${r.people.length ? `<div class="card"><div class="card-h"><h3>People</h3></div><div class="card-b w-list">${r.people.slice(0, 8).map(p => `<a class="w-item" href="#/u/${p.id}">${avatar(p, 40)}<span class="t"><b>${esc(p.full_name)}</b><span>${esc(subline(p))}</span></span></a>`).join('')}</div></div>` : ''}
    ${r.groups.length ? `<div class="card"><div class="card-h"><h3>Groups</h3></div><div class="card-b w-list">${r.groups.map(g => `<a class="w-item" href="#/g/${g.id}"><span class="gtile" style="background:${esc(g.colour)}">${esc(initials(g.name))}</span><span class="t"><b>${esc(g.name)}</b><span>${esc(g.description || '')}</span></span></a>`).join('')}</div></div>` : ''}
    ${r.posts.length ? r.posts.map(postHTML).join('') : ''}
    ${!r.people.length && !r.groups.length && !r.posts.length ? `<div class="card empty">${icon('search')}<h3>No results</h3><p>Try a different word.</p></div>` : ''}</div>`
}

// chats
async function pageChats(main) {
  S.chatId = S.route.id || null
  const chats = await api.chats()
  const other = (c) => c.is_group ? { full_name: c.name || 'Group chat', id: c.id } : (c.members || []).find(m => m.id !== S.me.id) || { full_name: 'Just you' }
  main.innerHTML = `<div class="card chat-wrap ${S.chatId ? 'has-chat' : ''}"><div class="chat-list"><div class="hd"><h2>Chats</h2><button class="icon-btn" data-a="newChat" aria-label="New message">${icon('edit')}</button></div>
    <div class="items">${chats.map(c => { const o = other(c); return `<a class="chat-item ${c.id === S.chatId ? 'active' : ''} ${c.unread ? 'unread' : ''}" href="#/chats/${c.id}">${avatar(o, 48)}<span class="t"><b>${esc(o.full_name)}</b><span>${c.last_sender === S.me.id ? 'You: ' : ''}${linkify(plain(c.last_body || 'Say hello 👋'))}</span></span>${c.unread ? `<span class="dot">${c.unread}</span>` : `<span class="small faint">${c.last_message_at ? ago(c.last_message_at) : ''}</span>`}</a>` }).join('') || '<div class="empty small">No conversations yet.<br><button class="btn btn-primary btn-sm" style="margin-top:10px" data-a="newChat">Start one</button></div>'}</div></div>
    <div class="chat-pane" id="pane">${S.chatId ? '' : `<div class="empty" style="margin:auto">${icon('chat')}<h3>Your messages</h3><p>Pick a conversation or start a new one.</p></div>`}</div></div>`
  if (!S.chatId) return
  const c = chats.find(x => x.id === S.chatId); if (!c) { $('#pane').innerHTML = '<div class="empty">Conversation not found.</div>'; return }
  const o = other(c)
  $('#pane').innerHTML = `<div class="hd"><a href="#/chats" class="icon-btn back-btn" aria-label="Back">${icon('chevronL')}</a><a href="#/u/${o.id}">${avatar(o, 40)}</a><div style="flex:1"><a href="#/u/${o.id}" style="font-weight:700">${esc(o.full_name)}</a><div class="small muted">${esc(subline(o))}</div></div></div>
    <div class="msgs" id="msgs"></div><form class="ft" id="msgForm"><button type="button" class="icon-btn" data-a="emojiIn" aria-label="Insert emoji">${icon('smile')}</button><textarea rows="1" placeholder="Write a message…" maxlength="4000" required></textarea><button class="btn btn-primary" aria-label="Send">${icon('send')}</button></form>`
  const ta = $('#msgForm textarea')
  ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px' }
  ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#msgForm').requestSubmit() } }
  $('#msgForm').onsubmit = async (e) => { e.preventDefault(); const v = ta.value.trim(); if (!v) return; ta.value = ''; ta.style.height = 'auto'; await safe(() => api.send(S.chatId, v)); if (api.mode === 'demo') renderMessages() }
  await renderMessages()
  await api.readChat(S.chatId); refreshCounts()
  ta.focus()
}
async function renderMessages() {
  const box = $('#msgs'); if (!box) return
  const list = await api.messages(S.chatId)
  let lastDay = ''
  box.innerHTML = list.map(m => { const d = fmtDate(m.created_at); const sep = d !== lastDay ? `<div class="day-sep">${d === fmtDate(new Date()) ? 'Today' : d}</div>` : ''; lastDay = d
    const j = onlyEmoji(m.body); return `${sep}<div class="msg ${m.sender_id === S.me.id ? 'me' : ''} ${j ? 'jumbo' : ''}"><div class="b">${linkify(m.body, { jumbo: j })}</div><div class="tm">${fmtTime(m.created_at)}</div></div>` }).join('') || '<div class="empty small">No messages yet. Say hello 👋</div>'
  box.scrollTop = box.scrollHeight
}

// admin
async function pageAdmin(main) {
  if (!isAdmin()) { main.innerHTML = `<div class="card empty">${icon('shield')}<h3>Admins only</h3></div>`; return }
  const tab = S.route.id || 'overview'
  main.innerHTML = `<div class="page-h"><div><h1>Admin centre</h1><p>Approvals, people, moderation and settings.</p></div></div>
    <div class="chips" style="margin:16px 0">${[['overview', 'Overview'], ['people', 'People'], ['reports', 'Reports'], ['settings', 'Settings']].map(([k, l]) => `<a class="chip ${tab === k ? 'active' : ''}" href="#/admin/${k}">${l}</a>`).join('')}</div><div id="ab"></div>`
  const ab = $('#ab')
  if (tab === 'overview') {
    const [s, users] = await Promise.all([api.stats(), api.allUsers()])
    const pend = users.filter(u => u.status === 'pending')
    ab.innerHTML = `<div class="stats">${[['members', 'Active members', 1], ['staff', 'Staff'], ['learners', 'Learners'], ['pending', 'Awaiting approval'], ['active_7d', 'Active this week'], ['posts_7d', 'Posts this week'], ['comments_7d', 'Comments this week'], ['shoutouts_30d', 'Shout-outs (30 days)'], ['open_reports', 'Open reports']].map(([k, l, d]) => `<div class="card stat ${d ? 'dark' : ''}"><div class="v">${s[k] ?? 0}</div><div class="l">${l}</div></div>`).join('')}</div>
      <div class="card"><div class="card-h"><h3>Waiting for approval (${pend.length})</h3>${pend.length > 1 ? `<button class="btn btn-sm btn-primary" data-a="approveAll">Approve all</button>` : ''}</div><div class="card-b">${pend.length ? userTable(pend) : '<p class="muted">No one is waiting.</p>'}</div></div>`
  }
  if (tab === 'people') {
    const users = await api.allUsers()
    ab.innerHTML = `<div class="card"><div class="card-h"><h3>Everyone (${users.length})</h3><input class="input" id="uf" placeholder="Filter" style="max-width:240px;height:34px"></div><div class="card-b" style="overflow:auto">${userTable(users)}</div></div>`
    $('#uf').oninput = (e) => { const v = e.target.value.toLowerCase(); $$('#ab tbody tr').forEach(tr => tr.style.display = tr.textContent.toLowerCase().includes(v) ? '' : 'none') }
  }
  if (tab === 'reports') {
    const rs = await api.reports()
    ab.innerHTML = `<div class="card"><div class="card-b" style="overflow:auto;padding-top:14px">${rs.length ? `<table class="tbl"><thead><tr><th>Reported</th><th>Content</th><th>Reason</th><th>By</th><th>Status</th><th></th></tr></thead><tbody>${rs.map(r => `<tr>
      <td class="nowrap">${fmtDate(r.created_at)}</td><td style="max-width:320px">${r.comment ? '<b>Comment:</b> ' + esc(r.comment.body.slice(0, 140)) : r.post ? `<a href="#/post/${r.post.id}" style="text-decoration:underline">${esc((r.post.body || '').slice(0, 140) || 'Post')}</a>` : '<span class="muted">Deleted</span>'}</td>
      <td>${esc(r.reason)}</td><td>${esc(r.reporter?.full_name || '')}</td><td><span class="pill ${r.status === 'open' ? 'warn' : r.status === 'actioned' ? 'bad' : 'grey'}">${r.status}</span></td>
      <td class="nowrap">${r.status === 'open' ? `<button class="btn btn-sm btn-danger" data-a="resolve" data-id="${r.id}" data-x="hide">Hide content</button> <button class="btn btn-sm btn-ghost" data-a="resolve" data-id="${r.id}" data-x="dismiss">Dismiss</button>` : ''}</td></tr>`).join('')}</tbody></table>` : `<div class="empty">${icon('flag')}<h3>No reports</h3></div>`}</div></div>`
    S.reports = rs
  }
  if (tab === 'settings') {
    const tg = (k, t, d) => `<div class="toggle-row"><div><b>${t}</b><span>${d}</span></div><label class="switch"><input type="checkbox" data-set="${k}" ${setting(k) ? 'checked' : ''}><i></i></label></div>`
    ab.innerHTML = `<div class="card card-pad" style="max-width:760px">
      ${tg('learner_auto_approve', 'Approve learner sign-ups automatically', 'Off means new learner accounts wait for an admin. Staff with @cht.edu.au emails are always approved.')}
      ${tg('learner_home_posts', 'Learners can post to the Home feed', 'Off means learners can only post inside groups.')}
      ${tg('learner_dm', 'Learners can message other learners', 'Learners can always message staff. Leave off if you have learners under 18.')}
      ${tg('learner_create_groups', 'Learners can create groups', 'Off means only staff can create groups.')}
      <div class="toggle-row"><div><b>Default look for everyone</b><span>People can still pick their own under Appearance.</span></div><button class="btn btn-outline btn-sm" data-a="appearance">${icon('settings')} ${(THEMES.find(x => x.k === (S.settings.theme || 'teal')) || THEMES[0]).n}</button></div>
      <div class="field" style="margin-top:18px"><label>Community guidelines</label><textarea class="textarea" id="guide" rows="5">${esc(S.settings.community_guidelines || '')}</textarea></div>
      <button class="btn btn-primary" data-a="saveGuide">Save guidelines</button></div>`
    $$('[data-set]').forEach(i => i.onchange = async () => { await safe(() => api.setSetting(i.dataset.set, i.checked), 'Setting saved'); S.settings[i.dataset.set] = i.checked })
  }
}
function userTable(users) {
  return `<table class="tbl"><thead><tr><th>Name</th><th>Email</th><th>Course or role</th><th>Joined</th><th>Type</th><th>Status</th></tr></thead><tbody>${users.map(u => `<tr>
    <td><a href="#/u/${u.id}" style="display:flex;gap:10px;align-items:center;font-weight:600">${avatar(u, 32)}${esc(u.full_name)}</a></td><td>${esc(u.email || '')}</td><td class="muted">${esc(u.role === 'learner' ? u.course || '' : u.job_title || '')}</td><td class="nowrap">${fmtDate(u.created_at)}</td>
    <td><select data-a-change="userRole" data-u="${u.id}" ${u.id === S.me.id ? 'disabled' : ''}>${['learner', 'staff', 'admin'].map(r => `<option ${u.role === r ? 'selected' : ''} value="${r}">${r[0].toUpperCase() + r.slice(1)}</option>`).join('')}</select></td>
    <td>${u.status === 'pending' ? `<button class="btn btn-sm btn-primary" data-a="userStatus" data-u="${u.id}" data-s="active">Approve</button>` : `<select data-a-change="userStatusSel" data-u="${u.id}" ${u.id === S.me.id ? 'disabled' : ''}>${['active', 'suspended'].map(r => `<option ${u.status === r ? 'selected' : ''} value="${r}">${r === 'active' ? 'Active' : 'Suspended'}</option>`).join('')}</select>`}</td></tr>`).join('')}</tbody></table>`
}

// ------------------------------------------------------------------ composer
function openComposer({ type = 'update', groupId = '', to = '' } = {}) {
  if (type === 'photo') type = 'update'
  const st = { type, media: [], shoutTo: null, badge: 'above', pollOptions: ['', ''] }
  const writable = S.groups.filter(g => g.my_status === 'active' && (g.posting === 'members' || g.my_role === 'admin' || isAdmin()))
  const homeOk = isStaff() || setting('learner_home_posts')
  if (!groupId && !homeOk && writable[0]) groupId = writable[0].id
  const types = [['update', 'edit', 'Post'], ['video', 'video', 'Video'], ['shoutout', 'award', 'Shout-out'], ['event', 'calendar', 'Event'], ['poll', 'poll', 'Poll'], ['question', 'question', 'Question']]
  if (isStaff()) types.push(['announcement', 'megaphone', 'Announcement'], ['live', 'live', 'Live video'])
  const o = modal(`<div class="hd"><span style="width:38px"></span><h2>Create post</h2><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
    <div class="bd"><div class="compose-who">${avatar(S.me, 48)}<div><b>${esc(S.me.full_name)}</b><div class="sel">
      <select id="cGroup" aria-label="Post to">${homeOk ? `<option value="">Home feed</option>` : ''}${writable.map(g => `<option value="${g.id}" ${g.id === groupId ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
      ${isStaff() ? `<select id="cAud" aria-label="Audience"><option value="everyone">Everyone</option><option value="staff">Staff only</option></select>` : ''}</div></div></div>
      <div class="type-tabs">${types.map(([k, i, l]) => `<button type="button" data-t="${k}" class="${k === st.type ? 'on' : ''}">${icon(i)}${l}</button>`).join('')}</div>
      <div id="cFields"></div><div class="thumbs" id="cThumbs"></div></div>
    <div class="ft"><label class="btn btn-ghost">${icon('image')} Photos<input type="file" id="cFile" accept="image/*" multiple hidden></label><button type="button" class="btn btn-ghost" id="cEmoji">${icon('smile')} Emoji</button><span class="small muted" style="margin-right:auto">Type @ to mention, # for a topic</span><button class="btn btn-primary" id="cPost">Post</button></div>`, 'lg')
  const fields = () => {
    const f = $('#cFields', o)
    if (st.type === 'shoutout') {
      f.innerHTML = `<div class="field"><label>Who are you recognising?</label><div id="pp"></div></div>
        <div class="field"><label>Badge</label><div class="badges">${BADGES.map(b => `<button type="button" data-b="${b.k}" class="${st.badge === b.k ? 'on' : ''}"><span class="e">${fluent(b.e, 'emj')}</span>${b.l}</button>`).join('')}</div></div>
        <div class="field"><label>What did they do?</label><textarea class="textarea mentionable" id="cBody" rows="3" placeholder="Tell everyone why they deserve it"></textarea></div>`
      personPicker($('#pp', f), st.shoutTo, (p) => st.shoutTo = p)
      $$('[data-b]', f).forEach(b => b.onclick = () => { st.badge = b.dataset.b; $$('[data-b]', f).forEach(x => x.classList.toggle('on', x === b)) })
    } else if (st.type === 'event') {
      const d = new Date(Date.now() + 864e5); const dv = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
      f.innerHTML = `<div class="field"><label>Event name</label><input class="input" id="cTitle" placeholder="e.g. Graduation drinks"></div>
        <div class="row"><div class="field"><label>Date</label><input class="input" type="date" id="cDate" value="${dv}"></div><div class="field"><label>Starts</label><input class="input" type="time" id="cStart" value="10:00"></div><div class="field"><label>Ends</label><input class="input" type="time" id="cEnd" value="11:00"></div></div>
        <div class="field"><label>Where</label><input class="input" id="cLoc" placeholder="Room, address or Teams"></div>
        <div class="field"><label>Details</label><textarea class="textarea mentionable" id="cBody" rows="3"></textarea></div>`
    } else if (st.type === 'video') {
      f.innerHTML = `<div class="field"><label>Video link</label><input class="input" id="cLink" placeholder="YouTube, Vimeo, Microsoft Stream or an .mp4 link"></div><div id="vPrev"></div>
        <div class="field"><label>Title</label><input class="input" id="cTitle" placeholder="What is the video?"></div>
        <div class="field"><label>Description</label><textarea class="textarea mentionable" id="cBody" rows="3"></textarea></div>`
      $('#cLink', f).oninput = (e) => { const v = parseVideo(e.target.value.trim()); $('#vPrev', f).innerHTML = v ? `<div class="vprev">${videoHTML(v)}</div>` : (e.target.value.trim() ? '<p class="small muted">That link is not a video we can show. Try a YouTube or Vimeo link.</p>' : '') }
    } else if (st.type === 'live') {
      const d = new Date(Date.now() + 864e5); const dv = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
      f.innerHTML = `<div class="live-note">${icon('live')}<span>Stream from YouTube Live or Vimeo and it plays right here, with live chat beside it. A Teams link shows a Join in Teams button instead.</span></div>
        <div class="field"><label>Title</label><input class="input" id="cTitle" placeholder="e.g. CHT town hall"></div>
        <div class="field"><label>Stream link</label><input class="input" id="cLink" placeholder="https://youtube.com/live/..."></div>
        <div class="field"><label>When</label><div class="seg2"><label><input type="radio" name="lw" value="live" checked> Go live now</label><label><input type="radio" name="lw" value="scheduled"> Schedule it</label></div></div>
        <div class="row hidden" id="lSched"><div class="field"><label>Date</label><input class="input" type="date" id="cDate" value="${dv}"></div><div class="field"><label>Time</label><input class="input" type="time" id="cStart" value="10:00"></div></div>
        <div class="field"><label>Description</label><textarea class="textarea mentionable" id="cBody" rows="2"></textarea></div>`
      $$('input[name=lw]', f).forEach(r => r.onchange = () => $('#lSched', f).classList.toggle('hidden', r.value !== 'scheduled' || !r.checked))
    } else if (st.type === 'poll') {
      f.innerHTML = `<div class="field"><label>Question</label><input class="input" id="cBody" placeholder="Ask something"></div><div class="field"><label>Options</label><div id="opts"></div><button type="button" class="btn btn-ghost btn-sm" id="addOpt" style="align-self:flex-start;margin-top:6px">${icon('plus')} Add option</button></div>`
      const draw = () => { $('#opts', f).innerHTML = st.pollOptions.map((v, i) => `<input class="input" style="margin-bottom:8px" data-o="${i}" value="${esc(v)}" placeholder="Option ${i + 1}">`).join(''); $$('[data-o]', f).forEach(inp => inp.oninput = () => st.pollOptions[inp.dataset.o] = inp.value) }
      draw(); $('#addOpt', f).onclick = () => { if (st.pollOptions.length < 8) { st.pollOptions.push(''); draw() } }
    } else {
      f.innerHTML = `${st.type === 'announcement' ? `<label class="check" style="margin-bottom:10px"><input type="checkbox" id="cAck" checked> Ask everyone to confirm they have read it</label><label class="check" style="margin-bottom:12px"><input type="checkbox" id="cPin" checked> Pin to the top</label>` : ''}
        <textarea class="compose-text mentionable" id="cBody" placeholder="${st.type === 'question' ? 'What would you like to ask?' : st.type === 'announcement' ? 'Write your announcement' : `What's on your mind, ${esc(firstName(S.me))}?`}"></textarea>`
    }
    setTimeout(() => ($('#cTitle', o) || $('#cBody', o))?.focus(), 20)
  }
  const thumbs = () => { $('#cThumbs', o).innerHTML = st.media.map((u, i) => `<div class="th"><img src="${esc(u)}" alt=""><button type="button" data-rm="${i}" aria-label="Remove">${icon('x')}</button></div>`).join(''); $$('[data-rm]', o).forEach(b => b.onclick = () => { st.media.splice(+b.dataset.rm, 1); thumbs() }) }
  $$('.type-tabs button', o).forEach(b => b.onclick = () => { st.type = b.dataset.t; $$('.type-tabs button', o).forEach(x => x.classList.toggle('on', x === b)); fields() })
  $('[data-close]', o).onclick = closeModal
  $('#cEmoji', o).onclick = (e) => { const t = $('#cBody', o) || $('#cTitle', o); if (t) openEmojiPicker(e.currentTarget, (em) => insertAtCursor(t, em)) }
  $('#cFile', o).onchange = async (e) => {
    const files = [...e.target.files].slice(0, 10 - st.media.length); $('#cPost', o).disabled = true
    for (const f of files) { if (f.size > 10 * 1048576) { toast(f.name + ' is over 10 MB', true); continue } const u = await safe(() => api.upload(f)); if (u) st.media.push(u); thumbs() }
    $('#cPost', o).disabled = false; e.target.value = ''
  }
  $('#cPost', o).onclick = async () => {
    const body = encodeMentions($('#cBody', o), ($('#cBody', o)?.value || '').trim())
    const rec = { type: st.type, body, media: st.media, group_id: $('#cGroup', o).value || null, audience: $('#cAud', o)?.value || 'everyone' }
    if (st.type === 'shoutout') { if (!st.shoutTo) return toast('Pick who you are recognising', true); if (!body) return toast('Add a few words about what they did', true); rec.shoutout_to = st.shoutTo.id; rec.badge = st.badge }
    if (st.type === 'event') {
      const t = $('#cTitle', o).value.trim(); if (!t) return toast('Give the event a name', true)
      const dt = $('#cDate', o).value; rec.body = t + (body ? '\n' + body : '')
      rec.event_start = new Date(`${dt}T${$('#cStart', o).value || '09:00'}`).toISOString()
      if ($('#cEnd', o).value) rec.event_end = new Date(`${dt}T${$('#cEnd', o).value}`).toISOString()
      rec.event_location = $('#cLoc', o).value.trim() || null
    }
    if (st.type === 'video') {
      const link = $('#cLink', o).value.trim(); if (!parseVideo(link)) return toast('Add a YouTube, Vimeo, Stream or .mp4 link', true)
      const t = $('#cTitle', o).value.trim(); rec.link_url = link; rec.body = (t || 'Video') + (body ? '\n' + body : '')
    }
    if (st.type === 'live') {
      const t = $('#cTitle', o).value.trim(); if (!t) return toast('Give the live a title', true)
      rec.link_url = $('#cLink', o).value.trim() || null; rec.body = t + (body ? '\n' + body : '')
      rec.live_status = $('input[name=lw]:checked', o).value
      if (rec.live_status === 'scheduled') { rec.event_start = new Date(`${$('#cDate', o).value}T${$('#cStart', o).value || '10:00'}`).toISOString() } else rec.live_started_at = new Date().toISOString()
      if (rec.live_status === 'live' && !parseVideo(rec.link_url)) return toast('Add a YouTube Live, Vimeo or Teams link to go live', true)
    }
    if (st.type === 'poll') { rec.poll_options = st.pollOptions.map(s => s.trim()).filter(Boolean); if (!body || rec.poll_options.length < 2) return toast('Add a question and at least two options', true) }
    if (['update', 'question', 'announcement'].includes(st.type) && !body && !st.media.length) return toast('Write something first', true)
    if (st.type === 'announcement') { rec.require_ack = $('#cAck', o).checked; rec.pinned = $('#cPin', o).checked }
    $('#cPost', o).disabled = true
    const p = await safe(() => api.createPost(rec), 'Posted')
    $('#cPost', o) && ($('#cPost', o).disabled = false)
    if (p) { closeModal(); const feed = $('#feed'); if (feed && (S.route.page === 'home' || (S.route.page === 'g' && S.route.id === rec.group_id) || S.route.page === 'events' || S.route.page === 'recognition')) { feed.querySelector('.empty')?.remove(); feed.insertAdjacentHTML('afterbegin', postHTML(p)) } else if (rec.group_id) go('#/g/' + rec.group_id) }
  }
  fields()
  if (to) api.profile(to).then(p => { if (p) { st.shoutTo = p; fields() } })
}
function personPicker(el, current, onPick, { exclude = [] } = {}) {
  const draw = (p) => {
    if (p) { el.innerHTML = `<div class="picked">${avatar(p, 36)}<span class="t"><b>${esc(p.full_name)}</b><br><span class="small muted">${esc(subline(p))}</span></span><button type="button" class="icon-btn" aria-label="Change">${icon('x')}</button></div>`; el.querySelector('button').onclick = () => { onPick(null); draw(null) }; return }
    el.innerHTML = `<div class="person-pick"><input class="input" placeholder="Start typing a name" autocomplete="off"><div class="res hidden"></div></div>`
    const inp = el.querySelector('input'), res = el.querySelector('.res'); let t
    inp.oninput = () => { clearTimeout(t); t = setTimeout(async () => {
      const q = inp.value.trim(); if (q.length < 2) { res.classList.add('hidden'); return }
      const ppl = (await api.people({ q })).filter(p => p.id !== S.me.id && !exclude.includes(p.id)).slice(0, 8)
      res.innerHTML = ppl.map(p => `<button type="button" data-id="${p.id}">${avatar(p, 32)}<span><b>${esc(p.full_name)}</b><br><span class="small muted">${esc(subline(p))}</span></span></button>`).join('') || '<div class="muted small" style="padding:8px">No match</div>'
      res.classList.remove('hidden')
      res.querySelectorAll('button').forEach(b => b.onclick = () => { const p = ppl.find(x => x.id === b.dataset.id); onPick(p); draw(p) })
    }, 200) }
    inp.focus()
  }
  draw(current)
}

// ------------------------------------------------------------------ group + profile editors
function openGroupEditor(g) {
  const st = { colour: g?.colour || GROUP_COLOURS[0] }
  const o = modal(`<div class="hd"><span style="width:38px"></span><h2>${g ? 'Manage group' : 'Create group'}</h2><button class="icon-btn" data-close>${icon('x')}</button></div>
    <form class="bd" id="gf"><div class="field"><label>Name</label><input class="input" name="name" required maxlength="80" value="${esc(g?.name || '')}"></div>
    <div class="field"><label>Description</label><textarea class="textarea" name="description" rows="3">${esc(g?.description || '')}</textarea></div>
    <div class="row"><div class="field"><label>Privacy</label><select class="select" name="privacy">${[['open', 'Open: anyone can see and join'], ['closed', 'Closed: members see posts'], ['secret', 'Secret: invite only']].map(([k, l]) => `<option value="${k}" ${g?.privacy === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Who can post</label><select class="select" name="posting"><option value="members" ${g?.posting === 'members' ? 'selected' : ''}>All members</option><option value="admins" ${g?.posting === 'admins' ? 'selected' : ''}>Group admins only</option></select></div></div>
    <div class="row"><div class="field"><label>Type</label><select class="select" name="kind">${[['class', 'Class or course'], ['team', 'Team'], ['interest', 'Interest'], ['announcement', 'Announcements']].map(([k, l]) => `<option value="${k}" ${g?.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      ${isStaff() ? `<div class="field"><label>Audience</label><select class="select" name="audience"><option value="everyone" ${g?.audience === 'everyone' ? 'selected' : ''}>Staff and learners</option><option value="staff" ${g?.audience === 'staff' ? 'selected' : ''}>Staff only</option></select></div>` : ''}</div>
    ${isAdmin() ? `<div class="field"><label>Add people automatically</label><select class="select" name="auto_join">${[['none', 'No'], ['everyone', 'Everyone'], ['staff', 'All staff'], ['learners', 'All learners']].map(([k, l]) => `<option value="${k}" ${g?.auto_join === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` : ''}
    <div class="field"><label>Colour</label><div style="display:flex;gap:8px">${GROUP_COLOURS.map(c => `<button type="button" data-c="${c}" style="width:32px;height:32px;border-radius:10px;background:${c};outline:${c === st.colour ? '3px solid var(--mint-line)' : 'none'};outline-offset:2px"></button>`).join('')}</div></div>
    <div class="field"><label>Cover photo</label><input type="file" accept="image/*" id="gcov"></div></form>
    <div class="ft">${g ? `<button class="btn btn-danger" style="margin-right:auto" id="gdel">${icon('trash')} Delete group</button>` : ''}<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="gsave">${g ? 'Save' : 'Create group'}</button></div>`)
  $$('[data-close]', o).forEach(b => b.onclick = closeModal)
  $$('[data-c]', o).forEach(b => b.onclick = () => { st.colour = b.dataset.c; $$('[data-c]', o).forEach(x => x.style.outline = x === b ? '3px solid var(--mint-line)' : 'none') })
  $('#gcov', o).onchange = async (e) => { const f = e.target.files[0]; if (f) st.cover_url = await safe(() => api.upload(f)) }
  $('#gdel', o) && ($('#gdel', o).onclick = async () => { if (!confirm(`Delete ${g.name} and all its posts? This cannot be undone.`)) return; await safe(() => api.deleteGroup(g.id), 'Group deleted'); await loadGroups(); closeModal(); go('#/groups') })
  $('#gsave', o).onclick = async () => {
    const f = $('#gf', o); if (!f.reportValidity()) return
    const rec = Object.fromEntries(new FormData(f)); rec.colour = st.colour; if (st.cover_url) rec.cover_url = st.cover_url
    if (g) { await safe(() => api.updateGroup(g.id, rec), 'Group saved'); await loadGroups(); closeModal(); route() }
    else { const id = await safe(() => api.createGroup(rec), 'Group created'); if (id) { await loadGroups(); closeModal(); go('#/g/' + id) } }
  }
}
function openProfileEditor() {
  const p = S.me; const st = {}
  const o = modal(`<div class="hd"><span style="width:38px"></span><h2>Edit profile</h2><button class="icon-btn" data-close>${icon('x')}</button></div>
    <form class="bd" id="pf"><div style="display:flex;gap:16px;align-items:center;margin-bottom:16px"><span id="avPrev">${avatar(p, 64)}</span><div><label class="btn btn-ghost btn-sm">${icon('image')} Change photo<input type="file" accept="image/*" id="avf" hidden></label>
      <label class="btn btn-ghost btn-sm" style="margin-left:6px">${icon('image')} Change cover<input type="file" accept="image/*" id="cvf" hidden></label></div></div>
    <div class="field"><label>Full name</label><input class="input" name="full_name" required value="${esc(p.full_name)}"></div>
    ${p.role === 'learner' ? `<div class="row"><div class="field"><label>Course</label><input class="input" name="course" value="${esc(p.course || '')}"></div><div class="field"><label>Intake</label><input class="input" name="intake" value="${esc(p.intake || '')}" placeholder="e.g. Feb 2026"></div></div>`
      : `<div class="row"><div class="field"><label>Job title</label><input class="input" name="job_title" value="${esc(p.job_title || '')}"></div><div class="field"><label>Team</label><input class="input" name="department" value="${esc(p.department || '')}"></div></div>
      <div class="row"><div class="field"><label>Phone</label><input class="input" name="phone" value="${esc(p.phone || '')}"></div><div class="field"><label>Started at CHT</label><input class="input" type="date" name="started_on" value="${esc(p.started_on || '')}"></div></div>`}
    <div class="row"><div class="field"><label>Campus</label><select class="select" name="campus">${['', 'Melbourne', 'Sydney', 'Online'].map(c => `<option ${p.campus === c ? 'selected' : ''} value="${c}">${c || 'Not set'}</option>`).join('')}</select></div><div class="field"><label>Birthday (shows day and month only)</label><input class="input" type="date" name="birthday" value="${esc(p.birthday || '')}"></div></div>
    <div class="field"><label>Bio</label><textarea class="textarea" name="bio" rows="3" maxlength="300">${esc(p.bio || '')}</textarea></div></form>
    <div class="ft"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="psave">Save</button></div>`)
  $$('[data-close]', o).forEach(b => b.onclick = closeModal)
  $('#avf', o).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; st.avatar_url = await safe(() => api.upload(f)); if (st.avatar_url) $('#avPrev', o).innerHTML = avatar({ ...p, avatar_url: st.avatar_url }, 64) }
  $('#cvf', o).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; st.cover_url = await safe(() => api.upload(f), 'Cover uploaded') }
  $('#psave', o).onclick = async () => {
    const f = $('#pf', o); if (!f.reportValidity()) return
    const rec = Object.fromEntries(new FormData(f)); Object.keys(rec).forEach(k => { if (rec[k] === '') rec[k] = null }); Object.assign(rec, st)
    const ok = await safe(() => api.updateProfile(rec), 'Profile saved')
    if (ok !== undefined || api.mode === 'demo') { Object.assign(S.me, rec); closeModal(); route() }
  }
}

// ------------------------------------------------------------------ actions
const A = {
  compose: (el) => openComposer({ type: el.dataset.type || 'update', groupId: el.dataset.group || (S.route.page === 'g' ? S.route.id : ''), to: el.dataset.to }),
  async like(el) { if (S.longPressed) { S.longPressed = false; return } const p = S.posts.get(el.dataset.id); const mine = p.reactions.find(r => r.user_id === S.me.id); popEmoji(el, mine ? null : '👍'); await safe(() => api.react(p.id, mine ? null : 'like')); refreshPost(p.id) },
  async react(el) {
    closeFloating(); document.activeElement?.blur?.(); $$('.rx-wrap.open').forEach(w => w.classList.remove('open')); popEmoji(el, rx(el.dataset.t).e)
    if (el.dataset.kind === 'comment') { await safe(() => api.reactComment(el.dataset.id, el.dataset.t)); loadComments(el.dataset.post) }
    else { await safe(() => api.react(el.dataset.id, el.dataset.t)); refreshPost(el.dataset.id) }
  },
  async reactC(el) {
    if (S.longPressed) { S.longPressed = false; return }
    const box = $('#c-' + el.dataset.id); const on = el.classList.contains('on')
    if (!on) popEmoji(el, '👍')
    await safe(() => api.reactComment(el.dataset.id, on ? null : 'like')); loadComments(el.dataset.post)
  },
  rxMore(el) {
    el.blur(); el.closest('.rx-wrap')?.classList.remove('open')
    const m = menuAt(el, `<div class="rx-grid">${REACTIONS.map(r => `<button data-a="react" data-kind="${el.dataset.kind}" data-id="${el.dataset.id}" data-post="${el.dataset.post || ''}" data-t="${r.k}" title="${r.l}" aria-label="${r.l}">${fluent(r.e, 'emj')}</button>`).join('')}</div><div class="rx-grid-l">Hover for the name, tap to react</div>`)
    m.classList.add('rx-menu')
    m.addEventListener('mouseover', (e) => { const b = e.target.closest('[data-t]'); if (b) m.querySelector('.rx-grid-l').textContent = b.title })
  },
  playVideo(el) { el.innerHTML = `<iframe src="${esc(el.dataset.embed)}" title="Video player" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`; el.removeAttribute('data-a'); el.classList.add('playing') },
  async liveStatus(el) {
    const s = el.dataset.s
    if (s === 'ended' && !confirm('End the live? It will stay on the post as a replay.')) return
    await safe(() => api.updatePost(el.dataset.id, { live_status: s, ...(s === 'live' ? { live_started_at: new Date().toISOString() } : {}) }), s === 'live' ? 'You are live' : 'Live ended. It is now a replay.')
    refreshPost(el.dataset.id)
  },
  async best(el) { await safe(() => api.markBest(el.dataset.id, el.dataset.c || null), el.dataset.c ? 'Marked as best answer' : 'Best answer removed'); refreshPost(el.dataset.id) },
  emojiIn(el) { const inp = el.closest('.box, .ft, .modal')?.querySelector('input, textarea'); if (inp) openEmojiPicker(el, (e) => insertAtCursor(inp, e)) },
  async toggleComments(el) { const id = el.dataset.id; const box = $('#cm-' + id); if (S.openComments.has(id) && box && !box.classList.contains('hidden')) { S.openComments.delete(id); box.classList.add('hidden'); return } S.openComments.add(id); await loadComments(id); $('#cm-' + id + ' .c-input:last-child input')?.focus() },
  reply(el) { const holder = $('#rp-' + el.dataset.c); holder.innerHTML = commentInput(el.dataset.id, el.dataset.c, `Reply to ${el.dataset.n}…`); holder.querySelector('input').focus() },
  async delComment(el) { if (!confirm('Delete this comment?')) return; await safe(() => api.deleteComment(el.dataset.c)); refreshPost(el.dataset.id) },
  reportComment(el) { openReport(el.dataset.id, el.dataset.c) },
  async save(el) { const p = S.posts.get(el.dataset.id); await safe(() => api.save(p.id, !p.saved), p.saved ? 'Removed from saved' : 'Saved'); refreshPost(p.id) },
  async ack(el) { await safe(() => api.ack(el.dataset.id), 'Thanks for confirming'); refreshPost(el.dataset.id) },
  async ackList(el) {
    const l = await api.ackList(el.dataset.id)
    const o = modal(`<div class="hd"><span style="width:38px"></span><h2>Seen by ${l.length}</h2><button class="icon-btn" data-close>${icon('x')}</button></div><div class="bd w-list" style="max-height:60vh;overflow:auto">${l.map(a => `<a class="w-item" href="#/u/${a.user?.id}">${avatar(a.user, 36)}<span class="t"><b>${esc(a.user?.full_name)}</b><span>${fmtDate(a.created_at)} ${fmtTime(a.created_at)}</span></span></a>`).join('') || '<p class="muted">No one yet.</p>'}</div>`)
    $('[data-close]', o).onclick = closeModal
  },
  async reactors(el) {
    const l = el.dataset.kind === 'comment' ? await api.commentReactors(el.dataset.id) : await api.reactors(el.dataset.id)
    const counts = {}; l.forEach(r => { const k = rx(r.type).k; counts[k] = (counts[k] || 0) + 1 })
    const tabs = [['all', `All ${l.length}`], ...Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, `${fluent(rx(k).e, 'emj')} ${n}`])]
    const o = modal(`<div class="hd"><div class="rx-tabs">${tabs.map(([k, h], i) => `<button data-k="${k}" class="${i ? '' : 'on'}">${h}</button>`).join('')}</div><button class="icon-btn" data-close>${icon('x')}</button></div><div class="bd w-list" id="rxl" style="max-height:60vh;overflow:auto"></div>`)
    const draw = (k) => { $('#rxl', o).innerHTML = l.filter(r => k === 'all' || rx(r.type).k === k).map(r => `<a class="w-item" href="#/u/${r.user?.id}"><span class="av-wrap">${avatar(r.user, 40)}<span class="rx-mini">${fluent(rx(r.type).e, 'emj')}</span></span><span class="t"><b>${esc(r.user?.full_name)}</b><span>${esc(subline(r.user))}</span></span></a>`).join('') }
    draw('all')
    $$('.rx-tabs button', o).forEach(b => b.onclick = () => { $$('.rx-tabs button', o).forEach(x => x.classList.toggle('on', x === b)); draw(b.dataset.k) })
    $('[data-close]', o).onclick = closeModal
  },
  async vote(el) { await safe(() => api.vote(el.dataset.id, +el.dataset.i)); refreshPost(el.dataset.id) },
  async rsvp(el) { await safe(() => api.rsvp(el.dataset.id, el.dataset.s)); refreshPost(el.dataset.id) },
  lightbox(el) { const o = document.createElement('div'); o.className = 'lightbox'; o.innerHTML = `<img src="${esc(el.dataset.src)}" alt=""><button class="icon-btn x" aria-label="Close">${icon('x')}</button>`; o.onclick = () => o.remove(); document.body.appendChild(o) },
  postMenu(el) {
    const p = S.posts.get(el.dataset.id); const mine = p.author_id === S.me.id
    const gAdmin = p.group && S.groups.find(g => g.id === p.group.id)?.my_role === 'admin'
    const canMod = mine || isAdmin() || gAdmin
    const m = menuAt(el, `<button data-m="save">${icon('bookmark')}${p.saved ? 'Remove from saved' : 'Save post'}</button><button data-m="link">${icon('link')}Copy link</button>
      ${isStaff() && (isAdmin() || gAdmin || mine) ? `<button data-m="pin">${icon('pin')}${p.pinned ? 'Unpin' : 'Pin to top'}</button>` : ''}
      ${mine && ['update', 'question', 'announcement'].includes(p.type) ? `<button data-m="edit">${icon('edit')}Edit post</button>` : ''}
      ${isAdmin() && !mine ? `<button data-m="hide">${icon('eye')}${p.hidden ? 'Unhide' : 'Hide from everyone'}</button>` : ''}
      ${!mine ? `<button data-m="report">${icon('flag')}Report post</button>` : ''}
      ${canMod ? `<div class="sep"></div><button class="danger" data-m="del">${icon('trash')}Delete post</button>` : ''}`)
    m.onclick = async (e) => {
      const b = e.target.closest('[data-m]'); if (!b) return; closeFloating()
      const k = b.dataset.m
      if (k === 'save') { await safe(() => api.save(p.id, !p.saved), p.saved ? 'Removed' : 'Saved'); refreshPost(p.id) }
      if (k === 'link') { navigator.clipboard?.writeText(location.origin + location.pathname + '#/post/' + p.id); toast('Link copied') }
      if (k === 'pin') { await safe(() => api.updatePost(p.id, { pinned: !p.pinned }), p.pinned ? 'Unpinned' : 'Pinned'); refreshPost(p.id) }
      if (k === 'hide') { await safe(() => api.updatePost(p.id, { hidden: !p.hidden }), p.hidden ? 'Visible again' : 'Hidden'); refreshPost(p.id) }
      if (k === 'report') openReport(p.id)
      if (k === 'del') { if (!confirm('Delete this post? This cannot be undone.')) return; await safe(() => api.deletePost(p.id), 'Post deleted'); $('#post-' + p.id)?.remove() }
      if (k === 'edit') {
        const o = modal(`<div class="hd"><span style="width:38px"></span><h2>Edit post</h2><button class="icon-btn" data-close>${icon('x')}</button></div><div class="bd"><textarea class="textarea" id="eb" rows="6">${esc(p.body)}</textarea></div><div class="ft"><button class="btn btn-primary" id="es">Save</button></div>`)
        $('[data-close]', o).onclick = closeModal
        $('#es', o).onclick = async () => { await safe(() => api.updatePost(p.id, { body: $('#eb', o).value.trim(), edited_at: new Date().toISOString() }), 'Saved'); closeModal(); refreshPost(p.id) }
      }
    }
  },
  async join(el, ev) { ev.preventDefault(); const s = await safe(() => api.joinGroup(el.dataset.id)); if (s) { toast(s === 'active' ? 'You joined the group' : 'Request sent to the group admins'); await loadGroups(); route() } },
  groupMenu(el) {
    const m = menuAt(el, `<button data-m="leave" class="danger">${icon('logout')}Leave group</button>`)
    m.onclick = async () => { closeFloating(); if (!confirm('Leave this group?')) return; await safe(() => api.leaveGroup(el.dataset.id), 'You left the group'); await loadGroups(); route() }
  },
  newGroup(el, ev) { ev.preventDefault(); openGroupEditor(null) },
  async editGroup(el) { openGroupEditor(await api.group(el.dataset.id)) },
  async approveMember(el) { await safe(() => api.setMember(el.dataset.g, el.dataset.u, { status: 'active' }), 'Approved'); route() },
  async removeMember(el) { await safe(() => api.removeMember(el.dataset.g, el.dataset.u), 'Removed'); route() },
  memberMenu(el) {
    const admin = el.dataset.r === 'admin'
    const m = menuAt(el, `<button data-m="role">${icon('shield')}${admin ? 'Remove as group admin' : 'Make group admin'}</button><div class="sep"></div><button data-m="rm" class="danger">${icon('trash')}Remove from group</button>`)
    m.onclick = async (e) => { const b = e.target.closest('[data-m]'); if (!b) return; closeFloating()
      if (b.dataset.m === 'role') await safe(() => api.setMember(el.dataset.g, el.dataset.u, { role: admin ? 'member' : 'admin' }), 'Updated')
      if (b.dataset.m === 'rm') { if (!confirm('Remove this person from the group?')) return; await safe(() => api.removeMember(el.dataset.g, el.dataset.u), 'Removed') }
      route() }
  },
  addMember(el) {
    const st = {}
    const o = modal(`<div class="hd"><span style="width:38px"></span><h2>Add people</h2><button class="icon-btn" data-close>${icon('x')}</button></div><div class="bd"><div id="pp"></div></div><div class="ft"><button class="btn btn-primary" id="ok">Add</button></div>`)
    $('[data-close]', o).onclick = closeModal
    personPicker($('#pp', o), null, p => st.p = p)
    $('#ok', o).onclick = async () => { if (!st.p) return; await safe(() => api.addMember(el.dataset.g, st.p.id), st.p.full_name + ' added'); closeModal(); route() }
  },
  async message(el) { const id = await safe(() => api.startChat(el.dataset.u)); if (id) go('#/chats/' + id) },
  newChat() {
    const o = modal(`<div class="hd"><span style="width:38px"></span><h2>New message</h2><button class="icon-btn" data-close>${icon('x')}</button></div><div class="bd"><div id="pp"></div>${S.me.role === 'learner' && !setting('learner_dm') ? '<p class="small muted" style="margin-top:10px">Learners can message CHT staff. To talk with classmates, use your course group.</p>' : ''}</div>`)
    $('[data-close]', o).onclick = closeModal
    personPicker($('#pp', o), null, async (p) => { if (!p) return; const id = await safe(() => api.startChat(p.id)); closeModal(); if (id) go('#/chats/' + id) })
  },
  editProfile: () => openProfileEditor(),
  async hideOnboard() { await safe(() => api.updateProfile({ onboarded_at: new Date().toISOString() })); S.me.onboarded_at = new Date().toISOString(); $('#onb') && ($('#onb').innerHTML = '') },
  tour: () => openTour(),
  appearance: () => openAppearance(),
  obShow(el) { $$('.ob-step.done').forEach(x => x.classList.toggle('hidden')); el.lastChild.textContent = el.lastChild.textContent.endsWith('show') ? el.lastChild.textContent.replace('show', 'hide') : el.lastChild.textContent.replace('hide', 'show') },
  meMenu(el) {
    const m = menuAt(el, `<a class="me" href="#/u/${S.me.id}">${avatar(S.me, 48)}<span><b>${esc(S.me.full_name)}</b><span class="small muted">See your profile</span></span></a><div class="sep"></div>
      <button data-m="edit">${icon('edit')}Edit profile</button><a href="#/saved">${icon('bookmark')}Saved</a>${isAdmin() ? `<a href="#/admin">${icon('shield')}Admin centre</a>` : ''}
      <button data-m="guide">${icon('book')}Community guidelines</button><button data-m="theme">${icon('settings')}Appearance</button><button data-m="tour">${icon('info')}Take the tour</button><a href="#/guides">${icon('book')}Help and guides</a><div class="sep"></div><button data-m="out">${icon('logout')}Sign out</button>`)
    m.onclick = async (e) => { const b = e.target.closest('[data-m],a'); if (!b) return; closeFloating()
      if (b.dataset.m === 'edit') openProfileEditor()
      if (b.dataset.m === 'guide') A.guidelines(null, { preventDefault() {} })
      if (b.dataset.m === 'tour') openTour()
      if (b.dataset.m === 'theme') openAppearance()
      if (b.dataset.m === 'out') { await api.signOut(); S.me = null; location.hash = '#/'; renderAuth() } }
  },
  async notifPanel(el) {
    if ($('.panel')) { closeFloating(); return }
    closeFloating()
    const pnl = document.createElement('div'); pnl.className = 'panel'; pnl.innerHTML = `<div class="hd"><h3>Notifications</h3><a class="small" href="#/notifications" style="color:var(--teal-3);font-weight:600">See all</a></div><div class="muted small" style="padding:10px">Loading…</div>`
    document.body.appendChild(pnl)
    const list = await api.notifications()
    pnl.innerHTML = `<div class="hd"><h3>Notifications</h3><span><button class="small" data-a="readAll" style="color:var(--teal-3);font-weight:600;margin-right:12px">Mark all read</button><a class="small" href="#/notifications" style="color:var(--teal-3);font-weight:600">See all</a></span></div>${notifList(list.slice(0, 15))}`
  },
  async openNotif(el) { api.readNotifications([el.dataset.id]).then(refreshCounts); closeFloating() },
  async readAll() { await safe(() => api.readNotifications()); await refreshCounts(); if (S.route.page === 'notifications') route(); else closeFloating() },
  guidelines(el, ev) { ev?.preventDefault?.(); const o = modal(`<div class="hd"><span style="width:38px"></span><h2>Community guidelines</h2><button class="icon-btn" data-close>${icon('x')}</button></div><div class="bd"><p style="white-space:pre-wrap;font-size:15px;margin:0">${esc(S.settings.community_guidelines || '')}</p></div><div class="ft"><button class="btn btn-primary" data-close>Got it</button></div>`); $$('[data-close]', o).forEach(b => b.onclick = closeModal) },
  async userStatus(el) { await safe(() => api.updateProfile({ status: el.dataset.s }, el.dataset.u), 'Approved'); route() },
  async approveAll() { const users = (await api.allUsers()).filter(u => u.status === 'pending'); for (const u of users) await safe(() => api.updateProfile({ status: 'active' }, u.id)); toast(`${users.length} approved`); route() },
  async resolve(el) { const r = S.reports.find(x => x.id === el.dataset.id); await safe(() => api.resolveReport(r, el.dataset.x), el.dataset.x === 'hide' ? 'Content hidden' : 'Report dismissed'); route() },
  async saveGuide() { const v = $('#guide').value.trim(); await safe(() => api.setSetting('community_guidelines', v), 'Guidelines saved'); S.settings.community_guidelines = v },
}
function openReport(postId, commentId) {
  const reasons = ['Bullying or harassment', 'Inappropriate or offensive', 'Personal information shared', 'Assessment answers or cheating', 'Spam or off topic', 'Something else']
  const o = modal(`<div class="hd"><span style="width:38px"></span><h2>Report ${commentId ? 'comment' : 'post'}</h2><button class="icon-btn" data-close>${icon('x')}</button></div>
    <div class="bd"><p class="muted" style="margin-top:0">Only CHT admins see reports. The person will not know who reported them.</p>${reasons.map((r, i) => `<label class="check" style="margin-bottom:10px"><input type="radio" name="rr" value="${r}" ${i === 0 ? 'checked' : ''}> ${r}</label>`).join('')}</div>
    <div class="ft"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="rs">Send report</button></div>`)
  $$('[data-close]', o).forEach(b => b.onclick = closeModal)
  $('#rs', o).onclick = async () => { await safe(() => api.report(postId, commentId, $('input[name=rr]:checked', o).value), 'Report sent. Thank you.'); closeModal() }
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]')
  if (!el) { if (!e.target.closest('.menu,.panel')) closeFloating(); return }
  const fn = A[el.dataset.a]; if (!fn) return
  if (el.tagName === 'BUTTON' || el.dataset.a !== 'openNotif') { if (el.tagName !== 'A') e.preventDefault() }
  fn(el, e)
})
document.addEventListener('change', async (e) => {
  const el = e.target.closest('[data-a-change]'); if (!el) return
  if (el.dataset.aChange === 'userRole') await safe(() => api.updateProfile({ role: el.value }, el.dataset.u), 'Role updated')
  if (el.dataset.aChange === 'userStatusSel') await safe(() => api.updateProfile({ status: el.value }, el.dataset.u), 'Status updated')
})
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('.c-input'); if (!f) return
  e.preventDefault(); const inp = f.querySelector('input'); const v = inp.value.trim(); if (!v) return
  inp.disabled = true
  await safe(() => api.addComment(f.dataset.post, encodeMentions(inp, v), f.dataset.parent || null))
  S.openComments.add(f.dataset.post); refreshPost(f.dataset.post)
})
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeFloating(); closeModal(); $('.lightbox')?.remove() } })


// ------------------------------------------------------------------ video and live
function parseVideo(url) {
  if (!url) return null
  let m
  if ((m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/))) return { kind: 'youtube', id: m[1], embed: `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1&rel=0&modestbranding=1&playsinline=1`, thumb: `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg`, label: 'YouTube' }
  if ((m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/))) return { kind: 'vimeo', id: m[1], embed: `https://player.vimeo.com/video/${m[1]}?autoplay=1`, label: 'Vimeo' }
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return { kind: 'file', src: url, label: 'Video' }
  if (/teams\.microsoft\.com|teams\.live\.com/.test(url)) return { kind: 'teams', url, label: 'Microsoft Teams' }
  if (/sharepoint\.com|microsoftstream\.com/.test(url)) return { kind: 'stream', url, label: 'Microsoft Stream' }
  return null
}
const firstUrl = (s) => (String(s || '').match(/https?:\/\/[^\s<]+/) || [])[0]
function videoHTML(v, { title = '', live = false } = {}) {
  if (!v) return ''
  if (v.kind === 'teams' || v.kind === 'stream') return `<div class="vid ext"><div class="vid-center"><span class="ext-ico">${icon(v.kind === 'teams' ? 'users' : 'video')}</span><b>${v.kind === 'teams' ? (live ? 'This live is running in Microsoft Teams' : 'Microsoft Teams meeting') : 'Video in Microsoft Stream'}</b><span class="small">${v.kind === 'teams' ? 'Opens in Teams with your CHT account.' : 'Opens in Stream with your CHT account.'}</span><a class="btn btn-light" href="${esc(v.url)}" target="_blank" rel="noopener">${v.kind === 'teams' ? 'Join in Teams' : 'Open video'}</a></div></div>`
  if (v.kind === 'file') return `<div class="vid"><video src="${esc(v.src)}" controls preload="metadata" playsinline></video></div>`
  return `<div class="vid" data-a="playVideo" data-embed="${esc(v.embed)}" role="button" aria-label="Play ${esc(title || 'video')}">${v.thumb ? `<img class="poster" src="${esc(v.thumb)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<div class="shade"></div><span class="play">${icon('play')}</span>
    <div class="vid-bar"><span class="src">${v.kind === 'youtube' ? '<svg viewBox="0 0 28 20" width="22" height="16"><rect width="28" height="20" rx="5" fill="#ff0033"/><path d="M11 5.5v9l8-4.5z" fill="#fff"/></svg>' : icon('video')} ${v.label}</span>${title ? `<span class="ttl">${esc(title)}</span>` : ''}</div></div>`
}
function liveHTML(p) {
  const st = p.live_status || 'live'
  const v = parseVideo(p.link_url)
  const host = p.author_id === S.me.id || isAdmin()
  const [title, ...rest] = p.body.split('\n')
  const desc = rest.join('\n').trim()
  let stage
  if (st === 'scheduled') {
    const d = new Date(p.event_start || p.created_at); const going = p.rsvps.find(r => r.user_id === S.me.id)?.status === 'going'
    const n = p.rsvps.filter(r => r.status === 'going').length
    stage = `<div class="vid live-sched"><div class="vid-center"><span class="live-pill sched">${icon('clock')} Upcoming live</span><b class="lt">${esc(title)}</b>
      <span class="when">${DAYS[d.getDay()]} ${fmtDate(d)} at ${fmtTime(d)}</span><span class="cd" data-start="${d.toISOString()}"></span>
      <button class="btn ${going ? 'btn-light on' : 'btn-light'}" data-a="rsvp" data-id="${p.id}" data-s="${going ? 'no' : 'going'}">${going ? icon('check') + 'Reminder set' : icon('bell') + 'Remind me'}</button><span class="small">${n} interested</span></div></div>`
  } else {
    stage = `<div class="live-stage">${v ? videoHTML(v, { title, live: true }) : '<div class="vid ext"><div class="vid-center"><b>No stream link yet</b></div></div>'}
      <div class="live-top"><span class="live-pill ${st === 'live' ? 'on' : 'replay'}">${st === 'live' ? '<i></i>LIVE' : icon('play') + 'Replay'}</span>${st === 'live' ? `<span class="watch">${icon('eye')} ${p.views} watching</span>` : `<span class="watch">${p.views} views</span>`}</div></div>`
  }
  const ctl = host ? (st === 'scheduled' ? `<button class="btn btn-sm btn-live" data-a="liveStatus" data-id="${p.id}" data-s="live">${icon('live')} Go live now</button>` : st === 'live' ? `<button class="btn btn-sm btn-danger" data-a="liveStatus" data-id="${p.id}" data-s="ended">End live</button>` : '') : ''
  return `<div class="live-wrap">${stage}<div class="live-info"><div class="li-t"><b>${linkify(title)}</b>${desc ? `<p>${linkify(desc)}</p>` : ''}</div>${ctl}${st === 'live' && S.route.page !== 'post' ? `<a class="btn btn-sm btn-ghost" href="#/post/${p.id}">${icon('video')} Theatre view</a>` : ''}</div></div>`
}
function tickCountdowns() {
  $$('.cd[data-start]').forEach(el => {
    const ms = new Date(el.dataset.start) - Date.now()
    if (ms <= 0) { el.textContent = 'Starting soon'; return }
    const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3)
    el.innerHTML = (d ? `<span><b>${d}</b>days</span>` : '') + `<span><b>${pad(h)}</b>hrs</span><span><b>${pad(m)}</b>mins</span><span><b>${pad(s)}</b>secs</span>`
  })
}
setInterval(tickCountdowns, 1000)

// ------------------------------------------------------------------ reactions: fly-up, long press
function popEmoji(el, e) {
  if (!e) return
  const r = el.getBoundingClientRect(); const f = document.createElement('div'); f.className = 'rx-fly'; f.innerHTML = fluent(e, 'emj')
  f.style.left = (r.left + r.width / 2 - 18) + 'px'; f.style.top = (r.top - 10) + 'px'; document.body.appendChild(f); setTimeout(() => f.remove(), 900)
}
let pressTimer = null
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.rx-btn, .rx-wrap.mini > button'); if (!b) { if (!e.target.closest('.rx-pick')) $$('.rx-wrap.open').forEach(w => w.classList.remove('open')); return }
  pressTimer = setTimeout(() => { S.longPressed = true; $$('.rx-wrap.open').forEach(w => w.classList.remove('open')); b.closest('.rx-wrap').classList.add('open'); navigator.vibrate?.(15) }, 420)
})
;['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => document.addEventListener(ev, () => clearTimeout(pressTimer), true))
document.addEventListener('contextmenu', (e) => { if (e.target.closest('.rx-btn, .rx-wrap.mini')) e.preventDefault() })

// ------------------------------------------------------------------ @mentions
let mentionPop = null
function closeMention() { mentionPop?.remove(); mentionPop = null }
document.addEventListener('input', async (e) => {
  const el = e.target; if (!el.matches?.('.mentionable')) return
  const before = el.value.slice(0, el.selectionStart)
  const m = before.match(/(^|\s)@([A-Za-z'][\w'-]{0,30}(?: [A-Za-z'-]{0,20})?)$/)
  if (!m) return closeMention()
  const q = m[2]; const ppl = (await api.people({ q })).filter(p => p.id !== S.me.id).slice(0, 6)
  closeMention(); if (!ppl.length) return
  mentionPop = document.createElement('div'); mentionPop.className = 'mention-pop'
  mentionPop.innerHTML = ppl.map((p, i) => `<button type="button" data-id="${p.id}" class="${i ? '' : 'on'}">${avatar(p, 32)}<span><b>${esc(p.full_name)}</b><br><span class="small muted">${esc(subline(p))}</span></span></button>`).join('')
  document.body.appendChild(mentionPop)
  const r = el.getBoundingClientRect(); mentionPop.style.left = r.left + 'px'; mentionPop.style.top = (r.bottom + 4 + (el.tagName === 'TEXTAREA' ? -Math.max(0, r.height - 60) : 0)) + 'px'; mentionPop.style.width = Math.min(320, r.width) + 'px'
  mentionPop.querySelectorAll('button').forEach(b => b.onmousedown = (ev) => {
    ev.preventDefault(); const p = ppl.find(x => x.id === b.dataset.id)
    const start = el.selectionStart - q.length - 1
    el.value = el.value.slice(0, start) + '@' + p.full_name + ' ' + el.value.slice(el.selectionStart)
    el._mentions = { ...(el._mentions || {}), [p.full_name]: p.id }
    el.selectionStart = el.selectionEnd = start + p.full_name.length + 2; el.focus(); closeMention()
  })
})
document.addEventListener('keydown', (e) => {
  if (!mentionPop) return
  const items = [...mentionPop.querySelectorAll('button')]; const i = items.findIndex(b => b.classList.contains('on'))
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[i]?.classList.remove('on'); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].classList.add('on') }
  if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); items[i]?.dispatchEvent(new MouseEvent('mousedown')) }
  if (e.key === 'Escape') closeMention()
}, true)
document.addEventListener('focusout', (e) => { if (e.target.matches?.('.mentionable')) setTimeout(closeMention, 150) })
function encodeMentions(el, text) {
  const map = el?._mentions || {}
  Object.keys(map).sort((a, b) => b.length - a.length).forEach(n => { text = text.split('@' + n).join(`@[${n}](${map[n]})`) })
  return text
}

// ------------------------------------------------------------------ onboarding (Workplace new user guide style)
function onboardingSteps(act) {
  const groups = myGroups()
  return [
    { e: 'image', t: 'Add a profile photo', d: 'Help people put a face to your name.', done: !!S.me.avatar_url, a: 'editProfile', b: 'Add photo' },
    { e: 'people', t: 'Fill in your profile', d: S.me.role === 'learner' ? 'Add your course and a line about you.' : 'Add your role, team and a line about you.', done: !!((S.me.role === 'learner' ? S.me.course : S.me.job_title) && S.me.bio), a: 'editProfile', b: 'Edit profile' },
    { e: 'groups', t: S.me.role === 'learner' ? 'Join your course group' : 'Join your team and course groups', d: 'Groups are where the conversations happen.', done: groups.some(g => ['class', 'team'].includes(g.kind) && g.auto_join !== 'everyone' && g.auto_join !== 'learners'), href: '#/groups', b: 'Browse groups' },
    { e: 'megaphone', t: 'Read the welcome announcement', d: 'Tap "I have read this" so we know it reached you.', done: act.acks > 0, href: '#/', b: 'Find it' },
    { e: 'like', t: 'React to a post', d: 'Hold the Like button to pick from 30 reactions.', done: act.reactions > 0, href: '#/', b: 'Go to feed' },
    { e: 'comment', t: 'Say hello', d: 'Introduce yourself in CHT Community or comment on a post.', done: act.posts + act.comments > 0, a: 'compose', b: 'Write a post' },
    { e: 'award', t: 'Give your first shout-out', d: 'Recognise someone who made your day.', done: act.shoutouts > 0, a: 'compose', type: 'shoutout', b: 'Give a shout-out' },
  ]
}
async function getStartedCard() {
  if (S.me.onboarded_at) return ''
  const act = await api.activity().catch(() => ({ posts: 0, comments: 0, reactions: 0, shoutouts: 0, acks: 0 }))
  const steps = onboardingSteps(act); const done = steps.filter(s => s.done).length
  if (done === steps.length) { api.updateProfile({ onboarded_at: new Date().toISOString() }).catch(() => {}); return '' }
  const pc = Math.round(done / steps.length * 100)
  return `<div class="card onboard"><div class="ob-h"><div class="ob-ring" style="--p:${pc}"><span>${done}/${steps.length}</span></div><div style="flex:1"><h3>Get started with CHT Connect</h3><p>${done ? 'Nice work. A few more steps and you are all set.' : 'Seven quick steps to set yourself up.'}</p></div>
    <button class="icon-btn" data-a="hideOnboard" aria-label="Hide" title="Hide">${icon('x')}</button></div>
    <div class="ob-list">${[...steps.filter(s => !s.done), ...steps.filter(s => s.done)].map((s, i) => `<div class="ob-step ${s.done ? 'done hidden' : ''}"><span class="ob-e">${icon(s.e)}</span><span class="t"><b>${s.t}</b><span>${s.d}</span></span>
      ${s.done ? `<span class="ob-tick">${icon('check')}</span>` : s.href ? `<a class="btn btn-sm btn-outline" href="${s.href}">${s.b}</a>` : `<button class="btn btn-sm btn-outline" data-a="${s.a}" ${s.type ? `data-type="${s.type}"` : ''}>${s.b}</button>`}</div>`).join('')}</div>
    <div class="ob-f">${done ? `<button data-a="obShow" style="color:var(--teal-3);font-weight:600;margin-right:16px">${icon('check', 'style="width:14px;height:14px;vertical-align:-2px"')} ${done} done, show</button>` : ''}<a href="#/guides">${icon('book', 'style="width:15px;height:15px;vertical-align:-3px"')} Read the CHT Connect guide</a></div></div>`
}
// Tour illustrations: CHT line art on deep teal (white strokes, small mint accents)
const L = 'stroke="#f0fffe" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"'
const F = 'fill="rgba(240,255,254,.07)"'
const card = (x, y, w, h, o = 1) => `<g opacity="${o}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" ${F} ${L}/><circle cx="${x + 26}" cy="${y + 26}" r="11" ${L}/><path d="M${x + 46} ${y + 21}h${w * .38}M${x + 46} ${y + 32}h${w * .24}" ${L} opacity=".6"/><path d="M${x + 16} ${y + 54}h${w - 32}M${x + 16} ${y + 66}h${w * .6}" ${L} opacity=".45"/></g>`
const head = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="0" cy="-10" r="11" ${F} ${L}/><path d="M-20 22a20 20 0 0 1 40 0" ${L}/></g>`
const spark = (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-9C1-3 3-1 9 0 3 1 1 3 0 9-1 3-3 1-9 0-3-1-1-3 0-9Z" fill="#5efcdb" opacity=".9"/>`
const TOUR_ART = [
  `<svg viewBox="0 0 520 230" class="tour-svg">
    ${card(118, 64, 210, 96, .35)}${card(148, 44, 220, 100, .6)}
    <g class="fl1">${card(178, 22, 230, 110)}</g>
    <g class="fl2"><circle cx="404" cy="150" r="24" fill="#f0fffe"/><path d="M394 151v10h-4v-10zM398 161l3.5-11a3 3 0 0 1 5 1l-1 5h6a2.5 2.5 0 0 1 2.4 3l-1.6 6a2.5 2.5 0 0 1-2.4 1.8H398" stroke="#072b31" stroke-width="2.2" fill="none" stroke-linejoin="round"/></g>
    <g class="fl3"><circle cx="150" cy="168" r="18" fill="rgba(240,255,254,.12)" ${L}/><path d="M150 176s-8-5-8-10a4.2 4.2 0 0 1 8-2 4.2 4.2 0 0 1 8 2c0 5-8 10-8 10Z" fill="#5efcdb"/></g>
    ${spark(444, 60)}${spark(100, 92, .7)}${spark(380, 200, .6)}
  </svg>`,
  `<svg viewBox="0 0 520 230" class="tour-svg">
    <path d="M260 115 168 60M260 115 352 60M260 115 260 196" stroke="#f0fffe" stroke-width="1.5" stroke-dasharray="3 6" opacity=".45"/>
    <g class="fl1"><circle cx="260" cy="115" r="58" ${F} ${L}/>${head(238, 118, .9)}${head(282, 118, .9)}${head(260, 104, 1.05)}</g>
    <g class="fl2"><circle cx="160" cy="56" r="30" fill="rgba(240,255,254,.1)" ${L}/><path d="M148 66h24M150 66v-10a8 8 0 0 1-2-15 9 9 0 0 1 16-3 8 8 0 0 1 6 15v13" ${L}/></g>
    <g class="fl3"><circle cx="360" cy="56" r="30" fill="rgba(240,255,254,.1)" ${L}/><path d="M346 44h28l-14 16zM360 60v14M352 74h16M366 40l6-8" ${L}/><circle cx="356" cy="48" r="2.5" fill="#5efcdb"/></g>
    <g class="fl1"><circle cx="260" cy="200" r="24" fill="rgba(240,255,254,.1)" ${L}/><path d="M250 192h16v10a8 8 0 0 1-16 0zM266 195h3a3.5 3.5 0 0 1 0 7h-3" ${L}/></g>
    ${spark(420, 150, .8)}${spark(96, 140, .6)}
  </svg>`,
  `<svg viewBox="0 0 520 230" class="tour-svg">
    <g class="fl1"><rect x="120" y="44" width="270" height="146" rx="16" ${F} ${L}/>
    <path d="M140 66h22" stroke="#5efcdb" stroke-width="3" stroke-linecap="round"/>
    <circle cx="158" cy="102" r="16" ${L}/><path d="M184 96h90M184 109h60" ${L} opacity=".65"/>
    <path d="M146 146h188M146 160h188M146 174h130" ${L} opacity=".45"/></g>
    <g class="fl2"><path d="M362 108l-10 34 18-8 10 16 6-36" fill="rgba(240,255,254,.12)" ${L}/>
    <circle cx="376" cy="78" r="36" fill="#f0fffe"/><circle cx="376" cy="78" r="28" fill="none" stroke="#072b31" stroke-width="1.5" opacity=".35"/>
    <path d="m376 62 4.7 9.6 10.6 1.5-7.7 7.5 1.8 10.5-9.4-5-9.4 5 1.8-10.5-7.7-7.5 10.6-1.5z" fill="#072b31"/></g>
    ${spark(436, 40)}${spark(312, 30, .6)}${spark(100, 120, .8)}${spark(450, 170, .5)}
  </svg>`,
  `<svg viewBox="0 0 520 230" class="tour-svg">
    <g opacity=".9"><rect x="110" y="40" width="300" height="160" rx="16" ${F} ${L}/>
    <circle cx="136" cy="66" r="11" ${L}/><path d="M156 61h90M156 72h56" ${L} opacity=".6"/>
    <path d="M128 98h262M128 110h200" ${L} opacity=".45"/>
    <path d="M110 170h300" stroke="#f0fffe" stroke-width="1.5" opacity=".25"/>
    <path d="M150 186h40M240 186h40M330 186h40" ${L} opacity=".5"/></g>
    <g class="fl3"><path d="M392 52h70a12 12 0 0 1 12 12v24a12 12 0 0 1-12 12h-42l-14 12v-12h-14a12 12 0 0 1-12-12V64a12 12 0 0 1 12-12z" fill="rgba(240,255,254,.12)" ${L}/><path d="M402 70h52M402 82h30" ${L} opacity=".7"/></g>
  </svg>`,
]
const TOUR = [
  { t: 'Welcome to CHT Connect', d: 'Our place for news, shout-outs and conversation. Staff and learners, all in one spot.' },
  { t: 'Groups are the building blocks', d: 'Join the group for your course or team. That is where your trainers and classmates post, share and ask questions.' },
  { t: 'Celebrate each other', d: 'Give a shout-out when someone goes above and beyond. They get a badge and everyone gets to see it.' },
  { t: 'React, comment and chat', d: 'Hold the Like button for 30 reactions, add emoji anywhere you type, and @mention people to bring them in.' },
]
function openTour() {
  let i = 0
  const o = modal(`<div class="tour"><div class="tour-art"></div><div class="tour-b"><h2></h2><p></p><div class="tour-dots"></div>
    <div class="tour-f"><button class="btn btn-ghost" id="tSkip">Skip</button><span style="flex:1"></span><button class="btn btn-ghost" id="tBack">Back</button><button class="btn btn-primary" id="tNext">Next</button></div></div></div>`, 'tour-modal')
  const draw = () => {
    const s = TOUR[i]
    $('.tour-art', o).innerHTML = TOUR_ART[i] + (i === 3 ? `<div class="tour-rx">${REACTIONS.slice(0, 6).map((r, j) => `<span style="animation-delay:${200 + j * 70}ms">${fluent(r.e, 'emj')}</span>`).join('')}</div>` : '')
    $('h2', o).textContent = s.t; $('p', o).textContent = s.d
    $('.tour-dots', o).innerHTML = TOUR.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')
    $('#tBack', o).style.visibility = i ? 'visible' : 'hidden'; $('#tNext', o).textContent = i === TOUR.length - 1 ? 'Get started' : 'Next'
  }
  const done = () => { try { localStorage.setItem('cht-connect-tour-' + S.me.id, '1') } catch { } closeModal() }
  $('#tNext', o).onclick = () => { if (i < TOUR.length - 1) { i++; draw() } else done() }
  $('#tBack', o).onclick = () => { if (i) { i--; draw() } }
  $('#tSkip', o).onclick = done
  draw()
}

// ------------------------------------------------------------------ guides (Workplace resource centre style)
const GUIDES = [
  { id: 'new', e: 'book', t: 'New user guide', d: 'Six steps to get set up and start using CHT Connect.', steps: [
    ['lock', 'Activate your account', 'Sign up with your CHT email (staff) or the email you enrolled with (learners). Confirm the email we send, then sign in. Learner accounts are approved by the CHT team, usually within one business day.'],
    ['people', 'Set up your profile', 'Add a photo, your role or course, your campus and a line about you. It helps people find the right person to ask.'],
    ['groups', 'Join your groups', 'You are added to CHT Announcements and CHT Community automatically. Then join the group for your course or team. Search first before creating a new group.'],
    ['edit', 'Post, react and comment', 'Use the composer at the top of Home or inside a group. Hold Like for 30 reactions, tap the smiley to add emoji, type @ to mention someone and # to tag a topic.'],
    ['chat', 'Chat', 'Message staff directly from their profile or the Chats page. Learners can message CHT staff, and talk with classmates in their course group.'],
    ['bell', 'Stay on top of notifications', 'The bell shows comments, reactions, mentions, shout-outs and announcements. Announcements that need a read receipt stay pinned until you confirm them.'],
  ] },
  { id: 'admin', e: 'settings', t: 'Group admin guide', d: 'Run a group people want to be part of.', steps: [
    ['edit', 'Set it up properly', 'Give the group a clear name, a one line description, a colour and a cover photo. Choose open, closed or secret, and whether everyone or only admins can post.'],
    ['pin', 'Pin what matters', 'Pin the welcome post, timetables or key links so they sit at the top of the group.'],
    ['check', 'Approve requests quickly', 'Closed groups send join requests to the Members tab. Approve or decline within a day so people are not left waiting.'],
    ['question', 'Use questions', 'Encourage learners to post as a Question. Mark the best answer so the next person can find it.'],
    ['shield', 'Keep it safe', 'Remove posts that break the community guidelines and report anything serious to an admin.'],
  ] },
  { id: 'staff', e: 'megaphone', t: 'Staff guide to great posts', d: 'Announcements, shout-outs and posts that land.', steps: [
    ['megaphone', 'Announcements', 'Use an announcement for must-read news. Ask for a read receipt when you need to know it reached everyone, then check Who has seen it.'],
    ['award', 'Shout-outs', 'Recognise staff and learners often and be specific about what they did. Pick the badge that fits.'],
    ['calendar', 'Events', 'Create an event for graduations, training and catch-ups so people can RSVP.'],
    ['poll', 'Polls', 'Use a quick poll to get a decision or a read on the room.'],
    ['lock', 'Staff only', 'Choose Staff only in the audience menu for anything learners should not see, or post in Staff Lounge.'],
  ] },
]
async function pageGuides(main) {
  const g = GUIDES.find(x => x.id === S.route.id)
  if (!g) {
    main.innerHTML = `<div class="feed"><div class="guide-hero"><div class="lab"><span class="bar"></span>Resource centre</div><h1>Get the most out of CHT Connect</h1><p>Short guides for learners, staff and group admins.</p><div class="hero-art">${TOUR_ART[1]}</div></div>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(190px,1fr))">${GUIDES.map(x => `<a class="card guide-card-l" href="#/guides/${x.id}"><span class="gi">${icon(x.e)}</span><h4>${x.t}</h4><p>${x.d}</p><span class="go">Read guide ${icon('chevronL', 'style="transform:rotate(180deg);width:14px;height:14px"')}</span></a>`).join('')}</div></div>`
    return
  }
  main.innerHTML = `<div class="feed"><a href="#/guides" class="small" style="color:var(--teal-3);font-weight:600">${icon('chevronL', 'style="width:14px;height:14px;vertical-align:-2px"')} All guides</a>
    <div class="guide-hero sm"><span class="gi lg">${icon(g.e)}</span><div><h1>${g.t}</h1><p>${g.d}</p></div></div>
    ${g.steps.map((s, i) => `<div class="card guide-step"><span class="num">${i + 1}</span><span class="ge">${icon(s[0])}</span><div><h3>${s[1]}</h3><p>${s[2]}</p></div></div>`).join('')}</div>`
}

// ------------------------------------------------------------------ themes
const THEMES = [
  { k: 'teal', n: 'CHT Teal', d: 'The house look. Deep teal, clean white cards.', c: ['#072b31', '#f4f6f7', '#ffffff', '#5efcdb'] },
  { k: 'hospitality', n: 'Hospitality', d: 'Warm linen, forest green, saffron and serif headings.', c: ['#23382f', '#f6f1ea', '#fffdf9', '#e3a13b'] },
  { k: 'fresh', n: 'Fresh', d: 'Bright and modern with a gradient header and coral highlights.', c: ['#0f6a74', '#eef3f6', '#ffffff', '#ff7a59'] },
  { k: 'viva', n: 'Microsoft 365', d: 'Feels like Viva Engage and Teams. Indigo, crisp and familiar.', c: ['#5b5fc7', '#f5f5f5', '#ffffff', '#7f85f5'] },
  { k: 'midnight', n: 'Midnight', d: 'Dark mode. Easy on the eyes at night.', c: ['#0c1316', '#131d21', '#22323a', '#2fae9b'] },
]
function applyTheme(t) {
  if (!t || t === 'teal') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = (THEMES.find(x => x.k === t) || THEMES[0]).c[0]
}
const myTheme = () => { try { return localStorage.getItem('cht-connect-theme') } catch { return null } }
function openAppearance() {
  const cur = document.documentElement.dataset.theme || 'teal'
  const o = modal(`<div class="hd"><span style="width:38px"></span><h2>Appearance</h2><button class="icon-btn" data-close>${icon('x')}</button></div>
    <div class="bd"><div class="theme-grid">${THEMES.map(t => `<button class="theme-card ${t.k === cur ? 'on' : ''}" data-t="${t.k}">
      <span class="tp" style="background:${t.c[1]}"><span class="tp-top" style="background:${t.k === 'fresh' ? 'linear-gradient(90deg,#072b31,#1b8a8f)' : t.k === 'viva' ? '#ebebeb' : t.k === 'midnight' ? '#0f181b' : '#fff'}"></span><span class="tp-side"><i style="background:${t.c[3]}"></i><i></i><i></i></span><span class="tp-card" style="background:${t.c[2]}"><b style="background:${t.c[0]}"></b><i></i><i></i></span><span class="tp-card sm" style="background:${t.c[0]}"></span></span>
      <span class="tn"><b>${t.n}</b><span>${t.d}</span></span>${t.k === cur ? `<span class="tick">${icon('check')}</span>` : ''}</button>`).join('')}</div>
      <p class="small muted" style="margin:14px 0 0">Your choice is saved on this device. ${isAdmin() ? `Admins can also set the default look for everyone.` : ''} Current default: <b>${(THEMES.find(x => x.k === (S.settings.theme || 'teal')) || THEMES[0]).n}</b>.</p></div>
    <div class="ft">${isAdmin() ? `<button class="btn btn-outline" id="thDefault" style="margin-right:auto">${icon('users')} Make this the default for everyone</button>` : ''}<button class="btn btn-primary" data-close>Done</button></div>`)
  $$('[data-close]', o).forEach(b => b.onclick = closeModal)
  $$('.theme-card', o).forEach(b => b.onclick = () => { applyTheme(b.dataset.t); try { localStorage.setItem('cht-connect-theme', b.dataset.t) } catch { } $$('.theme-card', o).forEach(x => { x.classList.toggle('on', x === b); x.querySelector('.tick')?.remove() }); b.insertAdjacentHTML('beforeend', `<span class="tick">${icon('check')}</span>`) })
  $('#thDefault', o) && ($('#thDefault', o).onclick = async () => { const t = document.documentElement.dataset.theme || 'teal'; await safe(() => api.setSetting('theme', t), 'Default look set for everyone'); S.settings.theme = t })
}

// ------------------------------------------------------------------ boot
async function loadGroups() { S.groups = await api.groups().catch(() => []) }
async function refreshCounts() {
  const [n, c] = await Promise.all([api.notifications().catch(() => []), api.chats().catch(() => [])])
  S.notifUnread = n.filter(x => !x.read_at).length
  S.chatUnread = c.reduce((s, x) => s + (x.unread || 0), 0)
  if (S.me?.status === 'active' && $('#top')) {
    const r = S.route
    $$('.topright .icon-btn .dot, .topnav .dot, .bottom-nav .dot, .nav .dot').forEach(d => d.remove())
    if (S.notifUnread) { $('.topright [data-a=notifPanel]')?.insertAdjacentHTML('beforeend', `<span class="dot">${S.notifUnread > 99 ? '99+' : S.notifUnread}</span>`); $('.bottom-nav a[href="#/notifications"]')?.insertAdjacentHTML('beforeend', `<span class="dot">${S.notifUnread}</span>`); $('.nav a[href="#/notifications"]')?.insertAdjacentHTML('beforeend', `<span class="dot count">${S.notifUnread}</span>`) }
    if (S.chatUnread) { $$('a[href="#/chats"]').forEach(a => a.insertAdjacentHTML('beforeend', a.closest('.nav') ? `<span class="dot count">${S.chatUnread}</span>` : `<span class="dot">${S.chatUnread}</span>`)) }
    document.title = (S.notifUnread + S.chatUnread ? `(${S.notifUnread + S.chatUnread}) ` : '') + 'CHT Connect'
  }
}
async function boot() {
  S.openComments.clear(); S.posts.clear()
  try { S.me = await api.session() } catch (e) { console.error(e); S.me = null }
  if (!S.me) return route()
  if (S.me.status !== 'active') return route()
  ;[S.settings] = await Promise.all([api.settings().catch(() => ({})), loadGroups(), loadEmoji()])
  if (!new URLSearchParams(location.search).get('theme')) applyTheme(myTheme() || S.settings.theme || 'teal')
  await refreshCounts()
  api.live({
    onNotification: (n) => { refreshCounts(); if (n.type === 'shoutout') toast('You got a shout-out! 🎉') },
    onComment: (c) => { if (S.openComments.has(c.post_id) && $('#cm-' + c.post_id)) loadComments(c.post_id) },
    onMessage: (m) => { if (S.route.page === 'chats' && m.chat_id === S.chatId) { renderMessages(); api.readChat(m.chat_id) } else refreshCounts(); if (S.route.page === 'chats' && !S.route.id) route() },
  })
  route()
  let seen = false; try { seen = !!localStorage.getItem('cht-connect-tour-' + S.me.id) } catch { }
  if (!S.me.onboarded_at && !seen && !new URLSearchParams(location.search).has('notour')) setTimeout(openTour, 600)
}
window.addEventListener('hashchange', route)
api.onAuth((ev) => { if (ev === 'PASSWORD_RECOVERY') { location.hash = '#/reset'; renderReset() } else if (ev === 'SIGNED_IN' && !S.me) boot() })
boot()
