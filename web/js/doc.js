// The document currently open (bytes, pdf.js handle, additions made in the editor) and file intake (picker, drag-drop, "open with"). UI-free except the hidden file input.
import { openPdf, MAX_BYTES } from './pdf/engine.js';
import { takeIncoming } from './native.js';
import { remember } from './recent.js';
import { getRecent } from './store.js';
export const cur = { locked: false, recentId: '', name: '', bytes: null, pdf: null, items: [], form: {}, signFlow: false, sizes: [], jump: 0, merge: null, find: null };
export const hasDoc = () => !!cur.pdf;
export function closeDoc() { try { cur.pdf?.destroy(); } catch { /* already gone */ } cur.name = ''; cur.bytes = null; cur.pdf = null; cur.items = []; cur.form = {}; cur.sizes = []; cur.find = null; }
/** Opens PDF bytes as the current document. askPassword(retry) -> Promise<string|null>. */
/** `priv.next`: the next opened file is not added to the recent list ("Open privately"). */
export const priv = { next: false };
export async function openDoc(name, bytes, askPassword) {
  let asked = false; const pdf = await openPdf(bytes, askPassword ? (r) => { asked = true; return askPassword(r); } : askPassword); closeDoc(); cur.locked = asked;
  cur.name = name; cur.bytes = bytes; cur.pdf = pdf; cur.items = []; cur.recentId = '';
  if (getRecent() && !priv.next) remember(name, bytes).then((r) => { if (r && cur.bytes === bytes) { cur.recentId = r.id; if (r.page > 1 && !cur.jump) cur.jump = r.page; } });
  return cur;
}
/** Opens the system file picker (must be called from a tap). Resolves to File[] ([] when cancelled). */
export function pickFiles({ accept = '', multiple = false, capture = '' } = {}) {
  return new Promise((res) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; if (capture) i.setAttribute('capture', capture); i.hidden = true; document.body.append(i);
    i.addEventListener('change', () => { const f = [...i.files]; i.remove(); res(f); }); i.addEventListener('cancel', () => { i.remove(); res([]); });
    i.click();
  });
}
export async function readFile(file) {
  if (file.size > MAX_BYTES) throw new Error('too-big');
  return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
}
/** Files handed over by Android ("Open with" / "Share to", one or several): fetched from the app's own origin, returned as File objects. [] when none. */
export async function readIncoming() {
  const out = []; let total = 0;
  for (const inc of takeIncoming()) {
    if (inc && inc.scan === true) out.scan = true; // picked from the "Scan with pdfOS" entry
    if (!inc || !/^https:\/\/appassets\.androidplatform\.net\/_incoming\/\d+$/.test(inc.url)) continue;
    try {
      const r = await fetch(inc.url); if (!r.ok) continue; const bytes = new Uint8Array(await r.arrayBuffer()); total += bytes.length;
      if (bytes.length > MAX_BYTES || total > 4 * MAX_BYTES) continue;
      out.push(new File([bytes], String(inc.name || 'file').slice(0, 120), { type: /^[\w.+-]+\/[\w.+-]+$/.test(inc.mime || '') ? inc.mime : '' }));
    } catch { /* skip this one */ }
  }
  return out;
}
