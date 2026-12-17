// "Hide sensitive details in a picture": pick a picture, read it on the device (OCR), black out ID numbers, cards, e-mails and phones, let the person tap boxes on/off, save a new picture.
import { h, toast, baseName } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { pickFiles, readFile } from '../doc.js';
import { openSheet, confirmSheet } from './sheet.js';
import { resultSheet } from './shareSheet.js';
import { checkImage } from '../convert/scan.js';
import { sensitiveWords } from '../pdf/imgredact.js';
export async function imageRedactFlow(manual = false) {
  const f = (await pickFiles({ accept: 'image/png,image/jpeg' }))[0]; if (!f) return;
  let r, bmp; try { r = await readFile(f); checkImage(r.bytes.subarray(0, 4194304)); bmp = await createImageBitmap(new Blob([r.bytes])); } catch { toast(t('err.image')); return; }
  const png = r.bytes[0] === 0x89, mime = png ? 'image/png' : 'image/jpeg', k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
  const full = document.createElement('canvas'); full.width = Math.round(bmp.width * k); full.height = Math.round(bmp.height * k); const g = full.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, full.width, full.height); g.drawImage(bmp, 0, 0, full.width, full.height); bmp.close?.();
  if (!manual && !(await confirmSheet({ title: t('ir.title'), text: t('ir.text'), ok: t('or.go'), cancel: t('cancel') }))) return;
  const bar = h('i'), wait = openSheet(() => [h('h2', null, t('ir.title')), h('div', { class: 'progress', role: 'progressbar', 'aria-label': t('ir.title') }, bar)], { label: t('ir.title') }); let words = [];
  if (manual) wait.close(); else try { const { recognize } = await import('../convert/ocr.js'), blob = await new Promise((res) => full.toBlob(res, 'image/png')); words = (await recognize([blob], { detail: true, langs: getLanguage() === 'he' ? 'heb+eng' : 'eng+heb', onProgress: (i, n) => { bar.style.inlineSize = `${Math.round((i / n) * 100)}%`; } }))[0].words; } catch { wait.close(); toast(t('err.convert')); return; }
  wait.close(); const strokes = [], WID = [0.02, 0.04, 0.08]; let wi = 1;
  const boxes = sensitiveWords(words).map((i) => ({ ...words[i], on: true }));
  if (!manual && !boxes.length) toast(t('ir.none'));
  const view = document.createElement('canvas'); view.className = 'ir-view'; view.setAttribute('role', 'img'); view.setAttribute('aria-label', t('ir.title'));
  const lw = (w) => Math.max(6, Math.round(Math.max(full.width, full.height) * w)), paint = (v) => { v.fillStyle = '#000'; v.strokeStyle = '#000'; v.lineCap = 'round'; v.lineJoin = 'round'; for (const st of strokes) { v.lineWidth = st.w; v.beginPath(); st.pts.forEach(([x, y], i) => (i ? v.lineTo(x, y) : v.moveTo(x, y))); if (st.pts.length === 1) v.lineTo(st.pts[0][0] + 0.1, st.pts[0][1]); v.stroke(); } };
  const draw = () => { view.width = full.width; view.height = full.height; const v = view.getContext('2d'); v.drawImage(full, 0, 0); for (const b of boxes) { const pad = 3; v.fillStyle = b.on ? '#000' : 'rgba(220,40,40,.25)'; v.fillRect(b.x0 - pad, b.y0 - pad, b.x1 - b.x0 + 2 * pad, b.y1 - b.y0 + 2 * pad); if (!b.on) { v.strokeStyle = '#c62828'; v.lineWidth = 3; v.strokeRect(b.x0 - pad, b.y0 - pad, b.x1 - b.x0 + 2 * pad, b.y1 - b.y0 + 2 * pad); } } paint(v); };
  const at = (e) => { const q = view.getBoundingClientRect(); return [((e.clientX - q.left) / q.width) * view.width, ((e.clientY - q.top) / q.height) * view.height]; }; let cur = null, moved = false, down = null;
  view.style.touchAction = 'none';
  view.addEventListener('pointerdown', (e) => { view.setPointerCapture(e.pointerId); down = at(e); moved = false; cur = { w: lw(WID[wi]), pts: [down] }; });
  view.addEventListener('pointermove', (e) => { if (!cur) return; const p = at(e); if (!moved && Math.hypot(p[0] - down[0], p[1] - down[1]) < view.width * 0.01) return; if (!moved) { moved = true; strokes.push(cur); } cur.pts.push(p); draw(); });
  const up = () => { if (!cur) return; if (!moved) { const [x, y] = down, b = boxes.find((c) => x >= c.x0 - 6 && x <= c.x1 + 6 && y >= c.y0 - 6 && y <= c.y1 + 6); if (b) { b.on = !b.on; draw(); } else if (manual || !boxes.length) { strokes.push({ w: cur.w, pts: [down] }); draw(); } } cur = null; };
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', () => { cur = null; });
  draw();
  openSheet((close) => [h('h2', null, t('ir.title')), h('p', { class: 'muted' }, t(boxes.length ? 'ir.found' : 'ir.manual', { n: boxes.length })), view, h('div', { class: 'seg', role: 'group', 'aria-label': t('ir.marker') }, ...[['m.w1', 0], ['m.w2', 1], ['m.w3', 2]].map(([k, i]) => { const b = h('button', { class: 'btn btn-ghost', type: 'button', 'aria-pressed': String(i === wi), onclick: () => { wi = i; b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); } }, t(k)); return b; }), h('button', { class: 'btn btn-ghost', type: 'button', id: 'ir-undo', onclick: () => { strokes.pop(); draw(); } }, icon('undo'), t('e.undo'))), h('div', { class: 'actions' },
    h('button', { class: 'btn btn-primary', type: 'button', id: 'ir-save', onclick: async () => { const on = boxes.filter((b) => b.on); if (!on.length && !strokes.length) { toast(t('ir.noneOn')); return; } const out = document.createElement('canvas'); out.width = full.width; out.height = full.height; const o = out.getContext('2d'); o.drawImage(full, 0, 0); o.fillStyle = '#000'; for (const b of on) o.fillRect(b.x0 - 3, b.y0 - 3, b.x1 - b.x0 + 6, b.y1 - b.y0 + 6); paint(o); const blob = await new Promise((res) => out.toBlob(res, mime, 0.92)); close(); resultSheet({ bytes: new Uint8Array(await blob.arrayBuffer()), name: `${baseName(f.name)}-hidden.${png ? 'png' : 'jpg'}`, mime }, { title: t('ir.ready') }); } }, icon('shield'), t('ir.save')),
    h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('ir.title') });
}
