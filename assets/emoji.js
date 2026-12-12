// CHT Connect emoji engine: Microsoft Fluent 3D emoji (MIT), Viva Engage style reactions, picker.
const LOCAL = new Set('1f44d 2764-fe0f 1f602 1f389 1f64f 1f622 1f606 1f600 1f642 1f923 1f61c 1f929 1f92a 1f914 1f62e 1f92f 1f628 1f62d 1f631 1f620 1f44c 1f64c 1f4dd 1f494 1f917 2705 1f440 1f9e0 1f3c5 1f3af 1f44f 1f4a1 1f680 1f91d 2b50 1f37d-fe0f 1f3c6 1f44b 1f393 1f4e3 1f4c5 1f4ca 2753 1f4f8 1f465 1f4ac 1f514 1f3e0 1f9d1-200d-1f373 2615 1f378 1f4bc 1f4e2 1f525 1f64b 1f4cc 1f4da 1f9ed 1f31f 1f60a 1f973'.split(' '))
const CDN = 'https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@1.1.0/assets/'
let CODES = null, LIST = null, loading = null

export const codeOf = (e) => [...e].map(c => c.codePointAt(0).toString(16)).join('-')
function resolve(e) {
  const c = codeOf(e)
  for (const k of [c, c.replace(/-fe0f/g, ''), c + '-fe0f']) if (LOCAL.has(k) || (CODES && CODES.has(k))) return k
  return null
}
export const emojiUrl = (code) => (LOCAL.has(code) ? 'assets/emoji/' : CDN) + code + '.webp'
export const fluent = (e, cls = 'emj', alt) => {
  const k = resolve(e)
  return k ? `<img class="${cls}" src="${emojiUrl(k)}" alt="${alt || e}" draggable="false" onerror="this.replaceWith(document.createTextNode(this.alt))">` : e
}

// Viva Engage reaction set: 6 on the bar, 24 more in the full picker
export const REACTIONS = [
  ['like', '👍', 'Like'], ['love', '❤️', 'Love'], ['laugh', '😂', 'Laugh'], ['celebrate', '🎉', 'Celebrate'], ['thanks', '🙏', 'Thank you'], ['sad', '😢', 'Sad'],
  ['excited', '😆', 'Excited'], ['happy', '😀', 'Happy'], ['smile', '🙂', 'Smile'], ['rofl', '🤣', 'Intense laugh'], ['silly', '😜', 'Silly'], ['starstruck', '🤩', 'Starstruck'],
  ['goofy', '🤪', 'Goofy'], ['thinking', '🤔', 'Thinking'], ['surprised', '😮', 'Surprised'], ['mindblown', '🤯', 'Mind blown'], ['scared', '😨', 'Scared'], ['crying', '😭', 'Crying'],
  ['shocked', '😱', 'Shocked'], ['angry', '😠', 'Angry'], ['agree', '👌', 'Agree'], ['praise', '🙌', 'Praise'], ['notes', '📝', 'Taking notes'], ['heartbroken', '💔', 'Heartbroken'],
  ['support', '🤗', 'Support'], ['confirmed', '✅', 'Confirmed'], ['watching', '👀', 'Watching'], ['brain', '🧠', 'Brain'], ['medal', '🏅', 'Medal'], ['bullseye', '🎯', 'Bullseye'],
].map(([k, e, l]) => ({ k, e, l }))
const LEGACY = { haha: 'laugh', clap: 'praise', insightful: 'brain' }
export const rx = (k) => REACTIONS.find(r => r.k === (LEGACY[k] || k)) || REACTIONS[0]

export async function loadEmoji() {
  if (CODES) return
  if (!loading) loading = fetch('assets/emoji-data.json').then(r => r.json()).then(d => { CODES = new Set(d.codes); LIST = d.list }).catch(() => { CODES = new Set(); LIST = [] })
  return loading
}

// Turn emoji in already escaped HTML into Fluent images (skips inside tags)
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null
const PICTO = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u
export function emojify(html, { jumbo = false } = {}) {
  if (!seg || !PICTO.test(html)) return html
  let out = '', inTag = false
  for (const { segment: g } of seg.segment(html)) {
    if (g === '<') inTag = true
    if (!inTag && PICTO.test(g)) out += fluent(g, jumbo ? 'emj jumbo' : 'emj')
    else out += g
    if (g === '>') inTag = false
  }
  return out
}
export function onlyEmoji(text) {
  if (!seg) return false
  const t = String(text || '').trim(); if (!t) return false
  const gs = [...seg.segment(t)].map(s => s.segment).filter(s => s.trim())
  return gs.length <= 3 && gs.every(g => PICTO.test(g))
}

// ------------------------------------------------------------------ picker
const GROUPS = [[0, '😀', 'Smileys'], [1, '👋', 'People'], [3, '🐶', 'Animals and nature'], [4, '🍔', 'Food and drink'], [5, '✈️', 'Travel and places'], [6, '⚽', 'Activities'], [7, '💡', 'Objects'], [8, '❤️', 'Symbols'], [9, '🏁', 'Flags']]
const recentKey = 'cht-connect-recent-emoji'
const getRecent = () => { try { return JSON.parse(localStorage.getItem(recentKey) || '[]') } catch { return [] } }
const addRecent = (e) => { try { localStorage.setItem(recentKey, JSON.stringify([e, ...getRecent().filter(x => x !== e)].slice(0, 24))) } catch { } }

export async function openEmojiPicker(anchor, onPick) {
  document.querySelectorAll('.emoji-pop').forEach(p => p.remove())
  await loadEmoji()
  const pop = document.createElement('div'); pop.className = 'emoji-pop'
  const recent = getRecent()
  pop.innerHTML = `<div class="ep-top"><input class="ep-search" placeholder="Search emoji" aria-label="Search emoji"></div>
    <div class="ep-tabs">${recent.length ? `<button data-g="r" title="Recent">${fluent('🕘', 'emj')}</button>` : ''}${GROUPS.map(([g, e, l]) => `<button data-g="${g}" title="${l}">${fluent(e, 'emj')}</button>`).join('')}</div>
    <div class="ep-body"></div><div class="ep-foot"><span class="ep-prev"></span></div>`
  document.body.appendChild(pop)
  const r = anchor.getBoundingClientRect()
  const W = Math.min(352, innerWidth - 16), H = 400
  pop.style.width = W + 'px'
  pop.style.left = Math.max(8, Math.min(r.left, innerWidth - W - 8)) + 'px'
  pop.style.top = (r.top > H + 16 ? r.top - H - 8 : Math.min(r.bottom + 8, innerHeight - H - 8)) + 'px'
  const body = pop.querySelector('.ep-body')
  const cell = ([e, n]) => `<button class="ep-e" data-e="${e}" title="${n}"><img loading="lazy" src="${emojiUrl(resolve(e))}" alt="${e}" onerror="this.replaceWith(document.createTextNode(this.alt))"></button>`
  const drawAll = () => {
    body.innerHTML = (recent.length ? `<div class="ep-h" id="ep-r">Recent</div><div class="ep-grid">${recent.map(e => cell([e, ''])).join('')}</div>` : '') +
      GROUPS.map(([g, , l]) => `<div class="ep-h" id="ep-${g}">${l}</div><div class="ep-grid">${LIST.filter(x => x[2] === g).map(cell).join('')}</div>`).join('')
  }
  drawAll()
  pop.querySelector('.ep-search').oninput = (ev) => {
    const q = ev.target.value.trim().toLowerCase()
    if (!q) return drawAll()
    const hits = LIST.filter(x => x[1].includes(q) || x[3].includes(q)).slice(0, 120)
    body.innerHTML = hits.length ? `<div class="ep-grid">${hits.map(cell).join('')}</div>` : '<div class="ep-none">No emoji found</div>'
  }
  pop.querySelectorAll('.ep-tabs button').forEach(b => b.onclick = () => { const t = pop.querySelector('#ep-' + b.dataset.g); t && body.scrollTo({ top: t.offsetTop - body.offsetTop, behavior: 'smooth' }) })
  body.addEventListener('mouseover', (ev) => { const b = ev.target.closest('.ep-e'); if (b) pop.querySelector('.ep-prev').innerHTML = `${fluent(b.dataset.e, 'emj')} <span>${b.title || ''}</span>` })
  body.addEventListener('click', (ev) => { const b = ev.target.closest('.ep-e'); if (!b) return; addRecent(b.dataset.e); onPick(b.dataset.e); if (!ev.shiftKey) pop.remove() })
  setTimeout(() => {
    const close = (ev) => { if (!pop.contains(ev.target) && ev.target !== anchor && !anchor.contains(ev.target)) { pop.remove(); document.removeEventListener('mousedown', close) } }
    document.addEventListener('mousedown', close)
  })
  pop.querySelector('.ep-search').focus()
}

export function insertAtCursor(el, text) {
  const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? el.value.length
  el.value = el.value.slice(0, s) + text + el.value.slice(e)
  el.selectionStart = el.selectionEnd = s + text.length
  el.focus(); el.dispatchEvent(new Event('input', { bubbles: true }))
}
