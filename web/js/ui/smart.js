// "Smart" helpers that work on the open file, on the device: a short summary, hiding personal details, and fixing a scan that is upside down or sideways.
import { h, toast, baseName } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { cur } from '../doc.js';
import { go } from '../router.js';
import { openSheet, confirmSheet } from './sheet.js';
import { run } from './viewer.js';
import { anim } from './art.js';
import { textItems, pagesToBlobs } from '../pdf/engine.js';
import { summarize } from '../pdf/summary.js';
import { kindsIn } from '../pdf/sensitive.js';
import { orientScore, bestTurn, turnPages } from '../pdf/orient.js';
const rid = () => Math.random().toString(36).slice(2, 9);
export async function summarySheet() {
  const busy = h('p', { class: 'muted', role: 'status' }, t('sm.reading')), body = h('div'); openSheet((close) => [h('h2', null, t('sm.title')), busy, body, h('div', { class: 'actions', id: 'sm-actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('sm.title') });
  let text = ''; try { const pages = Array.from({ length: Math.min(cur.pdf.numPages, 40) }, (_, i) => i + 1), items = await textItems(cur.pdf, pages); const { groupLines } = await import('../pdf/textedit.js'); text = pages.map((n) => groupLines(items.filter((i) => i.page === n)).map((l) => l.str).join(' ')).join('\n'); } catch { /* unreadable */ }
  busy.remove(); const pts = summarize(text, 3); if (!pts.length) { body.append(h('p', { class: 'note' }, t('sm.none'))); return; }
  body.append(h('p', { class: 'muted' }, t('sm.hint')), h('ul', { class: 'sm-list' }, ...pts.map((x) => h('li', { dir: 'auto' }, x))));
  document.getElementById('sm-actions')?.prepend(h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(pts.join('\n')); toast(t('hl.copied')); } catch { toast(t('pc.denied')); } } }, icon('copy'), t('hl.copy')));
}
/** Marks every text piece that looks like an ID number, card, e-mail, phone or IBAN with a black-out box and opens the editor so the person can review (remove boxes they do not want) and save. */
export async function sensitiveFlow() {
  const items = await textItems(cur.pdf, Array.from({ length: Math.min(cur.pdf.numPages, 100) }, (_, i) => i + 1)), marks = [], kinds = {};
  for (const it of items) { const k = kindsIn(it.str); if (!k.length || !cur.sizes[it.page - 1]) continue; k.forEach((x) => { kinds[x] = (kinds[x] || 0) + 1; }); const s = cur.sizes[it.page - 1], pad = 1.5;
    marks.push({ id: rid(), kind: 'mark', mark: 'redact', color: '#000000', page: it.page, x: Math.max(0, (it.x - pad) / s.w), y: Math.max(0, (it.y - it.h - pad) / s.h), w: Math.min(1, (it.w + 2 * pad) / s.w), h: Math.min(1, (it.h + 2 * pad) / s.h) }); }
  if (!marks.length) { toast(t('sv.none')); return; }
  if (!(await confirmSheet({ title: t('sv.title'), text: t('sv.found', { n: marks.length, kinds: Object.entries(kinds).map(([k, n]) => `${t(`sv.k.${k}`)} ${n}`).join(', ') }), ok: t('sv.review'), cancel: t('cancel') }))) return;
  cur.items = [...cur.items, ...marks]; go('/edit'); setTimeout(() => toast(t('sv.hint')), 600);
}
/** Reads page 1 at four turns and offers to turn the whole file the best way. */
export async function orientFlow() {
  if (!(await confirmSheet({ title: t('or.title'), text: t('or.text'), ok: t('or.go'), cancel: t('cancel') }))) return;
  const bar = h('i'), s = openSheet(() => [anim('working'), h('h2', null, t('or.title')), h('div', { class: 'progress', role: 'progressbar', 'aria-label': t('or.title') }, bar)], { label: t('or.title') }); let res = null;
  try {
    const [blob] = await pagesToBlobs(cur.pdf, { width: 1000, only: [1] }), bmp = await createImageBitmap(blob.blob), { recognize } = await import('../convert/ocr.js'), scores = [], langs = getLanguage() === 'he' ? 'heb+eng' : 'eng+heb', blobs = [];
    for (const deg of [0, 90, 180, 270]) { const c = document.createElement('canvas'), q = deg % 180; c.width = q ? bmp.height : bmp.width; c.height = q ? bmp.width : bmp.height; const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate((deg * Math.PI) / 180); g.drawImage(bmp, -bmp.width / 2, -bmp.height / 2); blobs.push(await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85))); c.width = c.height = 1; }
    bmp.close?.(); const out = await recognize(blobs, { langs, detail: true, onProgress: (i, n) => { bar.style.inlineSize = `${Math.round((i / n) * 100)}%`; } }); out.forEach((r) => scores.push(orientScore(r.words))); res = bestTurn(scores);
  } catch { res = null; } finally { s.close(); }
  if (!res) { toast(t('err.convert')); return; } if (!res.turn) { toast(t(res.sure ? 'or.ok' : 'or.unsure')); return; } if (!res.sure) { toast(t('or.unsure')); return; }
  run(t('v.making'), async () => ({ bytes: await turnPages(cur.bytes, res.turn), name: `${baseName(cur.name)}-turned.pdf`, mime: 'application/pdf' }), true);
}
