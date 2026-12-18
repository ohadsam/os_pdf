// Home tiles: the ones used most float up, and the person can hide the ones they never use. Pure ordering helpers (no DOM) + the two small stored lists.
import { readJson, writeJson } from './store.js';
const MIN_USES = 2; // a tile only moves after it was used twice, so the screen does not jump around
/** @param {string[]} ids default order @param {Record<string,number>} use @param {string[]} hidden @returns {string[]} ids to show, most used first (ties keep the default order) */
export function orderTiles(ids, use = {}, hidden = []) {
  const n = (id) => (use[id] >= MIN_USES ? use[id] : 0);
  return ids.map((id, i) => [id, i]).filter(([id]) => !hidden.includes(id)).sort((a, b) => n(b[0]) - n(a[0]) || a[1] - b[1]).map(([id]) => id);
}
export const tileUse = () => { const u = readJson('tileUse', {}); return Object.fromEntries(Object.entries(u).filter(([k, v]) => /^[a-z]{2,12}$/.test(k) && Number.isFinite(v)).map(([k, v]) => [k, Math.min(9999, Math.max(0, v | 0))])); };
export const countTile = (id) => { const u = tileUse(); u[id] = (u[id] || 0) + 1; writeJson('tileUse', u); };
export const hiddenTiles = () => { const a = readJson('tileHide', []); return (Array.isArray(a) ? a : []).filter((x) => typeof x === 'string' && /^[a-z]{2,12}$/.test(x)).slice(0, 30); };
export const setHiddenTiles = (a) => writeJson('tileHide', a);
export const resetTiles = () => { writeJson('tileUse', {}); writeJson('tileHide', []); };
