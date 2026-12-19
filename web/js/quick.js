// "My shortcuts": the person's own short list of actions shown as small buttons on the home screen. Pure helpers + the stored list (ids from searchIndex.js) and the show/hide switch.
import { readJson, writeJson } from './store.js';
export const QUICK_MAX = 12;
export const QUICK_DEFAULT = ['write', 'convert', 'organize', 'stamp', 'imgedit', 'print'];
/** @param {unknown} list @param {string[]} known ids that exist @returns {string[]} clean list: known ids only, no repeats, at most QUICK_MAX */
export function cleanQuick(list, known) { const ok = new Set(known), out = []; for (const x of Array.isArray(list) ? list : []) if (typeof x === 'string' && ok.has(x) && !out.includes(x)) out.push(x); return out.slice(0, QUICK_MAX); }
/** Moves the item at index i by d places (-1 up, +1 down); returns a new list. */
export function moveItem(list, i, d) { const a = [...list], j = i + d; if (i < 0 || i >= a.length || j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; }
export const getQuick = (known) => { const v = readJson('quick', null); return cleanQuick(Array.isArray(v) ? v : QUICK_DEFAULT, known); };
export const setQuick = (list) => writeJson('quick', list);
export const quickShown = () => readJson('quickOn', { on: true }).on !== false;
export const setQuickShown = (on) => writeJson('quickOn', { on: !!on });
