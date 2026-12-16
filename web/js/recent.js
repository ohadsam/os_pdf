// Recent files (opt-in per device, on by default): the last few opened PDFs are kept in this browser's IndexedDB so "Continue where I stopped" works after a restart.
// Size-capped, never leaves the device, wiped by Settings -> Privacy. A failure here never blocks opening a file.
import { pinnedIds } from './recentmeta.js';
const DB = 'pdfos-recent', STORE = 'files', MAX_FILES = 8, MAX_TOTAL = 60e6, MAX_ONE = 25e6;
const open = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = (tx) => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error); });
const all = (db) => new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); });
export const recentId = (name, size) => `${String(name).slice(0, 120)}:${size}`;
/** Pure: which entries to drop so at most MAX_FILES / MAX_TOTAL bytes stay (oldest first). */
export function evict(list, maxFiles = MAX_FILES, maxTotal = MAX_TOTAL, pinned = new Set()) {
  const keep = list.slice().sort((a, b) => (pinned.has(b.id) ? 1 : 0) - (pinned.has(a.id) ? 1 : 0) || b.at - a.at), drop = []; let total = 0;
  keep.forEach((e, i) => { total += e.size; if (i >= maxFiles || total > maxTotal) drop.push(e.id); }); return drop;
}
export async function remember(name, bytes) {
  if (bytes.length > MAX_ONE) return null; const id = recentId(name, bytes.length);
  try {
    const db = await open(), old = (await all(db)).find((e) => e.id === id), tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put({ id, name: String(name).slice(0, 120), size: bytes.length, at: Date.now(), page: old?.page || 1, blob: new Blob([bytes], { type: 'application/pdf' }) }); await done(tx);
    const tx2 = db.transaction(STORE, 'readwrite'); for (const d of evict(await all(db), MAX_FILES, MAX_TOTAL, pinnedIds())) tx2.objectStore(STORE).delete(d); await done(tx2); db.close(); return { id, page: old?.page || 1 };
  } catch { return null; }
}
/** Pure: ids older than `days` days (0 = keep forever). */
export const stale = (list, days, now = Date.now()) => (days > 0 ? list.filter((e) => now - e.at > days * 864e5).map((e) => e.id) : []);
export async function recentList(days = 0) { try { const db = await open(); let l = await all(db); const old = stale(l, days); if (old.length) { const tx = db.transaction(STORE, 'readwrite'); for (const id of old) tx.objectStore(STORE).delete(id); await done(tx); l = l.filter((e) => !old.includes(e.id)); } db.close(); return l.sort((a, b) => b.at - a.at).map(({ id, name, size, at, page }) => ({ id, name, size, at, page })); } catch { return []; } }
export async function recentLoad(id) { try { const db = await open(), l = (await all(db)).find((e) => e.id === id); db.close(); return l ? { name: l.name, page: l.page, bytes: new Uint8Array(await l.blob.arrayBuffer()) } : null; } catch { return null; } }
export async function recentPage(id, page) { try { const db = await open(), e = (await all(db)).find((x) => x.id === id); if (e) { e.page = page; const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(e); await done(tx); } db.close(); } catch { /* ignore */ } }
export async function recentClear() { try { const db = await open(), tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).clear(); await done(tx); db.close(); } catch { /* ignore */ } }
