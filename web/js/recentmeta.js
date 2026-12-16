// Tags and pins for the recent files, and the pure helpers for "search inside my files". Only small labels are stored (this device, localStorage); the files stay where they are.
import { readJson, writeJson } from './store.js';
export const TAGS = ['bills', 'home', 'work', 'personal'];
const KEY = 'recmeta';
const clean = (m) => { const out = {}; for (const [id, v] of Object.entries(m && typeof m === 'object' ? m : {})) { const e = { ...(v?.pin === true ? { pin: true } : {}), ...(TAGS.includes(v?.tag) ? { tag: v.tag } : {}) }; if (e.pin || e.tag) out[String(id).slice(0, 160)] = e; } return out; };
export const getMeta = () => clean(readJson(KEY, {}));
export function setMeta(id, patch) { const m = getMeta(), e = { ...(m[id] || {}), ...patch }; if (!e.pin) delete e.pin; if (!e.tag) delete e.tag; if (e.pin || e.tag) m[id] = e; else delete m[id]; writeJson(KEY, clean(m)); return m; }
export const pinnedIds = () => new Set(Object.entries(getMeta()).filter(([, v]) => v.pin).map(([k]) => k));
/** Pinned first, then newest; optionally only one tag. */
export function view(list, meta, tag = '') { return list.filter((e) => !tag || meta[e.id]?.tag === tag).sort((a, b) => (meta[b.id]?.pin ? 1 : 0) - (meta[a.id]?.pin ? 1 : 0) || b.at - a.at); }
/** A short piece of `text` around the first match of `q` (case-insensitive), or ''. */
export function snippet(text, q, span = 40) { const s = String(text).replace(/\s+/g, ' '), i = s.toLowerCase().indexOf(String(q).toLowerCase()); if (i < 0 || !q) return ''; return `${i > span ? '…' : ''}${s.slice(Math.max(0, i - span), i + q.length + span)}${i + q.length + span < s.length ? '…' : ''}`; }
/** pages = array of page texts. @returns {{page:number, snip:string}[]} at most `max` hits. */
export function matchPages(pages, q, max = 3) { const out = []; for (let i = 0; i < pages.length && out.length < max; i++) { const snip = snippet(pages[i], q); if (snip) out.push({ page: i + 1, snip }); } return out; }
