// Saved templates (signature, picture/stamp, fixed text, personal fields, date): stored only on this device, sanitised on read, size-capped.
// Pure apart from the store. A template: {id, kind:'signature'|'image'|'text'|'date', name, field?, value?, data?}. Must not touch the DOM.
import { readJson, writeJson, getProfile } from './store.js';
import { FIELD_KINDS } from './pdf/fields.js';
import { ALIGNS } from './pdf/textlayout.js';
export const PROFILES = ['me', 'partner', 'work'];
export const MAX_TEMPLATES = 40, MAX_IMG_CHARS = 260000, MAX_TEXT = 600;
const KINDS = ['signature', 'handwriting', 'fingerprint', 'image', 'text', 'date']; // handwriting / fingerprint: drawn pictures like a signature
const num = (v, lo, hi, d) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d);
/** Look of a text/picture template (size, bold, alignment, colour, box width) - sanitised like everything else. */
const sanitizeStyle = (s) => (s && typeof s === 'object' ? { size: num(s.size, 6, 96, 14), bold: s.bold === true, italic: s.italic === true, align: ALIGNS.includes(s.align) ? s.align : 'auto', color: /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : '#111111', w: num(s.w, 0, 0.95, 0) } : null);
const IMG = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‎‏‪-‮⁦-⁩]/g, '').slice(0, n);
export function sanitizeTemplate(t) {
  if (!t || typeof t !== 'object' || !KINDS.includes(t.kind)) return null;
  const id = typeof t.id === 'string' && /^[a-z0-9]{4,24}$/.test(t.id) ? t.id : null; if (!id) return null;
  const out = { id, kind: t.kind, name: clean(t.name, 60).trim() || t.kind, profile: PROFILES.includes(t.profile) ? t.profile : 'me' };
  if (['signature', 'handwriting', 'fingerprint', 'image'].includes(t.kind)) { if (typeof t.data !== 'string' || t.data.length > MAX_IMG_CHARS || !IMG.test(t.data)) return null; out.data = t.data; out.w = num(t.w, 0.04, 0.95, t.kind === 'signature' ? 0.3 : t.kind === 'handwriting' ? 0.4 : t.kind === 'fingerprint' ? 0.1 : 0.25); }
  if (t.kind === 'text') { out.value = clean(t.value, MAX_TEXT); out.field = FIELD_KINDS.includes(t.field) ? t.field : 'other'; if (out.field === 'signature' || out.field === 'fingerprint') out.field = 'other'; const st = sanitizeStyle(t.style); if (st) out.style = st; }
  if (t.kind === 'date') out.field = 'date';
  return out;
}
/** Templates that fit a detected blank of this kind, best first (same field, then the rest of that family). */
export const inProfile = (list = getTemplates(), p = getProfile()) => list.filter((x) => (x.profile || 'me') === p);
export function matchesFor(kind, list = inProfile()) {
  const pick = (f) => list.filter(f);
  if (kind === 'signature') return pick((x) => x.kind === 'signature');
  if (kind === 'fingerprint') return pick((x) => x.kind === 'fingerprint');
  if (kind === 'date') return pick((x) => x.kind === 'date');
  if (kind === 'image') return pick((x) => x.kind === 'image');
  return [...pick((x) => x.kind === 'text' && x.field === kind), ...pick((x) => x.kind === 'handwriting')]; // a handwritten note fits any text blank
}
export const getTemplates = () => { const a = readJson('templates', []); return (Array.isArray(a) ? a : []).map(sanitizeTemplate).filter(Boolean).slice(0, MAX_TEMPLATES); };
const save = (list) => writeJson('templates', list);
export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
/** @returns {'ok'|'full'|'invalid'|'storage'} */
export function addTemplate(t) {
  const list = getTemplates(); if (list.length >= MAX_TEMPLATES) return 'full';
  const s = sanitizeTemplate({ profile: getProfile(), ...t, id: newId() }); if (!s) return 'invalid';
  return save([...list, s]) ? 'ok' : 'storage';
}
export function updateTemplate(id, patch) { const list = getTemplates().map((x) => (x.id === id ? sanitizeTemplate({ ...x, ...patch, id }) || x : x)); return save(list); }
export const removeTemplate = (id) => save(getTemplates().filter((x) => x.id !== id));
export const clearTemplates = () => save([]);
/** Personal fields for auto-fill: {name,email,phone,id,address,...} from the text templates (first one per field wins). */
export function profileFrom(list = inProfile()) { const p = {}; for (const t of list) if (t.kind === 'text' && t.field !== 'other' && !(t.field in p) && t.value) p[t.field] = t.value; return p; }
export const firstOf = (kind, list = inProfile()) => list.find((t) => t.kind === kind) || null;
/** Decode a data URL to bytes + mime (templates only ever hold png/jpeg). */
export function dataToBytes(d) { const m = /^data:(image\/(?:png|jpeg));base64,(.+)$/.exec(d); if (!m) return null; const bin = atob(m[2]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return { bytes: u, mime: m[1] }; }

/** Backup file (JSON text) of every template; kept on the device unless the person shares it. */
export const exportTemplates = () => JSON.stringify({ app: 'pdfos', kind: 'templates', v: 1, templates: getTemplates() });
/** Merges a backup into the saved templates (skips duplicates, respects the limit). @returns {{added:number, skipped:number}|null} null = not a pdfOS backup */
export function importTemplates(text) {
  let d; try { if (String(text).length > 14e6) return null; d = JSON.parse(text); } catch { return null; }
  if (!d || d.app !== 'pdfos' || d.kind !== 'templates' || !Array.isArray(d.templates)) return null;
  const list = getTemplates(), key = (x) => `${x.kind}|${x.field || ''}|${x.name}|${x.value || ''}|${(x.data || '').slice(-64)}`, have = new Set(list.map(key)); let added = 0, skipped = 0;
  for (const raw of d.templates.slice(0, 200)) {
    const s = sanitizeTemplate({ ...raw, id: newId() }); if (!s || have.has(key(s)) || list.length >= MAX_TEMPLATES) { skipped++; continue; }
    list.push(s); have.add(key(s)); added++;
  }
  if (!save(list)) return null; return { added, skipped };
}
