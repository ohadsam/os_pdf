// "What I changed lately": a short per-device list of saved edits (file name, when, what kinds of changes). No file contents are kept, only counts.
import { readJson, writeJson } from './store.js';
const KEY = 'editlog', MAX = 30;
/** @param {{kind:string,mark?:string}[]} items @returns {Record<string,number>} counts by kind (marks split by tool) */
export function summarize(items) { const out = {}; for (const i of Array.isArray(items) ? items : []) { const k = i.kind === 'mark' ? `mark-${/^[a-z]{1,8}$/.test(i.mark || '') ? i.mark : 'x'}` : /^[a-z]{1,12}$/.test(i.kind || '') ? i.kind : 'other'; out[k] = (out[k] || 0) + 1; } return out; }
export const loadEdits = () => (Array.isArray(readJson(KEY, [])) ? readJson(KEY, []) : []).filter((e) => e && typeof e.name === 'string' && typeof e.at === 'number' && e.counts && typeof e.counts === 'object').slice(0, MAX);
export function recordEdit(name, items, now = Date.now()) { const list = loadEdits(); list.unshift({ name: String(name).slice(0, 80), at: now, counts: summarize(items) }); writeJson(KEY, list.slice(0, MAX)); }
export const clearEdits = () => writeJson(KEY, []);
