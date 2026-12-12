// CHT Connect v1.0 : app
import { icon } from './icons.js'
import { createApi } from './data.js'
import { LiveHost, LiveViewer } from './live.js'
import { fluent, emojify, onlyEmoji, REACTIONS, rx, openEmojiPicker, insertAtCursor, loadEmoji } from './emoji.js'

const CFG = window.CHT_CONNECT_CONFIG || {}
const LOGO = CFG.LOGO_URL || 'https://cht.edu.au/wp-content/uploads/2022/04/cht_logo_web_land.svg'
const LOGO_MARK = CFG.LOGO_MARK_URL || 'https://cht.edu.au/wp-content/uploads/2022/04/cht_logomark_webb.png'
const LOGO_WHITE = CFG.LOGO_WHITE_URL || 'https://cht.edu.au/wp-content/uploads/2022/04/cht_logo_wht.svg'
const api = createApi()
const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]

const BADGE_COL = {
  above: { fg: '#c2410c', tint: '#ffeadb', card: '#ff9b54' }, team: { fg: '#3f27b8', tint: '#efebff', card: '#a996ff' },
  learner: { fg: '#9a6200', tint: '#fff4dd', card: '#ffb020' }, service: { fg: '#c0362c', tint: '#ffe9e7', card: '#ff8a80' },
  milestone: { fg: '#13683a', tint: '#ddf5e6', card: '#6fd39a' }, welcome: { fg: '#1d5fa8', tint: '#e4eefb', card: '#7cb8ff' },
  trainer: { fg: '#0b6b63', tint: '#ddf5f1', card: '#5efcdb' }, idea: { fg: '#a1287a', tint: '#fbe6f4', card: '#f39ad6' } }
const BADGES = [
  { k: 'above', i: 'rocket', l: 'Above and beyond' }, { k: 'team', i: 'handshake', l: 'Team player' }, { k: 'learner', i: 'star', l: 'Learner star' },
  { k: 'service', i: 'utensils', l: 'Great service' }, { k: 'milestone', i: 'trophy', l: 'Milestone' }, { k: 'welcome', i: 'wave', l: 'Welcome aboard' },
  { k: 'trainer', i: 'cap', l: 'Top trainer' }, { k: 'idea', i: 'bulb', l: 'Bright idea' },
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
  .replace(/@\[([^\]]+)\]\(([\w-]+)\)/g, '<a class="mention" href="/people/$2">@$1</a>')
  .replace(/(^|[\s(])#([A-Za-z][\w-]{1,40})/g, '$1<a class="tag" href="/search?q=%23$2">#$2</a>'), opts)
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

const sparkline = (arr) => { if (!arr || arr.length < 2) return '<svg class="spark" viewBox="0 0 120 32"></svg>'; const mx = Math.max(...arr, 1), mn = Math.min(...arr, 0), w = 120, h = 30
  const pts = arr.map((v, i) => [i * w / (arr.length - 1), h - 2 - (v - mn) / (mx - mn || 1) * (h - 6)])
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
  return `<svg class="spark" viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden="true"><path d="${d} L120 32 L0 32Z" class="sa"/><path d="${d}" class="sl"/><circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="2.5" class="sd"/></svg>` }
const emptyState = (ic, text, btn = '') => `<div class="card empty">${icon(ic)}<h3>${text}</h3>${btn}</div>`

// ------------------------------------------------------------------ routing
const slug = (n) => String(n || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const gh = (g) => g ? `/groups/${slug(g.name) || g.id}` : '/groups'
const findGroup = (x) => S.groups.find(g => g.id === x || slug(g.name) === x)
const ALIAS = { groups: 'g', people: 'u', posts: 'post' }
function parseRoute() {
  const parts = location.pathname.split('/').filter(Boolean).map(decodeURIComponent)
  let page = parts[0] || 'home', id = parts[1], tab = parts[2]
  if (ALIAS[page] && id) { page = ALIAS[page]; if (page === 'g') id = findGroup(id)?.id || id }
  return { page, id, tab, q: new URLSearchParams(location.search) }
}
const STICKY = ['demo', 'notour', 'theme']
function withSticky(path) {
  const cur = new URLSearchParams(location.search); const u = new URL(path, location.origin)
  STICKY.forEach(k => { if (cur.has(k) && !u.searchParams.has(k)) u.searchParams.set(k, cur.get(k)) })
  return u.pathname + (u.search || '')
}
const go = (path) => { const to = withSticky(path); if (location.pathname + location.search !== to) history.pushState({}, '', to); route() }
function upgradeOldLink() {
  const h = location.hash
  if (!h.startsWith('#/')) return
  const m = h.slice(1).replace(/^\/g\//, '/groups/').replace(/^\/u\//, '/people/').replace(/^\/post\//, '/posts/')
  history.replaceState({}, '', withSticky(m))
}
async function route() {
  closeFloating(); closeModal(); stopViewers()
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
  $('#f').onsubmit = async (e) => { e.preventDefault(); await safe(() => api.setPassword(new FormData(e.target).get('p')), 'Password updated'); go('/'); boot() }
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
    ['home', '/', 'home', 'Home'], ['groups', '/groups', 'groups', 'Groups'], ['people', '/people', 'people', 'People'],
    ['events', '/events', 'calendar', 'Events'], ['chats', '/chats', 'chat', 'Chats'],
  ]
  const act = (k) => (r.page === k || (k === 'groups' && r.page === 'g') || (k === 'people' && r.page === 'u')) ? 'active' : ''
  const wide = r.page !== 'home'
  if (!$('#app')) {
    document.body.innerHTML = `<header class="topbar" id="top"></header><div id="app"></div><nav class="bottom-nav" id="bnav"></nav>`
  }
  $('#top').innerHTML = `
    <a class="brand" href="/"><img class="mark" src="${LOGO_MARK}" alt="" onerror="this.remove()"><span class="word"><b>CHT</b> Connect</span></a>
    <nav class="topnav">${nav.map(([k, h, i, l]) => `<a href="${h}" class="${act(k)}" title="${l}" aria-label="${l}">${icon(i)}${k === 'chats' && S.chatUnread ? `<span class="dot">${S.chatUnread}</span>` : ''}${k === 'home' && homeUnseen() ? `<span class="dot new">${homeUnseen() > 99 ? '99+' : homeUnseen()}</span>` : ''}</a>`).join('')}</nav>
    <div class="topright">
      <form class="search" id="searchForm" role="search">${icon('search')}<input id="q" placeholder="Search CHT Connect" value="${esc(r.page === 'search' ? r.q.get('q') || '' : '')}"></form>
      <button class="icon-btn" data-a="notifPanel" aria-label="Notifications">${icon('bell')}${S.notifUnread ? `<span class="dot">${S.notifUnread > 99 ? '99+' : S.notifUnread}</span>` : ''}</button>
      <button class="me-btn" data-a="meMenu" aria-label="Your account">${avatar(S.me, 36)}</button>
    </div>`
  $('#searchForm').onsubmit = (e) => { e.preventDefault(); const q = $('#q').value.trim(); if (q) go('/search?q=' + encodeURIComponent(q)) }
  $('#bnav').innerHTML = [['home', '/', 'home', 'Home'], ['groups', '/groups', 'groups', 'Groups'], ['chats', '/chats', 'chat', 'Chats'], ['notifications', '/notifications', 'bell', 'Alerts'], ['people', '/people', 'people', 'People']]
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
    ${item('home', '/', 'home', 'Home')}
    ${item('notifications', '/notifications', 'bell', 'Notifications', S.notifUnread ? `<span class="dot count">${S.notifUnread}</span>` : '')}
    ${item('chats', '/chats', 'chat', 'Chats', S.chatUnread ? `<span class="dot count">${S.chatUnread}</span>` : '')}
    ${item('groups', '/groups', 'groups', 'Groups')}
    ${item('people', '/people', 'people', 'People')}
    ${item('events', '/events', 'calendar', 'Events')}
    ${item('videos', '/videos', 'video', 'Videos and live')}
    ${item('recognition', '/recognition', 'award', 'Recognition')}
    ${item('saved', '/saved', 'bookmark', 'Saved')}
    ${item('guides', '/guides', 'book', 'Guides')}
    ${isAdmin() ? item('admin', '/admin', 'shield', 'Admin centre') : ''}
    <div class="nav-title">Your groups ${isStaff() || setting('learner_create_groups') ? '<a href="#" data-a="newGroup">+ Create</a>' : ''}</div>
    ${gs.map(g => { const n = unseenFor(g.id); return `<a href="${gh(g)}" class="${r.page === 'g' && r.id === g.id ? 'active' : ''} ${n ? 'has-new' : ''}">${gtile(g)}<span>${esc(g.name)}</span>${n ? `<span class="new-count">${n > 9 ? '9+' : n}</span>` : ''}</a>` }).sort((a, b) => b.includes('has-new') - a.includes('has-new')).join('') || '<div class="foot">You have not joined any groups yet.</div>'}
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
  $('#rEvents').innerHTML = `<div class="card-h"><h3>Upcoming events</h3><a href="/events">See all</a></div><div class="card-b w-list">${
    events.slice(0, 3).map(e => { const d = new Date(e.event_start); return `<a class="w-item" href="/posts/${e.id}"><span class="mini-date"><span class="m">${MONTHS[d.getMonth()]}</span><span class="d">${d.getDate()}</span></span><span class="t"><b>${esc(e.body.split('\n')[0])}</b><span>${DAYS[d.getDay()]} ${fmtTime(d)} · ${e.rsvps.filter(r => r.status === 'going').length} going</span></span></a>` }).join('')
    }</div>`
  if (!events.length) $('#rEvents').remove()
  const tally = {}; rec.forEach(p => { if (p.shoutee) { tally[p.shoutee.id] = tally[p.shoutee.id] || { p: p.shoutee, n: 0 }; tally[p.shoutee.id].n++ } })
  const top = Object.values(tally).sort((a, b) => b.n - a.n).slice(0, 5)
  $('#rRecog').innerHTML = !top.length ? `<div class="card-b" style="padding-top:14px"><b style="display:block;margin-bottom:4px">Recognise someone</b><span class="small muted">Shout-outs show up on the Recognition wall.</span><button class="btn btn-primary btn-sm btn-block" style="margin-top:10px" data-a="compose" data-type="shoutout">${icon('award')} Give a shout-out</button></div>` : `<div class="card-h"><h3>Most recognised this month</h3><a href="/recognition">Wall</a></div><div class="card-b">${
    top.map((t, i) => `<a class="leader" href="/people/${t.p.id}"><span class="rank">${i + 1}</span>${avatar(t.p, 32)}<span class="n">${esc(t.p.full_name)}</span><span class="c">${t.n}</span></a>`).join('')
    || '<div class="muted small" style="padding:6px 8px">No shout-outs yet. Be the first.</div>'}
    <button class="btn btn-ghost btn-sm btn-block" style="margin-top:8px" data-a="compose" data-type="shoutout">${icon('star')} Give a shout-out</button></div>`
  const today = new Date(); const soon = people.filter(p => p.birthday).map(p => { const b = new Date(p.birthday); const n = new Date(today.getFullYear(), b.getMonth(), b.getDate()); if (n < new Date(today.toDateString())) n.setFullYear(n.getFullYear() + 1); return { p, n } }).filter(x => x.n - today < 8 * 864e5).sort((a, b) => a.n - b.n)
  const ann = people.filter(p => p.started_on && p.role !== 'learner').map(p => { const b = new Date(p.started_on); const n = new Date(today.getFullYear(), b.getMonth(), b.getDate()); return { p, n, y: today.getFullYear() - b.getFullYear() } }).filter(x => x.y > 0 && x.n >= new Date(today.toDateString()) && x.n - today < 8 * 864e5)
  $('#rBdays').innerHTML = `<div class="card-h"><h3>Celebrations</h3></div><div class="card-b w-list">${
    [...soon.map(x => `<a class="w-item" href="/people/${x.p.id}">${avatar(x.p, 32)}<span class="t"><b>${esc(x.p.full_name)}</b><span>Birthday ${x.n.toDateString() === today.toDateString() ? 'today' : DAYS[x.n.getDay()]}</span></span></a>`),
      ...ann.map(x => `<a class="w-item" href="/people/${x.p.id}">${avatar(x.p, 32)}<span class="t"><b>${esc(x.p.full_name)}</b><span>${x.y} year${x.y > 1 ? 's' : ''} at CHT · ${fmtDate(x.n)}</span></span></a>`)].join('')
    }</div>`
  if (!soon.length && !ann.length) $('#rBdays').remove()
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
  const groupBit = p.group && S.route.page !== 'g' ? `<span class="arrow">▸</span><a href="${gh(p.group)}">${esc(p.group.name)}</a>` : ''
  const aud = p.audience === 'staff' ? `${icon('lock')} Staff only` : (p.group ? (p.group.privacy === 'open' ? icon('globe') : icon('lock')) : `${icon('globe')} Everyone`)
  let special = ''
  if (p.type === 'shoutout' && p.shoutee) {
    const b = badgeOf(p.badge)
    special = `<div class="so-post"><a class="so-to" href="/people/${p.shoutee.id}">${avatar(p.shoutee, 36)}<span>Shout-out for <b>${esc(p.shoutee.full_name)}</b><br><span class="small muted">${esc(subline(p.shoutee))}</span></span></a>${shoutCard(b.k, linkify(p.body))}</div>`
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
  return `<article class="card post ${p.priority === 'important' ? 'is-imp' : ''} type-${p.type} ${p.type === 'live' ? 'live-' + (p.live_status || 'live') : ''}" id="post-${p.id}" data-pid="${p.id}">
    ${p.hidden ? '<div class="ann-band" style="background:var(--danger)">Hidden by an admin. Only you and admins can see this.</div>' : ''}
    ${p.priority === 'important' ? `<div class="ann-band imp">${icon('info')} Important${p.type === 'announcement' ? ' announcement' : ''}</div>` : p.type === 'announcement' ? `<div class="ann-band"><span class="bar"></span>${icon('megaphone')} Announcement</div>` : ''}
    ${p.pinned && p.type !== 'announcement' ? `<div class="pin-flag">${icon('pin')} Pinned</div>` : ''}
    <div class="post-h"><a href="/people/${a.id}">${avatar(a, 40)}</a>
      <div class="who"><div class="name"><a href="/people/${a.id}">${esc(a.full_name)}</a> ${roleTag(a)}${groupBit}</div>
      <div class="meta">${S.newIds?.has(p.id) ? '<span class="new-badge">New</span>' : ''}<a href="/posts/${p.id}">${ago(p.created_at)}</a>${p.edited_at ? ' · Edited' : ''} · ${aud}</div></div>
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
async function loadComments(id, sel) {
  const box = sel ? $(sel) : $('#cm-' + id); if (!box) return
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
      <div class="bub-wrap"><div class="bub ${big ? 'jumbo' : ''}" ${c.hidden ? 'style="opacity:.55"' : ''}><a class="n" href="/people/${c.author?.id}">${esc(c.author?.full_name)}</a> ${roleTag(c.author)}<div class="t">${linkify(c.body, { jumbo: big })}</div></div>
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
function flushViews() { const ids = [...viewQueue]; viewQueue.clear(); api.view(ids).then(() => setTimeout(refreshUnseen, 400)).catch(() => {}) }

function composerHTML(groupId) {
  const g = groupId ? S.groups.find(x => x.id === groupId) : null
  const canPost = !g ? (isStaff() || setting('learner_home_posts')) : (isAdmin() || (g.my_status === 'active' && (g.posting === 'members' || g.my_role === 'admin')))
  if (!canPost) return ''
  const b = (type, i, l) => `<button data-a="compose" data-type="${type}" data-group="${groupId || ''}"><span class="c-${type}">${icon(i)}</span><span class="lbl">${l}</span></button>`
  return `<div class="card composer"><div class="top">${avatar(S.me, 40)}<div class="fake" data-a="compose" data-group="${groupId || ''}">${g ? 'Write something to the group…' : `What's on your mind, ${esc(firstName(S.me))}?`}</div></div>
    <div class="acts">${b('photo', 'image', 'Photo or video')}${isStaff() ? b('live', 'live', 'Live') : ''}${b('shoutout', 'award', 'Shout-out')}${b('event', 'calendar', 'Event')}${isStaff() ? '' : b('question', 'question', 'Question')}</div></div>`
}

// ------------------------------------------------------------------ pages
const isImportant = (p) => p.author_id !== S.me.id && (p.priority === 'important' || (p.type === 'announcement' && p.require_ack)) && !(p.require_ack ? p.acks.includes(S.me.id) : S.seen?.has(p.id))
async function pageHome(main) {
  const mode = S.route.q.get('feed') === 'latest' ? 'latest' : 'foryou'
  main.innerHTML = `<div class="feed"><div id="topImp"></div>${composerHTML()}
    <div class="feed-tabs"><a href="/" class="${mode === 'foryou' ? 'on' : ''}">For you</a><a href="/?feed=latest" class="${mode === 'latest' ? 'on' : ''}">Latest</a><span class="ft-note" id="ftNote"></span></div>
    <div id="onb"></div><div id="feed" style="display:flex;flex-direction:column;gap:16px"></div></div>`
  getStartedCard().then(h => { const o = $('#onb'); if (o) o.innerHTML = h })
  const home = myGroups().map(g => g.id)
  const [list, pinned] = await Promise.all([api.feed({ home, limit: 40 }), api.feed({ pinned: true, limit: 5, home })])
  const all = [...pinned, ...list.filter(p => !pinned.some(x => x.id === p.id))]
  S.seen = await api.seenIds(all.map(p => p.id))
  S.newIds = new Set(all.filter(p => !S.seen.has(p.id) && p.author_id !== S.me.id).map(p => p.id))
  const feed = $('#feed')
  if (!all.length) { feed.innerHTML = `<div class="card empty">${icon('home')}<h3>Welcome to CHT Connect</h3><p>Join a few groups and posts will start showing up here.</p><a class="btn btn-primary" href="/groups" style="margin-top:12px">Browse groups</a></div>`; return }
  const imp = all.filter(isImportant).sort((a, b) => b.created_at.localeCompare(a.created_at))
  $('#topImp').innerHTML = imp.length ? `<div class="imp-h">${icon('megaphone')} Important${imp.length > 1 ? ` · ${imp.length}` : ''}</div>` + imp.map(postHTML).join('') : ''
  const rest = all.filter(p => !imp.includes(p))
  const n = S.newIds.size
  $('#ftNote').textContent = n ? `${n} new since you last looked` : 'You are up to date'
  if (mode === 'latest') {
    feed.innerHTML = rest.sort((a, b) => b.created_at.localeCompare(a.created_at)).map(postHTML).join('')
  } else {
    const live = rest.filter(p => p.type === 'live' && (p.live_status || 'live') === 'live')
    const fresh = rest.filter(p => !live.includes(p) && S.newIds.has(p.id)).sort((a, b) => score(b) - score(a))
    const older = rest.filter(p => !live.includes(p) && !fresh.includes(p)).sort((a, b) => b.created_at.localeCompare(a.created_at))
    feed.innerHTML = [...live, ...fresh].map(postHTML).join('') +
      `<div class="caught-up">${icon('check')}<div><b>You are all caught up</b><span>${fresh.length ? `You have seen the ${fresh.length + live.length} new post${fresh.length + live.length === 1 ? '' : 's'}.` : 'Nothing new since you last looked.'} Older posts are below.</span></div></div>` +
      older.map(postHTML).join('')
  }
  all.forEach(p => { if (S.openComments.has(p.id)) loadComments(p.id) })
  observePosts(); tickCountdowns()
  const oldest = list[list.length - 1]
  if (list.length === 40 && oldest) { feed.insertAdjacentHTML('afterend', `<button class="btn btn-ghost btn-block" id="more">Load more</button>`); $('#more').onclick = () => renderFeed(feed, { home, before: oldest.created_at }) }
  S.pendingNew = 0; $('#newPill')?.remove()
}
// For you: newest first, nudged up by shout-outs, events, videos and engagement
function score(p) {
  const hrs = (Date.now() - new Date(p.created_at)) / 36e5
  const boost = { shoutout: 6, event: 4, video: 3, poll: 3, question: 2, announcement: 8 }[p.type] || 0
  const eng = Math.min(10, p.reactions.length + p.comment_count * 2)
  return 100 - hrs * 2 + boost + eng
}
async function pagePost(main) {
  const p = await api.post(S.route.id)
  if (!p) { main.innerHTML = `<div class="feed"><div class="card empty">${icon('info')}<h3>Post not available</h3><p>It may have been deleted, or it is in a group you are not in.</p></div></div>`; return }
  S.openComments.add(p.id)
  if (p.type === 'live' && (p.live_status || 'live') === 'live') { $('#right')?.remove(); $('.shell')?.classList.add('wide'); main.classList.add('full') }
  main.innerHTML = p.type === 'live' && (p.live_status || 'live') === 'live' ? `<div class="theatre">${postHTML(p)}</div>` : `<div class="feed">${postHTML(p)}</div>`; loadComments(p.id); tickCountdowns(); if (p.type === 'live' && p.live_source === 'app') setTimeout(() => watchLive(p.id), 50)
}
async function pageVideos(main) {
  const [live, vids] = await Promise.all([api.feed({ type: 'live', limit: 20 }), api.feed({ type: 'video', limit: 30 })])
  const now = live.filter(p => (p.live_status || 'live') === 'live'), soon = live.filter(p => p.live_status === 'scheduled'), past = live.filter(p => p.live_status === 'ended')
  main.innerHTML = `<div class="feed"><div class="page-h"><div><h1>Videos and live</h1><p>Live sessions, replays and training videos from across CHT.</p></div>${isStaff() ? `<button class="btn btn-live" data-a="compose" data-type="live">${icon('live')} Go live</button>` : ''}<button class="btn btn-primary" data-a="compose" data-type="video">${icon('plus')} Share a video</button></div>
    ${now.length ? `<h3 class="sec-h"><span class="live-dot"></span>Live now</h3>${now.map(postHTML).join('')}` : ''}
    ${soon.length ? `<h3 class="sec-h">Coming up</h3>${soon.map(postHTML).join('')}` : ''}
    <h3 class="sec-h">Videos</h3><div class="vgrid">${[...vids, ...past].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(p => { const v = parseVideo(p.link_url); return `<a class="card vcard" href="/posts/${p.id}"><div class="vthumb">${v?.thumb ? `<img src="${esc(v.thumb)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span class="play">${icon('play')}</span>${p.type === 'live' ? '<span class="live-pill replay sm">Replay</span>' : ''}</div><div class="vbody"><b>${esc(p.body.split('\n')[0])}</b><span>${esc(p.author?.full_name)}${p.group ? ' · ' + esc(p.group.name) : ''} · ${ago(p.created_at)}</span></div></a>` }).join('') || '<div class="muted">No videos yet.</div>'}</div></div>`
  tickCountdowns()
}
async function pageSaved(main) {
  main.innerHTML = `<div class="feed"><div class="page-h"><div><h1>Saved</h1><p>Posts you have saved for later.</p></div></div><div id="feed" style="display:flex;flex-direction:column;gap:16px"></div></div>`
  await renderFeed($('#feed'), { saved: true }, { empty: `<div class="card empty">${icon('bookmark')}<h3>Nothing saved</h3><p>Tap Save on any post to keep it here.</p></div>` })
}
const GROUP_ICON = (g) => { const n = (g.name + ' ' + (g.kind || '')).toLowerCase(); return /bar|cocktail/.test(n) ? 'cocktail' : /barista|coffee/.test(n) ? 'coffee' : /cook|kitchen|chef|food/.test(n) ? 'chefhat' : /announce/.test(n) || g.kind === 'announcement' ? 'megaphone' : /job|career/.test(n) ? 'briefcase' : /staff|team/.test(n) || g.kind === 'team' ? 'users' : /learner|class|course/.test(n) || g.kind === 'class' ? 'book' : 'groups' }
const memberText = (n) => n >= 5 ? `${n} members` : ''
const gtile = (g, lg) => `<span class="gtile ${lg ? 'lg' : ''}" style="background:${esc(g.colour || '#072b31')}">${icon(GROUP_ICON(g))}</span>`
async function pageEvents(main) {
  const ev = await api.events()
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const days = Array.from({ length: 7 }, (_, i) => new Date(today.getTime() + i * 864e5))
  const on = (d) => ev.filter(e => new Date(e.event_start).toDateString() === d.toDateString())
  main.innerHTML = `<div class="feed"><div class="page-h"><div><h1>Events</h1><p>Classes, graduations, training and team catch-ups.</p></div><button class="btn btn-primary" data-a="compose" data-type="event">${icon('plus')} Create event</button></div>
    <div class="card week"><div class="card-h"><h3>This week</h3><span class="small muted">${fmtDate(days[0])} to ${fmtDate(days[6])}</span></div><div class="week-strip">${days.map((d, i) => { const es = on(d); return `<div class="wd ${i === 0 ? 'today' : ''} ${es.length ? 'has' : ''}"><span class="dn">${i === 0 ? 'Today' : DAYS[d.getDay()]}</span><span class="dd">${d.getDate()}</span>${es.slice(0, 2).map(e => `<a class="we" href="/posts/${e.id}" title="${esc(e.body.split('\n')[0])}">${fmtTime(e.event_start)} ${esc(e.body.split('\n')[0])}</a>`).join('')}${es.length > 2 ? `<span class="small muted">+${es.length - 2} more</span>` : ''}</div>` }).join('')}</div></div>
    <div id="feed" style="display:flex;flex-direction:column;gap:16px">${ev.map(postHTML).join('') || emptyState('calendar', 'No upcoming events', `<button class="btn btn-primary" data-a="compose" data-type="event">${icon('plus')} Create an event</button>`)}</div></div>`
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
      ${top.map((t, i) => `<a class="leader" href="/people/${t.p.id}"><span class="rank">${i + 1}</span>${avatar(t.p, 32)}<span class="n">${esc(t.p.full_name)}</span><span class="c">${t.n}</span></a>`).join('') || '<span class="muted">No shout-outs yet.</span>'}</div>
      <div class="card-b chips">${Object.keys(badgeCount).map(badgeOf).map(b => `<span class="chip">${icon(b.i)} ${esc(b.l)} · ${badgeCount[b.k]}</span>`).join('')}</div></div>
    <div id="feed" style="display:flex;flex-direction:column;gap:16px">${list.map(postHTML).join('')}</div></div>`
}
async function pageGroups(main) {
  S.groups = await api.groups()
  const tab = S.route.q.get('tab') || (myGroups().length ? 'mine' : 'all')
  const filt = { all: () => true, mine: g => g.my_status === 'active', class: g => g.kind === 'class', team: g => g.kind === 'team' || g.audience === 'staff' }
  const card = (g) => `<a class="card g-card" href="${gh(g)}"><div class="cv" style="background:${esc(g.colour || '#072b31')}">${g.cover_url ? `<img src="${esc(g.cover_url)}" alt="">` : `<div class="pattern"></div><span class="g-ico">${icon(GROUP_ICON(g))}</span>`}</div>
    <div class="bd"><h4>${esc(g.name)}</h4><p>${esc(g.description || '')}</p>
    <div class="ft"><span>${g.privacy === 'open' ? icon('globe', 'style="width:13px;height:13px;vertical-align:-2px"') + ' Open' : icon('lock', 'style="width:13px;height:13px;vertical-align:-2px"') + (g.privacy === 'closed' ? ' Closed' : ' Secret')}${memberText(g.member_count) ? ' · ' + memberText(g.member_count) : ''}</span>
    ${g.my_status === 'active' ? '<span class="pill ok">Joined</span>' : g.my_status === 'pending' ? '<span class="pill warn">Requested</span>' : `<button class="btn btn-sm btn-ghost" data-a="join" data-id="${g.id}">Join</button>`}</div></div></a>`
  const list = S.groups.filter(filt[tab] || filt.all)
  main.innerHTML = `<div class="page-h"><div><h1>Groups</h1><p>Find your class, your team and the things you are into.</p></div>${isStaff() || setting('learner_create_groups') ? `<button class="btn btn-primary" data-a="newGroup">${icon('plus')} Create group</button>` : ''}</div>
    <div class="chips" style="margin:16px 0">${[['mine', 'Your groups'], ['all', 'All groups'], ['class', 'Classes'], ['team', 'Teams']].map(([k, l]) => `<a class="chip ${tab === k ? 'active' : ''}" href="/groups?tab=${k}">${l}</a>`).join('')}</div>
    <div class="grid">${list.map(card).join('') || emptyState('groups', tab === 'mine' ? 'You have not joined any groups yet' : 'No groups here', `<a class="btn btn-primary" href="/groups?tab=all">Browse all groups</a>`)}</div>`
}
document.addEventListener('change', async (e) => {
  const inp = e.target.closest && e.target.closest('input[data-cover]'); if (!inp || !inp.files[0]) return
  const f = inp.files[0]; if (f.size > 8e6) return toast('Pick an image under 8 MB')
  toast('Uploading cover…')
  await safe(async () => { const url = await api.upload(f); await api.updateGroup(inp.dataset.cover, { cover_url: url }); await loadGroups() }, 'Cover photo updated')
  route()
})
async function pageGroup(main) {
  const g = await api.group(S.route.id)
  if (!g) { main.innerHTML = `<div class="card empty">${icon('lock')}<h3>Group not available</h3><p>It may be private, or it no longer exists.</p></div>`; return }
  const tab = S.route.tab || 'discussion'
  const amAdmin = isAdmin() || g.my_role === 'admin'
  const canRead = g.my_status === 'active' || isAdmin() || g.privacy === 'open'
  const joinBtn = g.my_status === 'active' ? `<button class="btn btn-ghost" data-a="groupMenu" data-id="${g.id}">${icon('check')} Joined</button>`
    : g.my_status === 'pending' ? `<button class="btn btn-ghost" disabled>Request sent</button>`
    : `<button class="btn btn-primary" data-a="join" data-id="${g.id}">${icon('plus')} ${g.privacy === 'open' ? 'Join group' : 'Ask to join'}</button>`
  main.innerHTML = `<div class="card hero ghero"><div class="cover" style="background:${esc(g.colour || '#072b31')}">${g.cover_url ? `<img src="${esc(g.cover_url)}" alt="">` : `<div class="pattern"></div><span class="g-ico big">${icon(GROUP_ICON(g))}</span>`}${amAdmin ? `<label class="btn btn-sm edit" style="background:rgba(255,255,255,.92)">${icon('image')} ${g.cover_url ? 'Change cover' : 'Add a cover photo'}<input type="file" accept="image/*" hidden data-cover="${g.id}"></label>` : ''}</div>
    <div class="bar group">${gtile(g, true)}
      <div class="who"><h1>${esc(g.name)}</h1><div class="sub">${g.privacy === 'open' ? icon('globe') + 'Open group' : icon('lock') + (g.privacy === 'closed' ? 'Closed group' : 'Secret group')} ${memberText(g.member_count) ? ' · ' + memberText(g.member_count) : ''}${g.audience === 'staff' ? ' · Staff only' : ''}${g.posting === 'admins' ? ' · Admins post' : ''}</div></div>
      <div class="btns">${joinBtn}${amAdmin ? `<button class="btn btn-outline" data-a="editGroup" data-id="${g.id}">${icon('settings')} Manage</button>` : ''}</div></div>
    <nav class="tabs">${[['discussion', 'Discussion'], ['members', 'Members'], ['about', 'About']].map(([k, l]) => `<a href="${gh(g)}/${k}" class="${tab === k ? 'active' : ''}">${l}</a>`).join('')}</nav></div>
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
      <div class="card"><div class="card-h"><h3>Members · ${act.length}</h3>${amAdmin ? `<button class="btn btn-sm btn-ghost" data-a="addMember" data-g="${g.id}">${icon('plus')} Add people</button>` : ''}</div><div class="card-b w-list">${act.map(m => `<div class="w-item"><a href="/people/${m.user.id}">${avatar(m.user, 40)}</a><a class="t" href="/people/${m.user.id}"><b>${esc(m.user.full_name)} ${m.role === 'admin' ? '<span class="role-tag staff">Group admin</span>' : ''}</b><span>${esc(subline(m.user))}</span></a>
        ${amAdmin && m.user.id !== S.me.id ? `<button class="icon-btn" data-a="memberMenu" data-g="${g.id}" data-u="${m.user.id}" data-r="${m.role}">${icon('more')}</button>` : ''}</div>`).join('')}</div></div>`
    return
  }
  body.innerHTML = `<div class="two-col"><div class="card card-pad"><h3 style="margin:0 0 8px;font-size:15px">About</h3><p class="muted" style="margin:0;white-space:pre-wrap">${esc(g.description || '')}</p></div>
    <div class="feed" style="margin:0;max-width:none">${composerHTML(g.id)}<div id="feed" style="display:flex;flex-direction:column;gap:16px"></div></div></div>`
  if (!canRead) { $('#feed').innerHTML = `<div class="card empty">${icon('lock')}<h3>This group is private</h3><p>Join to see what members are posting.</p></div>`; return }
  const canPost = isAdmin() || (g.my_status === 'active' && (g.posting === 'members' || g.my_role === 'admin'))
  await renderFeed($('#feed'), { groupId: g.id }, { empty: `<div class="card empty starters">${icon('comment')}<h3>Be the first to post in ${esc(g.name)}</h3>${canPost ? `<div class="starter-row">
    <button class="btn btn-outline" data-a="compose" data-group="${g.id}">${icon('wave')} Say hello</button>
    <button class="btn btn-outline" data-a="compose" data-type="question" data-group="${g.id}">${icon('question')} Ask ${g.kind === 'class' ? 'your trainer' : 'the group'} a question</button>
    <button class="btn btn-outline" data-a="compose" data-type="photo" data-group="${g.id}">${icon('image')} Share a photo</button></div>` : '<p>Join the group to start posting.</p>'}</div>` })
}
async function pagePeople(main) {
  const role = S.route.q.get('role') || '', q = S.route.q.get('q') || '', campus = S.route.q.get('campus') || '', course = S.route.q.get('course') || ''
  const qs = (o) => '/people?' + new URLSearchParams({ role, q, campus, course, ...o }).toString()
  main.innerHTML = `<div class="page-h"><div><h1>People</h1><p>Staff and learners across CHT.</p></div></div>
    <div class="people-bar"><form id="pq" class="search">${icon('search')}<input value="${esc(q)}" placeholder="Search by name, role or course"></form>
    <div class="chips">${[['', 'Everyone'], ['staff', 'Staff'], ['learner', 'Learners']].map(([k, l]) => `<a class="chip ${role === k ? 'active' : ''}" href="${qs({ role: k })}">${l}</a>`).join('')}</div>
    <select class="select sm" id="pCampus" aria-label="Campus"><option value="">All campuses</option>${['Melbourne', 'Sydney', 'Online'].map(c => `<option ${campus === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
    <select class="select sm" id="pCourse" aria-label="Course"><option value="">All courses and teams</option></select></div>
    <div class="grid" id="pgrid"><div class="muted">Loading…</div></div>`
  $('#pq').onsubmit = (e) => { e.preventDefault(); go(qs({ q: e.target.querySelector('input').value })) }
  $('#pCampus').onchange = (e) => go(qs({ campus: e.target.value }))
  let ppl = await api.people({ q, role })
  const courses = [...new Set(ppl.map(p => p.role === 'learner' ? p.course : p.department).filter(Boolean))].sort()
  $('#pCourse').innerHTML += courses.map(c => `<option ${course === c ? 'selected' : ''}>${esc(c)}</option>`).join('')
  $('#pCourse').onchange = (e) => go(qs({ course: e.target.value }))
  if (campus) ppl = ppl.filter(p => p.campus === campus)
  if (course) ppl = ppl.filter(p => p.course === course || p.department === course)
  $('#pgrid').innerHTML = ppl.map(p => `<div class="card p-card"><a href="/people/${p.id}">${avatar(p, 64)}</a><a class="n" href="/people/${p.id}">${esc(p.full_name)}</a>${roleTag(p)}<div class="r">${esc(subline(p))}${p.campus ? ` · ${esc(p.campus)}` : ''}</div>
    <div class="btns">${p.id !== S.me.id ? `<button class="btn btn-sm btn-primary" data-a="message" data-u="${p.id}">${icon('chat')} Message</button><button class="btn btn-sm btn-ghost" data-a="compose" data-type="shoutout" data-to="${p.id}" aria-label="Give a shout-out" title="Give a shout-out">${icon('award')}</button>` : '<span class="pill grey">You</span>'}</div></div>`).join('') || emptyState('people', 'No one matches those filters', `<a class="btn btn-outline" href="/people">Clear filters</a>`)
}
async function pageProfile(main) {
  const p = await api.profile(S.route.id)
  if (!p) { main.innerHTML = emptyState('people', 'Profile not found', '<a class="btn btn-outline" href="/people">Back to People</a>'); return }
  const me = p.id === S.me.id
  const tab = S.route.tab || 'posts'
  const row = (ic, html) => html ? `<div>${icon(ic)}<span>${html}</span></div>` : ''
  main.innerHTML = `<div class="card hero profile"><div class="cover">${p.cover_url ? `<img src="${esc(p.cover_url)}" alt="">` : '<div class="pattern"></div>'}${me ? `<button class="btn btn-sm edit" style="background:rgba(255,255,255,.9)" data-a="editProfile">${icon('image')} Edit cover</button>` : ''}</div>
    <div class="bar">${avatar(p, 140)}<div class="who"><h1>${esc(p.full_name)} ${roleTag(p)}</h1><div class="sub">${esc(subline(p))}${p.campus ? ` · ${icon('campus')}${esc(p.campus)}` : ''}</div></div>
      <div class="btns">${me ? `<button class="btn btn-primary" data-a="editProfile">${icon('edit')} Edit profile</button>` : `<button class="btn btn-primary" data-a="message" data-u="${p.id}">${icon('chat')} Message</button><button class="btn btn-ghost" data-a="compose" data-type="shoutout" data-to="${p.id}">${icon('award')} Shout-out</button>`}</div></div>
    <nav class="tabs">${[['posts', 'Posts'], ['recognition', 'Recognition'], ['about', 'About']].map(([k, l]) => `<a href="/people/${p.id}/${k}" class="${tab === k ? 'active' : ''}">${l}</a>`).join('')}</nav></div>
    <div class="two-col"><div style="display:flex;flex-direction:column;gap:16px"><div class="card card-pad"><h3 style="margin:0 0 12px;font-size:15px">Intro</h3>${p.bio ? `<p class="bio">${esc(p.bio)}</p>` : me ? `<button class="btn btn-ghost btn-sm btn-block" style="margin-bottom:12px" data-a="editProfile">Add a short bio</button>` : ''}
      <div class="about-list">
        ${p.role === 'learner' ? row('book', p.course ? `Studying <b>${esc(p.course)}</b>` : '') + row('calendar', p.intake ? `Intake ${esc(p.intake)}` : '')
          : row('briefcase', p.job_title ? `<b>${esc(p.job_title)}</b>${p.department ? ` · ${esc(p.department)}` : ''}` : '') + row('calendar', p.started_on ? `At CHT since ${fmtDate(p.started_on)}` : '')}
        ${row('campus', p.campus ? `${esc(p.campus)} campus` : '')}
        <span id="pEmail"></span>
        ${p.role !== 'learner' && p.phone && (isStaff() || setting('show_staff_emails')) ? row('chat', esc(p.phone)) : ''}
        ${row('clock', `On CHT Connect since ${fmtDate(p.created_at)}`)}</div></div>
      <div class="card card-pad" id="pBadges"><h3 style="margin:0 0 10px;font-size:15px">Badges received</h3><div class="muted small">Loading…</div></div></div>
      <div class="feed" style="margin:0;max-width:none"><div id="feed" style="display:flex;flex-direction:column;gap:16px"></div></div></div>`
  api.email(p.id).then(em => { const e = $('#pEmail'); if (e && em) e.outerHTML = row('mail', `<a href="mailto:${esc(em)}">${esc(em)}</a>`) }).catch(() => { })
  api.feed({ userId: p.id, type: 'shoutout', limit: 50 }).then(list => {
    const got = list.filter(x => x.shoutout_to === p.id); const c = {}; got.forEach(x => c[x.badge] = (c[x.badge] || 0) + 1)
    const el = $('#pBadges'); if (!el) return
    el.innerHTML = `<h3 style="margin:0 0 10px;font-size:15px">Badges received</h3>` + (got.length ? `<div class="badge-list">${Object.keys(c).map(badgeOf).map(b => `<span class="badge-chip">${icon(b.i)}<b>${b.l}</b>${c[b.k] > 1 ? `<span>×${c[b.k]}</span>` : ''}</span>`).join('')}</div>` : `<p class="small muted" style="margin:0">No badges yet.</p>${me ? '' : `<button class="btn btn-outline btn-sm" style="margin-top:10px" data-a="compose" data-type="shoutout" data-to="${p.id}">${icon('award')} Give ${esc(firstName(p))} a shout-out</button>`}`)
  }).catch(() => { })
  if (tab === 'about') { $('#feed').innerHTML = `<div class="card card-pad"><div class="about-list">${row('people', `${esc(p.full_name)}, ${p.role === 'learner' ? 'learner' : 'CHT staff'}`)}${row('clock', `Joined CHT Connect ${fmtDate(p.created_at)}`)}</div></div>`; return }
  if (tab === 'recognition') { await renderFeed($('#feed'), { userId: p.id, type: 'shoutout' }, { empty: emptyState('award', 'No shout-outs yet', me ? '' : `<button class="btn btn-primary" data-a="compose" data-type="shoutout" data-to="${p.id}">Be the first</button>`) }); return }
  await renderFeed($('#feed'), { userId: p.id }, { empty: emptyState('comment', me ? 'You have not posted yet' : 'No posts yet', me ? `<button class="btn btn-primary" data-a="compose">Write your first post</button>` : '') })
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
    const href = n.post_id ? `/posts/${n.post_id}` : n.type === 'signup' ? '/admin/people' : n.group_id ? `/groups/${n.group_id}${n.type === 'join_request' ? '/members' : ''}` : '/'
    const badge = n.emoji ? `<span class="badge-ico emo">${fluent(rx(n.emoji).e, 'emj')}</span>` : `<span class="badge-ico" style="background:${col}">${icon(ic)}</span>`
    return `<a class="n-item ${n.read_at ? '' : 'unread'}" href="${href}" data-a="openNotif" data-id="${n.id}"><span class="av-wrap">${avatar(n.actor, 48)}${badge}</span>
      <span class="t"><b>${esc(n.actor?.full_name || 'CHT Connect')}</b> ${esc(n.text || '')}<span class="tm">${ago(n.created_at)}</span></span></a>`
  }).join('')
}
async function pageSearch(main) {
  const q = S.route.q.get('q') || ''
  const r = await api.search(q)
  main.innerHTML = `<div class="feed"><div class="page-h"><div><h1>Results for “${esc(q)}”</h1></div></div>
    ${r.people.length ? `<div class="card"><div class="card-h"><h3>People</h3></div><div class="card-b w-list">${r.people.slice(0, 8).map(p => `<a class="w-item" href="/people/${p.id}">${avatar(p, 40)}<span class="t"><b>${esc(p.full_name)}</b><span>${esc(subline(p))}</span></span></a>`).join('')}</div></div>` : ''}
    ${r.groups.length ? `<div class="card"><div class="card-h"><h3>Groups</h3></div><div class="card-b w-list">${r.groups.map(g => `<a class="w-item" href="${gh(g)}">${gtile(g)}<span class="t"><b>${esc(g.name)}</b><span>${esc(g.description || '')}</span></span></a>`).join('')}</div></div>` : ''}
    ${r.posts.length ? r.posts.map(postHTML).join('') : ''}
    ${!r.people.length && !r.groups.length && !r.posts.length ? `<div class="card empty">${icon('search')}<h3>No results</h3><p>Try a different word.</p></div>` : ''}</div>`
}

// chats
async function pageChats(main) {
  S.chatId = S.route.id || null
  const chats = await api.chats()
  const other = (c) => c.is_group ? { full_name: c.name || 'Group chat', id: c.id } : (c.members || []).find(m => m.id !== S.me.id) || { full_name: 'Just you' }
  main.innerHTML = `<div class="card chat-wrap ${S.chatId ? 'has-chat' : ''}"><div class="chat-list"><div class="hd"><h2>Chats</h2><button class="icon-btn" data-a="newChat" aria-label="New message">${icon('edit')}</button></div>
    <div class="items">${chats.map(c => { const o = other(c); return `<a class="chat-item ${c.id === S.chatId ? 'active' : ''} ${c.unread ? 'unread' : ''}" href="/chats/${c.id}">${avatar(o, 48)}<span class="t"><b>${esc(o.full_name)}</b><span>${c.last_sender === S.me.id ? 'You: ' : ''}${linkify(plain(c.last_body || 'Say hello 👋'))}</span></span>${c.unread ? `<span class="dot">${c.unread}</span>` : `<span class="small faint">${c.last_message_at ? ago(c.last_message_at) : ''}</span>`}</a>` }).join('') || '<div class="small muted" style="padding:16px">No conversations yet.</div>'}</div></div>
    <div class="chat-pane" id="pane">${S.chatId ? '' : `<div class="chat-start"><span class="es-ic">${icon('chat')}</span><h3>${chats.length ? 'Pick a conversation' : 'Start a conversation'}</h3><p>Message a trainer, a classmate or a colleague, or start a group chat for your class.</p><button class="btn btn-primary btn-lg" data-a="newChat">${icon('edit')} New message</button><div class="suggest" id="chatSuggest"></div></div>`}</div></div>`
  if (!S.chatId) {
    const talked = new Set(chats.flatMap(c => (c.members || []).map(m => m.id)))
    api.people({ role: isStaff() ? '' : 'staff' }).then(ppl => { const el = $('#chatSuggest'); if (!el) return
      const list = ppl.filter(p => p.id !== S.me.id && !talked.has(p.id)).slice(0, 6)
      if (list.length) el.innerHTML = `<div class="small muted" style="margin:22px 0 10px;font-weight:600">Suggested</div><div class="sg-grid">${list.map(p => `<button class="sg" data-a="message" data-u="${p.id}">${avatar(p, 44)}<b>${esc(p.full_name)}</b><span>${esc(subline(p))}</span></button>`).join('')}</div>` }).catch(() => { })
    return
  }
  const c = chats.find(x => x.id === S.chatId); if (!c) { $('#pane').innerHTML = '<div class="empty">Conversation not found.</div>'; return }
  const o = other(c)
  $('#pane').innerHTML = `<div class="hd"><a href="/chats" class="icon-btn back-btn" aria-label="Back">${icon('chevronL')}</a><a href="/people/${o.id}">${avatar(o, 40)}</a><div style="flex:1"><a href="/people/${o.id}" style="font-weight:700">${esc(o.full_name)}</a><div class="small muted">${esc(subline(o))}</div></div></div>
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
    <div class="chips" style="margin:16px 0">${[['overview', 'Overview'], ['people', 'People'], ['reports', 'Reports'], ['settings', 'Settings']].map(([k, l]) => `<a class="chip ${tab === k ? 'active' : ''}" href="/admin/${k}">${l}</a>`).join('')}</div><div id="ab"></div>`
  const ab = $('#ab')
  if (tab === 'overview') {
    const [s, users, tr] = await Promise.all([api.stats(), api.allUsers(), api.trends().catch(() => ({}))])
    const pend = users.filter(u => u.status === 'pending')
    const tiles = [['members', 'Members', s.members, 'users', '/admin/people'], ['pending', 'Awaiting approval', s.pending, 'clock', '#approvals'], ['posts', 'Posts this week', s.posts_7d, 'comment', '/'], ['reports', 'Open reports', s.open_reports, 'flag', '/admin/reports']]
    ab.innerHTML = `<div class="kpis">${tiles.map(([k, l, v, ic, href]) => `<a class="card kpi ${k === 'pending' && v ? 'warn' : ''} ${k === 'reports' && v ? 'bad' : ''}" href="${href}"><div class="kh">${icon(ic)}<span>${l}</span></div><div class="v">${v ?? 0}</div>${sparkline(tr[k] || [])}<div class="kl">Last 14 days</div></a>`).join('')}</div>
      <div class="card" id="approvals"><div class="card-h"><h3>Waiting for approval${pend.length ? ` · ${pend.length}` : ''}</h3>${pend.length > 1 ? `<button class="btn btn-sm btn-primary" data-a="approveAll">Approve all</button>` : ''}</div><div class="card-b">${pend.length ? `<div class="appr">${pend.map(u => `<div class="appr-row">${avatar(u, 44)}<div class="t"><b>${esc(u.full_name)}</b><span>${esc(u.email || '')}${u.course || u.job_title ? ` · ${esc(u.course || u.job_title)}` : ''} · asked ${ago(u.created_at)}</span></div><span class="role-tag ${u.role === 'learner' ? '' : 'staff'}">${u.role === 'learner' ? 'Learner' : 'Staff'}</span><button class="btn btn-primary btn-sm" data-a="userStatus" data-u="${u.id}" data-s="active">${icon('check')} Approve</button><button class="btn btn-ghost btn-sm" data-a="userStatus" data-u="${u.id}" data-s="suspended">Decline</button></div>`).join('')}</div>` : `<div class="es-inline">${icon('check')}<span>No one is waiting. New sign-ups that need approval show up here.</span></div>`}</div></div>`
  }
  if (tab === 'people') {
    const users = await api.allUsers()
    ab.innerHTML = `<div class="card"><div class="card-h"><h3>Everyone (${users.length})</h3><input class="input" id="uf" placeholder="Filter" style="max-width:240px;height:34px"></div><div class="card-b" style="overflow:auto">${userTable(users)}</div></div>`
    $('#uf').oninput = (e) => { const v = e.target.value.toLowerCase(); $$('#ab tbody tr').forEach(tr => tr.style.display = tr.textContent.toLowerCase().includes(v) ? '' : 'none') }
  }
  if (tab === 'reports') {
    const rs = await api.reports()
    ab.innerHTML = `<div class="card"><div class="card-b" style="overflow:auto;padding-top:14px">${rs.length ? `<table class="tbl"><thead><tr><th>Reported</th><th>Content</th><th>Reason</th><th>By</th><th>Status</th><th></th></tr></thead><tbody>${rs.map(r => `<tr>
      <td class="nowrap">${fmtDate(r.created_at)}</td><td style="max-width:320px">${r.comment ? '<b>Comment:</b> ' + esc(r.comment.body.slice(0, 140)) : r.post ? `<a href="/posts/${r.post.id}" style="text-decoration:underline">${esc((r.post.body || '').slice(0, 140) || 'Post')}</a>` : '<span class="muted">Deleted</span>'}</td>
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
      ${tg('show_staff_emails', 'Show staff email addresses and phone numbers to learners', 'Off means only staff and admins see contact details. Learner emails are never shown to other learners.')}
      <div class="toggle-row"><div><b>Default look for everyone</b><span>People can still pick their own under Appearance.</span></div><button class="btn btn-outline btn-sm" data-a="appearance">${icon('settings')} ${(THEMES.find(x => x.k === (S.settings.theme || 'teal')) || THEMES[0]).n}</button></div>
      <div class="card card-pad" id="demoCard" style="margin:18px 0;background:var(--bg)"><div class="small muted">Checking test data…</div></div>
      <div class="field" style="margin-top:18px"><label>Community guidelines</label><textarea class="textarea" id="guide" rows="5">${esc(S.settings.community_guidelines || '')}</textarea></div>
      <button class="btn btn-primary" data-a="saveGuide">Save guidelines</button></div>`
    renderDemoCard()
    $$('[data-set]').forEach(i => i.onchange = async () => { await safe(() => api.setSetting(i.dataset.set, i.checked), 'Setting saved'); S.settings[i.dataset.set] = i.checked })
  }
}
async function renderDemoCard() {
  const el = $('#demoCard'); if (!el) return
  const d = await api.demoStatus().catch(() => ({ missing: true }))
  if (d.missing) { el.innerHTML = `<div class="demo-box"><span class="t"><b>Test data</b><span>Run the CHT Connect v1.7 SQL in Supabase once to turn on the test data buttons.</span></span></div>`; return }
  if (d.demoMode) { el.innerHTML = `<div class="demo-box"><span class="t"><b>Test data</b><span>You are in demo mode, which already uses sample data. The buttons work on the live site.</span></span></div>`; return }
  const on = d.people > 0
  el.innerHTML = `<div class="demo-box"><span class="t"><b>Test data ${on ? '<span class="pill ok" style="margin-left:6px">Loaded</span>' : ''}</b><span>${on ? `${d.people} sample people, ${d.groups} groups, ${d.posts} posts and ${d.chats} chats are loaded. Delete removes all of it, and anything people did on it, and leaves real content alone.` : 'Loads sample staff, learners, groups, posts, shout-outs, events, polls, videos, chats, a report and approvals so you can test every feature. Sample people cannot sign in.'}</span></span>
    ${on ? `<button class="btn btn-danger" data-a="demoClear">${icon('trash')} Delete test data</button>` : `<button class="btn btn-primary" data-a="demoLoad">${icon('plus')} Load test data</button>`}</div>`
}

function userTable(users) {
  return `<table class="tbl"><thead><tr><th>Name</th><th>Email</th><th>Course or role</th><th>Joined</th><th>Type</th><th>Status</th></tr></thead><tbody>${users.map(u => `<tr>
    <td><a href="/people/${u.id}" style="display:flex;gap:10px;align-items:center;font-weight:600">${avatar(u, 32)}${esc(u.full_name)}</a></td><td>${esc(u.email || '')}</td><td class="muted">${esc(u.role === 'learner' ? u.course || '' : u.job_title || '')}</td><td class="nowrap">${fmtDate(u.created_at)}</td>
    <td><select data-a-change="userRole" data-u="${u.id}" ${u.id === S.me.id ? 'disabled' : ''}>${['learner', 'staff', 'admin'].map(r => `<option ${u.role === r ? 'selected' : ''} value="${r}">${r[0].toUpperCase() + r.slice(1)}</option>`).join('')}</select></td>
    <td>${u.status === 'pending' ? `<button class="btn btn-sm btn-primary" data-a="userStatus" data-u="${u.id}" data-s="active">Approve</button>` : `<select data-a-change="userStatusSel" data-u="${u.id}" ${u.id === S.me.id ? 'disabled' : ''}>${['active', 'suspended'].map(r => `<option ${u.status === r ? 'selected' : ''} value="${r}">${r === 'active' ? 'Active' : 'Suspended'}</option>`).join('')}</select>`}</td></tr>`).join('')}</tbody></table>`
}

// ------------------------------------------------------------------ composer
// Create post popup (Andrew's design: text first, "Add to your post" tools, announcement switch)
const TOOLS = [
  { k: 'photo', i: 'image', c: '#2f8a4c', l: 'Photo or video' },
  { k: 'people', i: 'tagPerson', c: '#2f6fd1', l: 'Tag people' },
  { k: 'shoutout', i: 'award', c: '#b7791f', l: 'Shout-out' },
  { k: 'event', i: 'calendar', c: '#c2410c', l: 'Event' },
  { k: 'poll', i: 'poll', c: '#6d4bc4', l: 'Poll' },
  { k: 'question', i: 'question', c: '#4E9186', l: 'Question' },
  { k: 'live', i: 'live', c: '#c0262d', l: 'Live video', staff: true },
]
const POST_LABEL = { shoutout: 'Send shout-out', event: 'Create event', poll: 'Post poll', question: 'Ask question', live: 'Go live' }
function openComposer({ type = 'update', groupId = '', to = '' } = {}) {
  const map = { photo: 'photo', video: 'photo', announcement: null, update: null }
  const st = { tool: type in map ? map[type] : type, ann: type === 'announcement', imp: false, ack: true, media: [], video: '', shoutTo: null, badge: 'above', pollOptions: ['', ''], src: 'app', tagged: [] }
  const writable = S.groups.filter(g => g.my_status === 'active' && (g.posting === 'members' || g.my_role === 'admin' || isAdmin()))
  const homeOk = isStaff() || setting('learner_home_posts')
  if (!groupId && !homeOk && writable[0]) groupId = writable[0].id
  st.group = groupId || ''; st.aud = 'everyone'
  const tools = TOOLS.filter(t => !t.staff || isStaff())
  const o = modal(`<div class="cp-h"><h2 id="cpTitle">Create post</h2><button class="cp-x" data-close aria-label="Close">${icon('x')}</button></div>
    <div class="cp-b">
      <div class="cp-who">${avatar(S.me, 44)}<div><b>${esc(S.me.full_name)}</b><div class="cp-pills">
        <label class="cp-pill">${icon('users')}<select id="cGroup" aria-label="Post to">${homeOk ? '<option value="">Home feed</option>' : ''}${writable.map(g => `<option value="${g.id}" ${g.id === st.group ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>
        ${isStaff() ? `<label class="cp-pill">${icon('globe')}<select id="cAud" aria-label="Audience"><option value="everyone">Everyone</option><option value="staff">Staff only</option></select></label>` : ''}</div></div></div>
      <label for="cText" class="sr">Message</label>
      <textarea id="cText" class="cp-text mentionable" placeholder="What's on your mind, ${esc(firstName(S.me))}?"></textarea>
      <div id="cPanel"></div>
      <div class="thumbs" id="cThumbs"></div>
      <div class="cp-add"><span>Add to your post</span><div class="cp-tools">${tools.map(t => `<button type="button" class="cp-tool" data-tool="${t.k}" aria-label="${t.l}" title="${t.l}" style="color:${t.c}">${icon(t.i)}<span class="tl">${t.l}</span></button>`).join('')}<button type="button" class="cp-tool" id="cEmoji" aria-label="Emoji" title="Emoji" style="color:#a16207">${icon('smile')}<span class="tl">Emoji</span></button></div></div>
      ${isStaff() ? `<div class="cp-ann"><span class="ai">${icon('megaphone')}</span><div><b>Send as announcement</b><span>Pins it to the top and notifies everyone</span></div><button type="button" class="switch-btn" id="cAnn" role="switch" aria-checked="false" aria-label="Send as announcement"><i></i></button></div>
      <div class="cp-ann-opts hidden" id="cAnnOpts"><label class="check"><input type="checkbox" id="cImp"> <span><b>Mark as important.</b> Shows above everything on Home, in amber, until each person has read it.</span></label><label class="check"><input type="checkbox" id="cAck" checked> Ask everyone to confirm they have read it</label></div>` : ''}
      <button class="cp-post" id="cPost" disabled>Post</button>
    </div>`, 'cp')
  const text = $('#cText', o), panel = $('#cPanel', o)
  const can = () => {
    const t = text.value.trim()
    if (st.tool === 'shoutout') return !!st.shoutTo && !!t
    if (st.tool === 'event') return !!($('#cTitle', o)?.value.trim())
    if (st.tool === 'poll') return !!t && st.pollOptions.filter(x => x.trim()).length >= 2
    if (st.tool === 'live') return !!($('#cTitle', o)?.value.trim())
    if (st.tool === 'photo') return !!(t || st.media.length || parseVideo(st.video))
    return !!t
  }
  const sync = () => {
    $('#cPost', o).disabled = !can()
    $('#cPost', o).textContent = st.ann ? 'Post announcement' : st.tool === 'live' ? (st.src === 'app' ? ($('input[name=lw]:checked', o)?.value === 'scheduled' ? 'Schedule live' : 'Open studio') : 'Post live') : POST_LABEL[st.tool] || 'Post'
    $('#cpTitle', o).textContent = st.ann ? 'Create announcement' : 'Create post'
    $$('.cp-tool[data-tool]', o).forEach(b => b.classList.toggle('on', b.dataset.tool === st.tool))
    text.placeholder = st.tool === 'shoutout' ? 'What did they do? Be specific.' : st.tool === 'poll' ? 'Ask a question for your poll' : st.tool === 'question' ? 'What would you like to ask?' : st.tool === 'event' || st.tool === 'live' ? 'Add some details (optional)' : st.ann ? 'Write your announcement' : `What's on your mind, ${firstName(S.me)}?`
  }
  const card = (h) => `<div class="cp-panel">${h}</div>`
  const draw = () => {
    const t = st.tool
    if (t === 'photo') {
      panel.innerHTML = card(`<label class="cp-drop" id="cDrop">${icon('image')}<b>Add photos</b><span>or drag and drop</span><input type="file" id="cFile" accept="image/*" multiple hidden></label>
        <div class="fld" style="margin-top:10px"><label for="cVid">Or paste a video link</label><input class="input" id="cVid" placeholder="YouTube, Vimeo, Facebook, Stream or .mp4" value="${esc(st.video)}"></div><div id="vPrev"></div>`)
      const drop = $('#cDrop', o)
      const add = async (files) => { $('#cPost', o).disabled = true; for (const f of [...files].slice(0, 10 - st.media.length)) { if (f.size > 10 * 1048576) { toast(f.name + ' is over 10 MB', true); continue } const u = await safe(() => api.upload(f)); if (u) st.media.push(u); thumbs() } sync() }
      $('#cFile', o).onchange = (e) => { add(e.target.files); e.target.value = '' }
      drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over') }; drop.ondragleave = () => drop.classList.remove('over')
      drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); add(e.dataTransfer.files) }
      const vp = () => { const v = parseVideo(st.video); $('#vPrev', o).innerHTML = v ? `<div class="vprev">${videoHTML(v)}</div>` : '' }
      $('#cVid', o).oninput = (e) => { st.video = e.target.value.trim(); vp(); sync() }; vp()
    } else if (t === 'people') {
      panel.innerHTML = card(`<div class="fld"><label>Tag people</label><div id="pp"></div></div><div class="cp-tags" id="cTags"></div>`)
      const tags = () => { $('#cTags', o).innerHTML = st.tagged.map(p => `<span class="chip">${avatar(p, 24)}${esc(p.full_name)}<button type="button" data-rm="${p.id}" aria-label="Remove">${icon('x')}</button></span>`).join(''); $$('[data-rm]', o).forEach(b => b.onclick = () => { st.tagged = st.tagged.filter(x => x.id !== b.dataset.rm); tags() }) }
      const pick = () => personPicker($('#pp', o), null, (p) => { if (p && !st.tagged.some(x => x.id === p.id)) st.tagged.push(p); tags(); pick() }, { exclude: st.tagged.map(x => x.id) })
      pick(); tags()
    } else if (t === 'shoutout') {
      panel.innerHTML = card(`<div class="fld"><label>Who are you recognising?</label><div id="pp"></div></div>
        <div class="cp-badges">${BADGES.map(b => `<button type="button" data-b="${b.k}" class="${st.badge === b.k ? 'on' : ''}">${icon(b.i)}<span>${b.l}</span></button>`).join('')}</div>`)
      personPicker($('#pp', o), st.shoutTo, (p) => { st.shoutTo = p; sync() })
      $$('[data-b]', o).forEach(b => b.onclick = () => { st.badge = b.dataset.b; $$('[data-b]', o).forEach(x => x.classList.toggle('on', x === b)) })
    } else if (t === 'event') {
      const d = new Date(Date.now() + 864e5); const dv = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
      panel.innerHTML = card(`<div class="cp-grid"><div class="fld span2"><label for="cTitle">Event name</label><input class="input" id="cTitle" placeholder="e.g. Staff Christmas lunch"></div>
        <div class="fld"><label for="cDate">Date</label><input class="input" type="date" id="cDate" value="${dv}"></div><div class="fld"><label for="cStart">Time</label><div class="row" style="gap:6px"><input class="input" type="time" id="cStart" value="12:30"><input class="input" type="time" id="cEnd" value="13:30" aria-label="End time"></div></div>
        <div class="fld span2"><label for="cLoc">Location</label><input class="input" id="cLoc" placeholder="Level 3, 28 Elizabeth Street"></div></div>`)
      $('#cTitle', o).oninput = sync
    } else if (t === 'poll') {
      panel.innerHTML = card(`<b class="cp-ph">Poll options</b><div id="opts"></div><button type="button" class="cp-link" id="addOpt">+ Add option</button>`)
      const drawO = () => { $('#opts', o).innerHTML = st.pollOptions.map((v, i) => `<div class="fld"><label>Option ${i + 1}</label><input class="input" data-o="${i}" value="${esc(v)}" placeholder="${i ? 'e.g. Thursday' : 'e.g. Tuesday'}"></div>`).join(''); $$('[data-o]', o).forEach(inp => inp.oninput = () => { st.pollOptions[inp.dataset.o] = inp.value; sync() }) }
      drawO(); $('#addOpt', o).onclick = () => { if (st.pollOptions.length < 8) { st.pollOptions.push(''); drawO() } }
    } else if (t === 'question') {
      panel.innerHTML = `<div class="cp-note">Your post will be marked as a question. People can answer and you can mark the best answer.</div>`
    } else if (t === 'live') {
      const d = new Date(Date.now() + 864e5); const dv = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
      panel.innerHTML = card(`<div class="src-grid">${LIVE_SOURCES.map(x => `<button type="button" class="src-card ${st.src === x.k ? 'on' : ''}" data-src="${x.k}"><span class="sb">${BRAND[x.k]}</span><span><b>${x.n}</b><span>${x.d}</span></span></button>`).join('')}</div>
        <div class="fld"><label for="cTitle">Title</label><input class="input" id="cTitle" placeholder="e.g. Live from the kitchen"></div>
        ${st.src === 'app' ? '' : `<div class="fld"><label for="cLink">${st.src === 'facebook' ? 'Facebook Live video link' : st.src === 'teams' ? 'Teams meeting link' : 'YouTube Live link'}</label><input class="input" id="cLink" placeholder="${st.src === 'facebook' ? 'https://www.facebook.com/.../videos/...' : st.src === 'teams' ? 'https://teams.microsoft.com/l/meetup-join/...' : 'https://youtube.com/live/...'}"></div>`}
        <div class="seg2" style="margin-top:4px"><label><input type="radio" name="lw" value="live" checked> ${st.src === 'app' ? 'Go live now' : 'Live now'}</label><label><input type="radio" name="lw" value="scheduled"> Schedule it</label></div>
        <div class="cp-grid hidden" id="lSched"><div class="fld"><label>Date</label><input class="input" type="date" id="cDate" value="${dv}"></div><div class="fld"><label>Time</label><input class="input" type="time" id="cStart" value="10:00"></div></div>
        <p class="small muted" style="margin:8px 0 0">${st.src === 'app' ? 'Opens the studio so you can check your camera first. Your group gets a notification when you start.' : st.src === 'youtube' ? 'Tip: set the YouTube stream to Unlisted so only people in CHT Connect find it.' : st.src === 'facebook' ? 'The Facebook video must be public to play here.' : 'Shows a Join in Teams button.'}</p>`)
      $$('[data-src]', o).forEach(b => b.onclick = () => { const tv = $('#cTitle', o).value; st.src = b.dataset.src; draw(); $('#cTitle', o).value = tv; sync() })
      $$('input[name=lw]', o).forEach(r => r.onchange = () => { $('#lSched', o).classList.toggle('hidden', !(r.value === 'scheduled' && r.checked)); sync() })
      $('#cTitle', o).oninput = sync
    } else panel.innerHTML = ''
    sync()
  }
  const thumbs = () => { $('#cThumbs', o).innerHTML = st.media.map((u, i) => `<div class="th"><img src="${esc(u)}" alt=""><button type="button" data-rmm="${i}" aria-label="Remove">${icon('x')}</button></div>`).join(''); $$('[data-rmm]', o).forEach(b => b.onclick = () => { st.media.splice(+b.dataset.rmm, 1); thumbs(); sync() }) }
  $$('.cp-tool[data-tool]', o).forEach(b => b.onclick = () => { if (b.dataset.tool === 'shoutout') { closeModal(); return openShoutout({ groupId: $('#cGroup', o)?.value || '' }) } st.tool = st.tool === b.dataset.tool ? null : b.dataset.tool; draw() })
  $('#cEmoji', o).onclick = (e) => openEmojiPicker(e.currentTarget, (em) => insertAtCursor(text, em))
  $('[data-close]', o).onclick = closeModal
  text.oninput = () => { text.style.height = 'auto'; text.style.height = Math.min(Math.max(text.scrollHeight, 110), 320) + 'px'; sync() }
  const annBtn = $('#cAnn', o)
  if (annBtn) annBtn.onclick = () => { st.ann = !st.ann; annBtn.setAttribute('aria-checked', st.ann); annBtn.classList.toggle('on', st.ann); $('#cAnnOpts', o).classList.toggle('hidden', !st.ann); if (st.ann && ['shoutout', 'poll', 'live', 'event', 'question'].includes(st.tool)) { st.tool = null; draw() } sync() }
  if (st.ann && annBtn) { st.ann = false; annBtn.click() }
  $('#cPost', o).onclick = async () => {
    if (!can()) return
    const t = encodeMentions(text, text.value.trim())
    const tagLine = st.tagged.length ? '\n' + st.tagged.map(p => `@[${p.full_name}](${p.id})`).join(' ') : ''
    const rec = { type: 'update', body: t + tagLine, media: st.media, group_id: $('#cGroup', o).value || null, audience: $('#cAud', o)?.value || 'everyone' }
    if (st.tool === 'photo' && parseVideo(st.video)) { rec.type = 'video'; rec.link_url = st.video; rec.body = (t || 'Video') + tagLine }
    if (st.tool === 'shoutout') { rec.type = 'shoutout'; rec.shoutout_to = st.shoutTo.id; rec.badge = st.badge }
    if (st.tool === 'question') rec.type = 'question'
    if (st.tool === 'poll') { rec.type = 'poll'; rec.poll_options = st.pollOptions.map(x => x.trim()).filter(Boolean) }
    if (st.tool === 'event') {
      rec.type = 'event'; const dt = $('#cDate', o).value; rec.body = $('#cTitle', o).value.trim() + (t ? '\n' + t : '') + tagLine
      rec.event_start = new Date(`${dt}T${$('#cStart', o).value || '09:00'}`).toISOString(); if ($('#cEnd', o).value) rec.event_end = new Date(`${dt}T${$('#cEnd', o).value}`).toISOString()
      rec.event_location = $('#cLoc', o).value.trim() || null
    }
    if (st.tool === 'live') {
      rec.type = 'live'; rec.live_source = st.src; rec.body = $('#cTitle', o).value.trim() + (t ? '\n' + t : '')
      rec.link_url = st.src === 'app' ? null : ($('#cLink', o)?.value.trim() || null)
      rec.live_status = $('input[name=lw]:checked', o).value
      if (rec.live_status === 'scheduled') rec.event_start = new Date(`${$('#cDate', o).value}T${$('#cStart', o).value || '10:00'}`).toISOString()
      else if (st.src === 'app') { closeModal(); return openStudio({ rec }) }
      else { rec.live_started_at = new Date().toISOString(); if (!parseVideo(rec.link_url)) return toast(st.src === 'facebook' ? 'Paste the Facebook Live video link' : st.src === 'teams' ? 'Paste the Teams meeting link' : 'Paste the YouTube Live link', true) }
    }
    if (st.ann) { rec.type = 'announcement'; rec.pinned = true; rec.require_ack = $('#cAck', o).checked; if ($('#cImp', o).checked) rec.priority = 'important' }
    $('#cPost', o).disabled = true
    const p = await safe(() => api.createPost(rec), st.ann ? 'Announcement posted' : 'Posted')
    if (!p) { sync(); return }
    closeModal()
    const feed = $('#feed')
    if (feed && (S.route.page === 'home' || (S.route.page === 'g' && S.route.id === rec.group_id) || S.route.page === 'events' || S.route.page === 'recognition' || S.route.page === 'videos')) { feed.querySelector('.empty')?.remove(); feed.insertAdjacentHTML('afterbegin', postHTML(p)); observePosts() }
    else if (rec.group_id) go(gh(S.groups.find(x => x.id === rec.group_id)))
  }
  draw(); setTimeout(() => text.focus(), 40)
  if (to) api.profile(to).then(p => { if (p) { st.shoutTo = p; draw() } })
}

const CUSTOM_ICONS = ['star', 'heart', 'sparkle', 'flame', 'target', 'sun', 'music', 'trophy', 'rocket', 'handshake', 'bulb', 'cap', 'chefhat', 'cocktail', 'coffee', 'utensils', 'cake', 'smile', 'like', 'check']
const CUSTOM_COL = { fg: '#072b31', tint: '#d9fff6', card: '#5efcdb' }
// a custom badge is stored as "custom|icon|Reason"
const badgeOf = (k) => { if (k && k.startsWith('custom|')) { const [, i, ...l] = k.split('|'); return { k, i: CUSTOM_ICONS.includes(i) ? i : 'star', l: l.join('|') || 'Shout-out', custom: true } } return BADGES.find(x => x.k === k) || BADGES[0] }
const badgeCol = (b) => b.custom ? CUSTOM_COL : (BADGE_COL[b.k] || BADGE_COL.above)
const shoutCard = (k, msgHTML) => { const b = badgeOf(k), c = badgeCol(b)
  return `<div class="so-card" style="background:${c.card}"><i class="cf a"></i><i class="cf b"></i><i class="cf c"></i><i class="cf d"></i>
    <span class="so-disc" style="color:${c.card}">${icon(b.i)}</span><div class="so-cap">${esc(b.l.toUpperCase())}</div><div class="so-msg">${msgHTML}</div></div>` }

function openShoutout({ to = '', groupId = '' } = {}) {
  const st = { who: null, badge: 'above', ownIcon: 'star', ownLabel: '' }
  const key = () => st.badge === 'own' ? `custom|${st.ownIcon}|${(st.ownLabel || 'Shout-out').replace(/\|/g, '/')}` : st.badge
  const writable = S.groups.filter(g => g.my_status === 'active' && (g.posting === 'members' || g.my_role === 'admin' || isAdmin()))
  const homeOk = isStaff() || setting('learner_home_posts')
  if (!groupId && !homeOk && writable[0]) groupId = writable[0].id
  const o = modal(`<div class="so">
    <div class="so-l"><div class="so-h"><h2>Give a shout-out</h2></div>
      <div class="so-step"><div class="so-lab">1. Who are you recognising?</div><div id="soWho"></div></div>
      <div class="so-step"><div class="so-lab">2. Pick a badge</div><div class="so-tiles">${BADGES.map(b => { const c = BADGE_COL[b.k]; return `<button type="button" class="so-tile" data-b="${b.k}" aria-pressed="false"><span class="ti" style="background:${c.tint};color:${c.fg}">${icon(b.i)}</span><span class="tn">${b.l}</span><span class="tk">${icon('check')}</span></button>` }).join('')}<button type="button" class="so-tile own" data-b="own" aria-pressed="false"><span class="ti" style="background:${CUSTOM_COL.tint};color:${CUSTOM_COL.fg}">${icon('plus')}</span><span class="tn">Your own</span><span class="tk">${icon('check')}</span></button></div>
        <div class="so-own hidden" id="soOwn"><input class="input" id="soOwnL" maxlength="28" placeholder="Name your own badge, for example Calm under pressure"><div class="so-icons">${CUSTOM_ICONS.map(i => `<button type="button" data-i="${i}" aria-label="${i}" title="${i}">${icon(i)}</button>`).join('')}</div></div></div>
      <div class="so-step"><label class="so-lab" for="soMsg">3. Say why</label><textarea id="soMsg" class="so-text mentionable" maxlength="1000" placeholder="What did they do that made your day?"></textarea></div>
      <div class="so-where"><label class="cp-pill">${icon('users')}<select id="soGroup" aria-label="Post to">${homeOk ? '<option value="">Home feed</option>' : ''}${writable.map(g => `<option value="${g.id}" ${g.id === groupId ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label></div>
    </div>
    <div class="so-r"><div class="so-rh"><span class="so-lab">Preview</span><button class="cp-x" data-close aria-label="Close">${icon('x')}</button></div>
      <div class="so-prev"><div class="so-line" id="soLine"></div><div id="soCard"></div></div>
      <p class="so-note" id="soNote"></p>
      <div class="so-btns"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="soSend" disabled>Send shout-out</button></div></div></div>`, 'so-modal')
  const msg = $('#soMsg', o)
  const sync = () => {
    $$('.so-tile', o).forEach(t => { const on = t.dataset.b === st.badge; t.classList.toggle('on', on); t.setAttribute('aria-pressed', on) })
    const name = st.who ? esc(st.who.full_name) : 'someone'
    $('#soLine', o).innerHTML = `<b>${esc(S.me.full_name)}</b> gave <b>${name}</b> a shout-out`
    $('#soOwn', o).classList.toggle('hidden', st.badge !== 'own')
    $$('.so-icons button', o).forEach(b => b.classList.toggle('on', b.dataset.i === st.ownIcon))
    $('.so-tile.own .ti', o).innerHTML = icon(st.badge === 'own' ? st.ownIcon : 'plus')
    $('#soCard', o).innerHTML = shoutCard(key(), msg.value.trim() ? esc(msg.value.trim()) : '<span style="opacity:.6">Your message shows up here.</span>')
    const g = S.groups.find(x => x.id === $('#soGroup', o).value), first = st.who ? esc(firstName(st.who)) : 'they'
    $('#soNote', o).innerHTML = `Posts to <b>${g ? esc(g.name) : 'Everyone'}</b>${st.who ? ` and ${first} gets a notification. The badge goes on ${first}'s profile.` : '.'}`
    $('#soSend', o).disabled = !(st.who && msg.value.trim() && (st.badge !== 'own' || st.ownLabel.trim()))
  }
  personPicker($('#soWho', o), null, (p) => { st.who = p; sync() })
  $$('.so-tile', o).forEach(t => t.onclick = () => { st.badge = t.dataset.b; sync(); if (st.badge === 'own') $('#soOwnL', o).focus() })
  $('#soOwnL', o).oninput = (e) => { st.ownLabel = e.target.value; sync() }
  $$('.so-icons button', o).forEach(b => b.onclick = () => { st.ownIcon = b.dataset.i; sync() })
  msg.oninput = sync; $('#soGroup', o).onchange = sync
  $('#soSend', o).onclick = async () => {
    $('#soSend', o).disabled = true
    const rec = { type: 'shoutout', shoutout_to: st.who.id, badge: key(), body: encodeMentions(msg, msg.value.trim()), media: [], group_id: $('#soGroup', o).value || null, audience: 'everyone' }
    const p = await safe(() => api.createPost(rec), 'Shout-out sent')
    if (!p) { sync(); return }
    closeModal()
    const feed = $('#feed')
    if (feed && ['home', 'recognition'].includes(S.route.page) || (S.route.page === 'g' && S.route.id === rec.group_id)) { feed?.querySelector('.empty')?.remove(); feed?.insertAdjacentHTML('afterbegin', postHTML(p)); observePosts() }
  }
  sync()
  if (to) api.profile(to).then(p => { if (p) { st.who = p; personPicker($('#soWho', o), p, (x) => { st.who = x; sync() }); sync(); msg.focus() } })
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
  $('#gdel', o) && ($('#gdel', o).onclick = async () => { if (!confirm(`Delete ${g.name} and all its posts? This cannot be undone.`)) return; await safe(() => api.deleteGroup(g.id), 'Group deleted'); await loadGroups(); closeModal(); go('/groups') })
  $('#gsave', o).onclick = async () => {
    const f = $('#gf', o); if (!f.reportValidity()) return
    const rec = Object.fromEntries(new FormData(f)); rec.colour = st.colour; if (st.cover_url) rec.cover_url = st.cover_url
    if (g) { await safe(() => api.updateGroup(g.id, rec), 'Group saved'); await loadGroups(); closeModal(); route() }
    else { const id = await safe(() => api.createGroup(rec), 'Group created'); if (id) { await loadGroups(); closeModal(); go('/groups/' + (findGroup(id) ? slug(findGroup(id).name) : id)) } }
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
  async demoLoad(el) { el.disabled = true; el.textContent = 'Loading…'; const r = await safe(() => api.demoLoad(), 'Test data loaded'); if (r) { await loadGroups(); refreshCounts(); } renderDemoCard() },
  async demoClear(el) { if (!confirm('Delete all test data? This removes the sample people and everything they posted. Your real content stays.')) return; el.disabled = true; el.textContent = 'Deleting…'; const r = await safe(() => api.demoClear(), 'Test data deleted'); if (r) { await loadGroups(); refreshCounts() } renderDemoCard() },
  compose: (el) => el.dataset.type === 'shoutout' ? openShoutout({ to: el.dataset.to, groupId: el.dataset.group || (S.route.page === 'g' ? S.route.id : '') }) : openComposer({ type: el.dataset.type || 'update', groupId: el.dataset.group || (S.route.page === 'g' ? S.route.id : ''), to: el.dataset.to }),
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
  watchLive(el) { watchLive(el.dataset.id) },
  unmute(el) { const v = el.closest('.app-live').querySelector('video'); v.muted = false; v.play().catch(() => { }); el.classList.add('hidden') },
  stGo() { studioGo() },
  stEnd() { studioEnd() },
  stMini() { STUDIO.mini = true; renderStudio() },
  stExpand() { STUDIO.mini = false; renderStudio() },
  stClose() { if (STUDIO.t0) { STUDIO.mini = true; renderStudio(); return } STUDIO.host?.stop(); STUDIO.host = null; STUDIO.post = null; $('#studio')?.remove() },
  stMic() { STUDIO.host.setMic(!STUDIO.host.mic); renderStudio() },
  stCam() { STUDIO.host.setCam(!STUDIO.host.cam); renderStudio() },
  async stSource(el) { try { await STUDIO.host.switchTo(el.dataset.k); renderStudio() } catch (e) { toast(el.dataset.k === 'screen' ? 'Screen sharing was cancelled' : 'Camera not available', true) } },
  async stResume(el) { const p = await api.post(el.dataset.id); if (p) openStudio({ post: p }) },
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
    const o = modal(`<div class="hd"><span style="width:38px"></span><h2>Seen by ${l.length}</h2><button class="icon-btn" data-close>${icon('x')}</button></div><div class="bd w-list" style="max-height:60vh;overflow:auto">${l.map(a => `<a class="w-item" href="/people/${a.user?.id}">${avatar(a.user, 36)}<span class="t"><b>${esc(a.user?.full_name)}</b><span>${fmtDate(a.created_at)} ${fmtTime(a.created_at)}</span></span></a>`).join('') || '<p class="muted">No one yet.</p>'}</div>`)
    $('[data-close]', o).onclick = closeModal
  },
  async reactors(el) {
    const l = el.dataset.kind === 'comment' ? await api.commentReactors(el.dataset.id) : await api.reactors(el.dataset.id)
    const counts = {}; l.forEach(r => { const k = rx(r.type).k; counts[k] = (counts[k] || 0) + 1 })
    const tabs = [['all', `All ${l.length}`], ...Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, `${fluent(rx(k).e, 'emj')} ${n}`])]
    const o = modal(`<div class="hd"><div class="rx-tabs">${tabs.map(([k, h], i) => `<button data-k="${k}" class="${i ? '' : 'on'}">${h}</button>`).join('')}</div><button class="icon-btn" data-close>${icon('x')}</button></div><div class="bd w-list" id="rxl" style="max-height:60vh;overflow:auto"></div>`)
    const draw = (k) => { $('#rxl', o).innerHTML = l.filter(r => k === 'all' || rx(r.type).k === k).map(r => `<a class="w-item" href="/people/${r.user?.id}"><span class="av-wrap">${avatar(r.user, 40)}<span class="rx-mini">${fluent(rx(r.type).e, 'emj')}</span></span><span class="t"><b>${esc(r.user?.full_name)}</b><span>${esc(subline(r.user))}</span></span></a>`).join('') }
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
      if (k === 'link') { navigator.clipboard?.writeText(location.origin + '/posts/' + p.id); toast('Link copied') }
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
  async message(el) { const id = await safe(() => api.startChat(el.dataset.u)); if (id) go('/chats/' + id) },
  newChat() {
    const o = modal(`<div class="hd"><span style="width:38px"></span><h2>New message</h2><button class="icon-btn" data-close>${icon('x')}</button></div><div class="bd"><div id="pp"></div>${S.me.role === 'learner' && !setting('learner_dm') ? '<p class="small muted" style="margin-top:10px">Learners can message CHT staff. To talk with classmates, use your course group.</p>' : ''}</div>`)
    $('[data-close]', o).onclick = closeModal
    personPicker($('#pp', o), null, async (p) => { if (!p) return; const id = await safe(() => api.startChat(p.id)); closeModal(); if (id) go('/chats/' + id) })
  },
  editProfile: () => openProfileEditor(),
  async hideOnboard() { await safe(() => api.updateProfile({ onboarded_at: new Date().toISOString() })); S.me.onboarded_at = new Date().toISOString(); $('#onb') && ($('#onb').innerHTML = '') },
  tour: () => openTour(),
  async obOpen() { S.obOpen = true; const o = $('#onb'); if (o) o.innerHTML = await getStartedCard() },
  appearance: () => openAppearance(),
  obShow(el) { $$('.ob-step.done').forEach(x => x.classList.toggle('hidden')); el.lastChild.textContent = el.lastChild.textContent.includes('Show') ? el.lastChild.textContent.replace('Show', 'Hide') : el.lastChild.textContent.replace('Hide', 'Show') },
  meMenu(el) {
    const m = menuAt(el, `<a class="me" href="/people/${S.me.id}">${avatar(S.me, 48)}<span><b>${esc(S.me.full_name)}</b><span class="small muted">See your profile</span></span></a><div class="sep"></div>
      <button data-m="edit">${icon('edit')}Edit profile</button><a href="/saved">${icon('bookmark')}Saved</a>${isAdmin() ? `<a href="/admin">${icon('shield')}Admin centre</a>` : ''}
      <button data-m="guide">${icon('book')}Community guidelines</button><button data-m="theme">${icon('settings')}Appearance</button><button data-m="tour">${icon('info')}Take the tour</button><a href="/guides">${icon('book')}Help and guides</a><div class="sep"></div><button data-m="out">${icon('logout')}Sign out</button>`)
    m.onclick = async (e) => { const b = e.target.closest('[data-m],a'); if (!b) return; closeFloating()
      if (b.dataset.m === 'edit') openProfileEditor()
      if (b.dataset.m === 'guide') A.guidelines(null, { preventDefault() {} })
      if (b.dataset.m === 'tour') openTour()
      if (b.dataset.m === 'theme') openAppearance()
      if (b.dataset.m === 'out') { await api.signOut(); S.me = null; history.pushState({}, '', '/'); renderAuth() } }
  },
  async notifPanel(el) {
    if ($('.panel')) { closeFloating(); return }
    closeFloating()
    const pnl = document.createElement('div'); pnl.className = 'panel'; pnl.innerHTML = `<div class="hd"><h3>Notifications</h3><a class="small" href="/notifications" style="color:var(--teal-3);font-weight:600">See all</a></div><div class="muted small" style="padding:10px">Loading…</div>`
    document.body.appendChild(pnl)
    const list = await api.notifications()
    pnl.innerHTML = `<div class="hd"><h3>Notifications</h3><span><button class="small" data-a="readAll" style="color:var(--teal-3);font-weight:600;margin-right:12px">Mark all read</button><a class="small" href="/notifications" style="color:var(--teal-3);font-weight:600">See all</a></span></div>${notifList(list.slice(0, 15))}`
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
  const link = e.target.closest('a[href^="/"]')
  if (link && !link.target && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0 && !link.hasAttribute('download')) {
    const el2 = link.closest('[data-a]'); if (el2 && el2 === link && A[el2.dataset.a]) A[el2.dataset.a](el2, e)
    e.preventDefault(); closeFloating(); go(link.getAttribute('href')); return
  }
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
  S.openComments.add(f.dataset.post); refreshPost(f.dataset.post); if (STUDIO.post?.id === f.dataset.post && $('#stcm')) loadComments(f.dataset.post, '#stcm')
})
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeFloating(); closeModal(); $('.lightbox')?.remove() } })


// ------------------------------------------------------------------ video and live
function parseVideo(url) {
  if (!url) return null
  let m
  if ((m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/))) return { kind: 'youtube', id: m[1], embed: `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1&rel=0&modestbranding=1&playsinline=1`, thumb: `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg`, label: 'YouTube' }
  if ((m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/))) return { kind: 'vimeo', id: m[1], embed: `https://player.vimeo.com/video/${m[1]}?autoplay=1`, label: 'Vimeo' }
  if (/facebook\.com\/.+\/videos\/|facebook\.com\/watch|fb\.watch|facebook\.com\/reel/.test(url)) return { kind: 'facebook', embed: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&autoplay=true`, label: 'Facebook' }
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
  return `<div class="vid ${v.kind === 'facebook' ? 'fb' : ''}" data-a="playVideo" data-embed="${esc(v.embed)}" role="button" aria-label="Play ${esc(title || 'video')}">${v.thumb ? `<img class="poster" src="${esc(v.thumb)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<div class="shade"></div><span class="play">${icon('play')}</span>
    <div class="vid-bar"><span class="src">${BRAND[v.kind] || icon('video')} ${v.label}</span>${title ? `<span class="ttl">${esc(title)}</span>` : ''}</div></div>`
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
    stage = `<div class="vid live-sched"><div class="vid-center"><span class="live-pill sched">${icon('clock')} Upcoming live${p.live_source && p.live_source !== 'app' ? ' on ' + (LIVE_SOURCES.find(x => x.k === p.live_source)?.n.replace('Microsoft ', '') || '') : ''}</span><b class="lt">${esc(title)}</b>
      <span class="when">${DAYS[d.getDay()]} ${fmtDate(d)} at ${fmtTime(d)}</span><span class="cd" data-start="${d.toISOString()}"></span>
      <button class="btn ${going ? 'btn-light on' : 'btn-light'}" data-a="rsvp" data-id="${p.id}" data-s="${going ? 'no' : 'going'}">${going ? icon('check') + 'Reminder set' : icon('bell') + 'Remind me'}</button><span class="small">${n} interested</span></div></div>`
  } else {
    const src = p.live_source === 'app' ? (st === 'live' ? appLiveStage(p) : '<div class="vid ext"><div class="vid-center"><span class="ext-ico">' + icon('live') + '</span><b>This live has ended</b><span class="small">Lives streamed from CHT Connect are not recorded. The chat is below.</span></div></div>') : v ? videoHTML(v, { title, live: true }) : '<div class="vid ext"><div class="vid-center"><b>No stream link yet</b></div></div>'
    stage = `<div class="live-stage">${src}
      <div class="live-top"><span class="live-pill ${st === 'live' ? 'on' : 'replay'}">${st === 'live' ? '<i></i>LIVE' : icon('play') + 'Replay'}</span>${st === 'live' ? `<span class="watch">${icon('eye')} ${p.views} watching</span>` : `<span class="watch">${p.views} views</span>`}</div></div>`
  }
  const ctl = host ? (st === 'scheduled' ? `<button class="btn btn-sm btn-live" data-a="${p.live_source === 'app' ? 'stResume' : 'liveStatus'}" data-id="${p.id}" data-s="live">${icon('live')} Go live now</button>` : st === 'live' ? (p.live_source === 'app' && STUDIO.post?.id === p.id ? `<button class="btn btn-sm btn-danger" data-a="stEnd">End live</button>` : `<button class="btn btn-sm btn-danger" data-a="liveStatus" data-id="${p.id}" data-s="ended">End live</button>`) : '') : ''
  return `<div class="live-wrap">${stage}<div class="live-info"><div class="li-t"><b>${linkify(title)}</b>${desc ? `<p>${linkify(desc)}</p>` : ''}</div>${ctl}${st === 'live' && S.route.page !== 'post' ? `<a class="btn btn-sm btn-ghost" href="/posts/${p.id}">${icon('video')} Theatre view</a>` : ''}</div></div>`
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

// ------------------------------------------------------------------ in-app live: studio (host) and viewer
const BRAND = {
  youtube: '<svg viewBox="0 0 28 20" width="22" height="16"><rect width="28" height="20" rx="5" fill="#ff0033"/><path d="M11 5.5v9l8-4.5z" fill="#fff"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="12" fill="#1877f2"/><path d="M13.4 19.5v-6.2h2.1l.3-2.4h-2.4V9.4c0-.7.2-1.2 1.2-1.2h1.3V6.1a17 17 0 0 0-1.9-.1c-1.9 0-3.2 1.2-3.2 3.3v1.7H8.7v2.4h2.1v6.2z" fill="#fff"/></svg>',
  teams: '<svg viewBox="0 0 24 24" width="18" height="18"><rect width="24" height="24" rx="5" fill="#5b5fc7"/><path d="M6.5 8h8v1.8h-3.1V17H9.6V9.8H6.5z" fill="#fff"/></svg>',
  app: '<svg viewBox="0 0 24 24" width="18" height="18"><rect width="24" height="24" rx="6" fill="#d92d20"/><circle cx="12" cy="12" r="3" fill="#fff"/><path d="M7.5 16.5a6.4 6.4 0 0 1 0-9M16.5 7.5a6.4 6.4 0 0 1 0 9" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
}
const LIVE_SOURCES = [
  { k: 'app', n: 'Go live from CHT Connect', d: 'Use your camera or share your screen. People watch right here.' },
  { k: 'youtube', n: 'YouTube Live', d: 'Stream from YouTube Studio or OBS and paste the link.' },
  { k: 'facebook', n: 'Facebook Live', d: 'Stream on the CHT Facebook page and paste the video link.' },
  { k: 'teams', n: 'Microsoft Teams', d: 'Town hall or meeting. Shows a Join in Teams button.' },
]
const STUDIO = { host: null, post: null, el: null, mini: false, t0: 0, timer: null }
const VIEWERS = new Map()
function stopViewers(except) { for (const [id, v] of VIEWERS) { if (id !== except) { v.stop(); VIEWERS.delete(id) } } }

async function openStudio({ post = null, rec = null } = {}) {
  if (STUDIO.host && STUDIO.post) { STUDIO.mini = false; return renderStudio() }
  STUDIO.post = post; STUDIO.rec = rec || (post ? { body: post.body } : {})
  STUDIO.host = new LiveHost(api, { onViewers: (n) => { const v = $('#stViewers'); if (v) v.textContent = n; const m = $('#miniViewers'); if (m) m.textContent = n }, onState: (s) => { if (s === 'screen-ended') toast('Screen sharing stopped. Switch back to your camera or share again.', true) } })
  STUDIO.mini = false
  renderStudio()
  try { await STUDIO.host.preview('camera'); attachPreview() }
  catch (e) { $('#stStage') && ($('#stStage').innerHTML = `<div class="st-err">${icon('video')}<b>Camera not available</b><span>Allow camera and microphone access in your browser, or share your screen instead.</span><button class="btn btn-light" data-a="stSource" data-k="screen">${icon('image')} Share my screen</button></div>`) }
}
function attachPreview() {
  if (!STUDIO.host?.stream) return
  for (const v of [$('#stVideo'), $('#miniVideo')]) { if (!v) continue; v.srcObject = STUDIO.host.stream; v.muted = true; v.play().catch(() => { }); v.classList.toggle('mirror', STUDIO.host.kind === 'camera') }
}
function renderStudio() {
  $('#studio')?.remove(); $('#studioMini')?.remove()
  const live = !!STUDIO.t0, h = STUDIO.host, title = (STUDIO.rec.body || '').split('\n')[0]
  if (STUDIO.mini) {
    const m = document.createElement('div'); m.id = 'studioMini'; m.className = 'st-mini'
    m.innerHTML = `<video id="miniVideo" playsinline muted autoplay class="${h.kind === 'camera' ? 'mirror' : ''}"></video><div class="st-mini-top"><span class="live-pill on"><i></i>LIVE</span><span class="watch">${icon('eye')} <span id="miniViewers">${h.viewers()}</span></span></div>
      <div class="st-mini-ft"><button class="icon-btn" data-a="stExpand" aria-label="Open studio">${icon('video')}</button><button class="icon-btn" data-a="stMic" aria-label="Microphone">${icon(h.mic ? 'mic' : 'micOff')}</button><button class="btn btn-sm btn-danger" data-a="stEnd">End</button></div>`
    document.body.appendChild(m); attachPreview(); return
  }
  const o = document.createElement('div'); o.id = 'studio'; o.className = 'studio'
  o.innerHTML = `<div class="st-top"><div class="st-brand">${BRAND.app}<b>Live studio</b></div>
      ${live ? `<span class="live-pill on"><i></i>LIVE</span><span class="st-time" id="stTime">00:00</span><span class="st-viewers">${icon('eye')} <span id="stViewers">${h.viewers()}</span> watching</span>` : '<span class="st-pre">Preview, nobody can see you yet</span>'}
      <span style="flex:1"></span>${live ? `<button class="btn btn-sm st-ghost" data-a="stMini">${icon('chevronL', 'style="transform:rotate(-90deg)"')} Keep browsing</button>` : ''}<button class="icon-btn st-x" data-a="stClose" aria-label="Close">${icon('x')}</button></div>
    <div class="st-body"><div class="st-main"><div class="st-stage" id="stStage"><video id="stVideo" playsinline muted autoplay></video>${!live ? '<div class="st-safe">Your camera preview</div>' : ''}</div>
      <div class="st-bar">
        <button class="st-btn ${h.mic ? '' : 'off'}" data-a="stMic" title="Microphone">${icon(h.mic ? 'mic' : 'micOff')}<span>${h.mic ? 'Mute' : 'Unmute'}</span></button>
        <button class="st-btn ${h.cam ? '' : 'off'}" data-a="stCam" title="Camera">${icon(h.cam ? 'video' : 'videoOff')}<span>${h.cam ? 'Stop video' : 'Start video'}</span></button>
        <button class="st-btn ${h.kind === 'screen' ? 'on' : ''}" data-a="stSource" data-k="${h.kind === 'screen' ? 'camera' : 'screen'}" title="Share screen">${icon('screen')}<span>${h.kind === 'screen' ? 'Back to camera' : 'Share screen'}</span></button>
        <span style="flex:1"></span>
        ${live ? `<button class="btn st-end" data-a="stEnd">End live</button>` : `<button class="btn btn-live st-go" data-a="stGo">${icon('live')} Go live</button>`}
      </div></div>
      <aside class="st-side">${live ? `<div class="st-side-h">Live chat</div><div class="comments live-chat st-chat" id="stcm"></div>` : `
        <div class="field"><label>Title</label><input class="input" id="stTitle" value="${esc(title)}" placeholder="What is this live about?"></div>
        <div class="field"><label>Post to</label><select class="select" id="stGroup">${(isStaff() ? '<option value="">Home feed (everyone)</option>' : '')}${S.groups.filter(g => g.my_status === 'active').map(g => `<option value="${g.id}" ${STUDIO.rec.group_id === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></div>
        <div class="st-tips"><b>Before you go live</b><ul><li>Check your light: face a window or lamp.</li><li>Use headphones to avoid echo.</li><li>Best for up to about 20 viewers at once. For bigger events use YouTube Live.</li><li>The live is not recorded. Your chat stays on the post.</li></ul></div>`}</aside></div>`
  document.body.appendChild(o)
  attachPreview()
  if (live) { loadComments(STUDIO.post.id, '#stcm'); tickStudio() }
  if (STUDIO.post && !live) { $('#stTitle', o).value = title; $('#stGroup', o).value = STUDIO.post.group_id || '' }
}
function tickStudio() { clearInterval(STUDIO.timer); STUDIO.timer = setInterval(() => { const e = $('#stTime'); if (!e) return; const s = Math.floor((Date.now() - STUDIO.t0) / 1000); e.textContent = (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60) }, 1000) }
async function studioGo() {
  const title = $('#stTitle')?.value.trim(); if (!title) return toast('Give your live a title', true)
  const rest = (STUDIO.rec.body || '').split('\n').slice(1).join('\n').trim()
  const body = title + (rest ? '\n' + rest : '')
  let p = STUDIO.post
  if (p) { await safe(() => api.updatePost(p.id, { live_status: 'live', live_started_at: new Date().toISOString(), body })) ; p = await api.post(p.id) }
  else { const gb = $('[data-a=stGo]'); if (gb) { gb.disabled = true; gb.textContent = 'Starting…' } p = await safe(() => withTimeout(api.createPost({ type: 'live', live_source: 'app', live_status: 'live', live_started_at: new Date().toISOString(), body, group_id: $('#stGroup')?.value || null, audience: STUDIO.rec.audience || 'everyone' }), 15000, 'Starting the live')); if (!p && gb) { gb.disabled = false; gb.innerHTML = icon('live') + ' Go live' } }
  if (!p) return
  STUDIO.post = p; STUDIO.t0 = Date.now(); S.posts.set(p.id, p); S.openComments.add(p.id)
  await STUDIO.host.start(p.id)
  toast('You are live')
  renderStudio()
}
async function studioEnd() {
  if (!confirm('End the live for everyone?')) return
  const pid = STUDIO.post?.id
  try { STUDIO.host?.stop() } catch { }
  clearInterval(STUDIO.timer)
  STUDIO.host = null; STUDIO.post = null; STUDIO.t0 = 0
  $('#studio')?.remove(); $('#studioMini')?.remove()
  toast('Live ended')
  if (pid) { await safe(() => withTimeout(api.updatePost(pid, { live_status: 'ended' }), 15000, 'Saving the end of the live')); refreshPost(pid) }
}
window.addEventListener('beforeunload', (e) => { if (STUDIO.t0) { e.preventDefault(); e.returnValue = '' } })

function appLiveStage(p) {
  const hosting = STUDIO.post?.id === p.id && STUDIO.t0
  const mine = p.author_id === S.me.id
  if (hosting) return `<div class="vid app-live hosting"><div class="vid-center"><span class="ext-ico">${icon('live')}</span><b>You are live</b><button class="btn btn-light" data-a="stExpand">${icon('video')} Open studio</button></div></div>`
  if (mine && !hosting) return `<div class="vid app-live"><div class="vid-center"><span class="ext-ico">${icon('live')}</span><b>Your live is not streaming</b><span class="small">Did the page reload? Pick up where you left off.</span><button class="btn btn-light" data-a="stResume" data-id="${p.id}">${icon('video')} Resume broadcast</button></div></div>`
  return `<div class="vid app-live" data-live="${p.id}"><video playsinline autoplay muted></video>
    <div class="al-over"><div class="vid-center"><span class="al-spin"></span><b class="al-msg">${S.route.page === 'post' ? 'Connecting to the live…' : 'Live now'}</b>${S.route.page === 'post' ? '' : `<button class="btn btn-light" data-a="watchLive" data-id="${p.id}">${icon('play')} Watch live</button>`}</div></div>
    <button class="al-sound hidden" data-a="unmute">${icon('volume')} Tap for sound</button></div>`
}
function watchLive(postId) {
  const box = document.querySelector(`.app-live[data-live="${postId}"]`); if (!box || VIEWERS.has(postId)) return
  stopViewers(postId)
  const video = box.querySelector('video'), over = box.querySelector('.al-over'), msg = box.querySelector('.al-msg')
  box.querySelector('[data-a=watchLive]')?.remove()
  const v = new LiveViewer(api, postId, video, { onState: (s) => {
    if (s === 'playing') { over.classList.add('hidden'); box.querySelector('.al-sound').classList.toggle('hidden', !video.muted) }
    if (s === 'waiting') { over.classList.remove('hidden'); msg.textContent = 'Waiting for the host to stream…' }
    if (s === 'ended') { over.classList.remove('hidden'); msg.textContent = 'This live has ended'; box.querySelector('.al-spin')?.remove(); VIEWERS.delete(postId) }
  } })
  VIEWERS.set(postId, v); v.start()
}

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
    { e: 'groups', t: S.me.role === 'learner' ? 'Join your course group' : 'Join your team and course groups', d: 'Groups are where the conversations happen.', done: groups.some(g => ['class', 'team'].includes(g.kind) && g.auto_join !== 'everyone' && g.auto_join !== 'learners'), href: '/groups', b: 'Browse groups' },
    { e: 'megaphone', t: 'Read the welcome announcement', d: 'Tap "I have read this" so we know it reached you.', done: act.acks > 0, href: '/', b: 'Find it' },
    { e: 'like', t: 'React to a post', d: 'Hold the Like button to pick from 30 reactions.', done: act.reactions > 0, href: '/', b: 'Go to feed' },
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
  const next = steps.find(x => !x.done)
  if (!S.obOpen && done >= 2) return `<div class="card ob-mini"><div class="ob-ring sm" style="--p:${pc}"><span>${done}/${steps.length}</span></div><div class="t"><b>${done} of ${steps.length} done, keep going</b><span>Next: ${next.t}</span></div>${next.href ? `<a class="btn btn-sm btn-outline" href="${next.href}">${next.b}</a>` : `<button class="btn btn-sm btn-outline" data-a="${next.a}" ${next.type ? `data-type="${next.type}"` : ''}>${next.b}</button>`}<button class="btn btn-sm btn-ghost" data-a="obOpen">All steps</button><button class="icon-btn" data-a="hideOnboard" aria-label="Hide">${icon('x')}</button></div>`
  return `<div class="card onboard"><div class="ob-h"><div class="ob-ring" style="--p:${pc}"><span>${done}/${steps.length}</span></div><div style="flex:1"><h3>Get started with CHT Connect</h3><p>${done ? 'Nice work. A few more steps and you are all set.' : 'Seven quick steps to set yourself up.'}</p></div>
    <button class="icon-btn" data-a="hideOnboard" aria-label="Hide" title="Hide">${icon('x')}</button></div>
    <div class="ob-list">${[...steps.filter(s => !s.done), ...steps.filter(s => s.done)].map((s, i) => `<div class="ob-step ${s.done ? 'done hidden' : ''}"><span class="ob-e">${icon(s.e)}</span><span class="t"><b>${s.t}</b><span>${s.d}</span></span>
      ${s.done ? `<span class="ob-tick">${icon('check')}</span>` : s.href ? `<a class="btn btn-sm btn-outline" href="${s.href}">${s.b}</a>` : `<button class="btn btn-sm btn-outline" data-a="${s.a}" ${s.type ? `data-type="${s.type}"` : ''}>${s.b}</button>`}</div>`).join('')}</div>
    <div class="ob-f">${done ? `<button data-a="obShow" style="color:var(--teal-3);font-weight:600;margin-right:16px">${icon('check', 'style="width:14px;height:14px;vertical-align:-2px"')} Show ${done} completed</button>` : ''}<a href="/guides">${icon('book', 'style="width:15px;height:15px;vertical-align:-3px"')} Read the CHT Connect guide</a></div></div>`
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
    $('.tour-art', o).innerHTML = TOUR_ART[i] + (i === 3 ? `<div class="tour-rx">${REACTIONS.slice(0, 6).map((r, j) => `<span style="animation-delay:${200 + j * 70}ms">${fluent(r.e, 'emj', r.l)}</span>`).join('')}</div>` : '')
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
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(190px,1fr))">${GUIDES.map(x => `<a class="card guide-card-l" href="/guides/${x.id}"><span class="gi">${icon(x.e)}</span><h4>${x.t}</h4><p>${x.d}</p><span class="go">Read guide ${icon('chevronL', 'style="transform:rotate(180deg);width:14px;height:14px"')}</span></a>`).join('')}</div></div>`
    return
  }
  main.innerHTML = `<div class="feed"><a href="/guides" class="small" style="color:var(--teal-3);font-weight:600">${icon('chevronL', 'style="width:14px;height:14px;vertical-align:-2px"')} All guides</a>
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
S.unseen = {}
const unseenFor = (gid) => S.unseen[gid || ''] || 0
const homeUnseen = () => unseenFor(null) + myGroups().reduce((t, g) => t + unseenFor(g.id), 0)
// coalesce bursts (e.g. many posts arriving at once) into one call every 2 seconds at most
let unseenTimer = null, unseenBusy = false
function refreshUnseen() { if (unseenTimer) return; unseenTimer = setTimeout(async () => { unseenTimer = null; if (unseenBusy) return refreshUnseen(); unseenBusy = true; try { await refreshUnseenNow() } finally { unseenBusy = false } }, 2000) }
async function refreshUnseenNow() {
  const rows = await api.unseen().catch(() => []); S.unseen = {}; rows.forEach(r => S.unseen[r.group_id || ''] = r.n)
  if ($('#left') && S.me?.status === 'active') { $('#left').innerHTML = leftNav(); const h = $('.topnav a[href="/"]'); if (h) { h.querySelector('.dot.new')?.remove(); const n = homeUnseen(); if (n) h.insertAdjacentHTML('beforeend', `<span class="dot new">${n > 99 ? '99+' : n}</span>`) } }
}
async function loadGroups() { S.groups = await api.groups().catch(() => []) }
let countsTimer = null
const refreshCountsSoon = () => { clearTimeout(countsTimer); countsTimer = setTimeout(refreshCounts, 1200) }
async function refreshCounts() {
  const [n, c] = await Promise.all([api.notifications().catch(() => []), api.chats().catch(() => [])])
  S.notifUnread = n.filter(x => !x.read_at).length
  S.chatUnread = c.reduce((s, x) => s + (x.unread || 0), 0)
  if (S.me?.status === 'active' && $('#top')) {
    const r = S.route
    $$('.topright .icon-btn .dot, .topnav .dot, .bottom-nav .dot, .nav .dot').forEach(d => d.remove())
    if (S.notifUnread) { $('.topright [data-a=notifPanel]')?.insertAdjacentHTML('beforeend', `<span class="dot">${S.notifUnread > 99 ? '99+' : S.notifUnread}</span>`); $('.bottom-nav a[href="/notifications"]')?.insertAdjacentHTML('beforeend', `<span class="dot">${S.notifUnread}</span>`); $('.nav a[href="/notifications"]')?.insertAdjacentHTML('beforeend', `<span class="dot count">${S.notifUnread}</span>`) }
    if (S.chatUnread) { $$('a[href="/chats"]').forEach(a => a.insertAdjacentHTML('beforeend', a.closest('.nav') ? `<span class="dot count">${S.chatUnread}</span>` : `<span class="dot">${S.chatUnread}</span>`)) }
    document.title = (S.notifUnread + S.chatUnread ? `(${S.notifUnread + S.chatUnread}) ` : '') + 'CHT Connect'
  }
}
const withTimeout = (p, ms, label) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(label + ' took too long')), ms))])
async function boot() {
  S.openComments.clear(); S.posts.clear()
  try { S.me = await withTimeout(api.session(), 12000, 'Signing in') } catch (e) { console.error(e); if (/too long/.test(e.message)) return window.__chtFail && window.__chtFail(e.message + '. Check your internet connection, then reload.'); S.me = null }
  if (!S.me) return route()
  if (S.me.status !== 'active') return route()
  ;[S.settings] = await withTimeout(Promise.all([api.settings().catch(() => ({})), loadGroups(), loadEmoji()]), 15000, 'Loading your groups').catch(e => { window.__chtFail && window.__chtFail(e.message); throw e })
  if (!new URLSearchParams(location.search).get('theme')) applyTheme(myTheme() || S.settings.theme || 'teal')
  await Promise.all([refreshCounts(), refreshUnseenNow()])
  api.live({
    onNotification: (n) => { refreshCountsSoon(); if (n.type === 'shoutout') toast('You got a shout-out! 🎉') },
    onPost: (p) => {
      if (p.author_id === S.me.id) return
      setTimeout(refreshUnseen, 800)
      if (S.route.page !== 'home') return
      S.pendingNew = (S.pendingNew || 0) + 1
      let pill = $('#newPill'); if (!pill) { pill = document.createElement('button'); pill.id = 'newPill'; pill.className = 'new-pill'; pill.onclick = () => { window.scrollTo({ top: 0, behavior: 'smooth' }); route() }; document.body.appendChild(pill) }
      pill.innerHTML = `${icon('chevronL', 'style="transform:rotate(90deg)"')} ${S.pendingNew} new post${S.pendingNew === 1 ? '' : 's'}`
    },
    onComment: (c) => { if (S.openComments.has(c.post_id) && $('#cm-' + c.post_id)) loadComments(c.post_id); if (STUDIO.post?.id === c.post_id && $('#stcm')) loadComments(c.post_id, '#stcm') },
    onMessage: (m) => { if (S.route.page === 'chats' && m.chat_id === S.chatId) { renderMessages(); api.readChat(m.chat_id) } else refreshCountsSoon(); if (S.route.page === 'chats' && !S.route.id) route() },
  })
  route()
  let seen = false; try { seen = !!localStorage.getItem('cht-connect-tour-' + S.me.id) } catch { }
  if (!S.me.onboarded_at && !seen && !new URLSearchParams(location.search).has('notour')) setTimeout(openTour, 600)
}
window.addEventListener('popstate', route)
upgradeOldLink()
window.__chtStarted = true
api.onAuth((ev) => { if (ev === 'PASSWORD_RECOVERY') { history.replaceState({}, '', '/reset'); renderReset() } else if (ev === 'SIGNED_IN' && !S.me) boot() })
boot()
