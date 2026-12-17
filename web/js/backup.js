// Backup and restore of this device's preferences, profiles, signatures and templates as one small JSON file. Pure apart from localStorage. Files in "recent" and the seal key are NOT included.
const PREFIX = 'pdfos.', SKIP = new Set(['seenVersion', 'lastCheck', 'skipVersion', 'tour', 'lock']), MAX_TOTAL = 6e6, MAX_ONE = 3e6, KEY_OK = /^[A-Za-z0-9._-]{1,40}$/;
const isJson = (s) => { try { JSON.parse(s); return true; } catch { return false; } };
/** @param {Storage|{length:number,key:(i:number)=>string|null,getItem:(k:string)=>string|null}} st @returns {{app:string, v:number, at:string, data:Record<string,string>}} */
export function buildBackup(st = localStorage, now = new Date()) {
  const data = {}; for (let i = 0; i < st.length; i++) { const k = st.key(i); if (!k || !k.startsWith(PREFIX)) continue; const name = k.slice(PREFIX.length); if (SKIP.has(name) || !KEY_OK.test(name)) continue; const v = st.getItem(k); if (typeof v === 'string' && v.length <= MAX_ONE) data[name] = v; }
  return { app: 'pdfOS', v: 1, at: now.toISOString().slice(0, 10), data };
}
/** Checks a backup file's text. @returns {{ok:true, data:Record<string,string>}|{ok:false, error:'bad'|'big'}} */
export function parseBackup(text) {
  if (typeof text !== 'string' || text.length > MAX_TOTAL * 1.4) return { ok: false, error: 'big' };
  let o; try { o = JSON.parse(text); } catch { return { ok: false, error: 'bad' }; }
  if (!o || o.app !== 'pdfOS' || o.v !== 1 || !o.data || typeof o.data !== 'object') return { ok: false, error: 'bad' };
  const data = {}; let total = 0; for (const [k, v] of Object.entries(o.data)) { if (!KEY_OK.test(k) || SKIP.has(k) || typeof v !== 'string' || v.length > MAX_ONE) continue; if (k !== 'lang' && k !== 'theme' && !isJson(v) && v.length > 40) continue; total += v.length; if (total > MAX_TOTAL) return { ok: false, error: 'big' }; data[k] = v; }
  return Object.keys(data).length ? { ok: true, data } : { ok: false, error: 'bad' };
}
/** Writes the checked entries (replacing the same keys). @returns {number} entries written */
export function restoreBackup(data, st = localStorage) { let n = 0; for (const [k, v] of Object.entries(data)) { try { st.setItem(PREFIX + k, v); n++; } catch { /* storage full: keep what fits */ } } return n; }
