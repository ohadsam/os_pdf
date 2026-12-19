// PDF extras: take the pictures out of a file / put another one in, straighten crooked scans, interleave front and back scans, and the two smart split points (bookmarks, blank pages).
import { h, toast, baseName } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur, pickFiles, readFile } from '../doc.js';
import { openSheet } from './sheet.js';
import { resultSheet } from './shareSheet.js';
import { run } from './viewer.js';
import { loadPdfLib, loadZip } from '../pdf/vendor.js';
import { listImages, rawToRgba, replaceImage } from '../pdf/images.js';
import { startsToRanges, bookmarkStarts, rangesBetweenBlanks, interleavePlan } from '../pdf/splitby.js';
import { skewAngle } from '../pdf/deskew.js';
const toBlob = (c, type = 'image/png', q) => new Promise((res) => c.toBlob(res, type, q));
/** One picture from the file as a Blob (JPEG untouched, raw samples as PNG). */
async function imageBlob(it) {
  if (it.kind === 'jpg') return new Blob([it.bytes], { type: 'image/jpeg' });
  const c = document.createElement('canvas'); c.width = it.w; c.height = it.h; c.getContext('2d').putImageData(new ImageData(rawToRgba(it), it.w, it.h), 0, 0); return toBlob(c);
}
const extOf = (it) => (it.kind === 'jpg' ? 'jpg' : 'png');
export async function imagesSheet() {
  if (!cur.bytes) { toast(t('s.needDoc')); return; }
  const lib = await loadPdfLib(), { unzlibSync } = await loadZip(); let found; try { found = await listImages(lib, cur.bytes, unzlibSync); } catch { toast(t('err.convert')); return; }
  const { items, skipped } = found, urls = [], list = h('div', { class: 'list' });
  for (const it of items) {
    const img = h('img', { alt: '', class: 'px-thumb', width: 56, height: 56 }); imageBlob(it).then((b) => { const u = URL.createObjectURL(b); urls.push(u); img.src = u; });
    list.append(h('div', { class: 'item' }, img, h('span', { class: 'grow' }, h('b', null, t('px.item', { p: it.page, w: it.w, h: it.h }))),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'data-save': `${it.page}-${it.name}`, onclick: async () => { const b = await imageBlob(it); resultSheet({ bytes: new Uint8Array(await b.arrayBuffer()), name: `${baseName(cur.name)}-p${it.page}-${it.name}.${extOf(it)}`, mime: b.type }, { title: t('px.ready') }); } }, t('px.save')),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'data-rep': `${it.page}-${it.name}`, onclick: async () => {
        const [f] = await pickFiles({ accept: 'image/png,image/jpeg' }); if (!f) return; const r = await readFile(f), png = r.bytes[0] === 0x89; if (!png && r.bytes[0] !== 0xff) { toast(t('err.image')); return; }
        run(t('v.making'), async () => ({ bytes: await replaceImage(lib, cur.bytes, it.page, it.name, r.bytes, png ? 'image/png' : 'image/jpeg'), name: `${baseName(cur.name)}-pic.pdf`, mime: 'application/pdf' }), true); } }, t('px.replace'))));
  }
  const s = openSheet((close) => [h('h2', null, t('px.title')), h('p', { class: 'muted' }, items.length ? t('px.lead', { n: items.length }) : t('px.none')), skipped ? h('p', { class: 'muted' }, t('px.skipped', { n: skipped })) : null, list,
    h('div', { class: 'actions' }, items.length > 1 && h('button', { class: 'btn btn-primary', type: 'button', id: 'px-all', onclick: async () => { const { zipSync } = await loadZip(), files = {}; for (const it of items) files[`${baseName(cur.name)}-p${it.page}-${it.name}.${extOf(it)}`] = [new Uint8Array(await (await imageBlob(it)).arrayBuffer()), { level: 0 }]; close(); resultSheet({ bytes: zipSync(files), name: `${baseName(cur.name)}-pictures.zip`, mime: 'application/zip' }, { title: t('px.ready') }); } }, icon('save'), t('px.all')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('px.title') });
  new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); urls.forEach((u) => URL.revokeObjectURL(u)); } }).observe(document.body, { childList: true, subtree: true });
}
/** Every page as a picture, each turned by the small angle that makes its lines level. The result is a picture-only PDF (the text layer is not kept; the sheet says so). */
export async function deskewFlow() {
  if (!cur.pdf) { toast(t('s.needDoc')); return; }
  run(t('ds.making'), async (p) => {
    const { pagesToBlobs } = await import('../pdf/engine.js'), { imagesToPdf } = await import('../pdf/build.js'), n = cur.pdf.numPages, images = []; let fixed = 0;
    for (let i = 1; i <= n; i++) {
      const [pg] = await pagesToBlobs(cur.pdf, { width: 1300, only: [i] }), bmp = await createImageBitmap(pg.blob), c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0); bmp.close?.();
      const d = g.getImageData(0, 0, c.width, c.height).data, gray = new Uint8Array(c.width * c.height); for (let k = 0, j = 0; k < gray.length; k++, j += 4) gray[k] = (d[j] * 3 + d[j + 1] * 6 + d[j + 2]) / 10;
      const r = skewAngle(gray, c.width, c.height);
      if (Math.abs(r.angle) >= 0.3 && r.gain > 1.15) { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const q = o.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, o.width, o.height); q.translate(o.width / 2, o.height / 2); q.rotate((r.angle * Math.PI) / 180); q.drawImage(c, -c.width / 2, -c.height / 2); g.drawImage(o, 0, 0); fixed++; }
      images.push({ bytes: new Uint8Array(await (await toBlob(c, 'image/jpeg', 0.9)).arrayBuffer()), type: 'image/jpeg' }); p(i, n);
    }
    window.__deskewFixed = fixed; toast(t('ds.done', { a: fixed, n })); return { bytes: await imagesToPdf(images), name: `${baseName(cur.name)}-straight.pdf`, mime: 'application/pdf' };
  }, true);
}
/** Front scans + back scans -> one file in reading order. */
export async function interleaveFlow() {
  const a = (await pickFiles({ accept: '.pdf,application/pdf' }))[0]; if (!a) return; toast(t('il.pickBack'));
  const b = (await pickFiles({ accept: '.pdf,application/pdf' }))[0]; if (!b) return;
  let rev = true; const lib = await loadPdfLib(), ra = await readFile(a), rb = await readFile(b);
  const go = async (close) => { try {
    const da = await lib.PDFDocument.load(ra.bytes, { ignoreEncryption: true }), db = await lib.PDFDocument.load(rb.bytes, { ignoreEncryption: true }), plan = interleavePlan(da.getPageCount(), db.getPageCount(), rev), { buildFrom } = await import('../pdf/organize.js');
    const bytes = await buildFrom(lib, [ra.bytes, rb.bytes], plan.entries.map((e) => ({ ...e, rot: 0 }))); close(); if (plan.mismatch) toast(t('il.mismatch'));
    resultSheet({ bytes, name: `${baseName(a.name)}-both-sides.pdf`, mime: 'application/pdf' }, { title: t('il.ready') });
  } catch { toast(t('err.convert')); } };
  openSheet((close) => [h('h2', null, t('il.title')), h('p', { class: 'muted' }, t('il.lead', { a: a.name, b: b.name })), h('label', { class: 'item', for: 'il-rev' }, h('span', { class: 'grow' }, t('il.rev')), h('input', { type: 'checkbox', id: 'il-rev', checked: true, onchange: (e) => { rev = e.target.checked; } })), h('p', { class: 'muted' }, t('il.revHint')),
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', id: 'il-go', onclick: () => go(close) }, t('il.go')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')))], { label: t('il.title') });
}
/** Ranges (as the split sheet takes them) at the file's top-level bookmarks / between blank pages; '' when there is nothing to split on. */
export async function rangesAtBookmarks() { const { outlineOf } = await import('../pdf/outline.js'); return startsToRanges(cur.pdf.numPages, bookmarkStarts(await outlineOf(cur.pdf), 0)); }
export async function rangesAtBlanks() { const { pageSignatures, analyze } = await import('../pdf/cleanup.js'); return rangesBetweenBlanks(cur.pdf.numPages, analyze(await pageSignatures(cur.pdf)).blank); }
/** "Trim the margins of every page": each page by itself, or the same cut on all pages. */
export async function autoCropSheet() {
  if (!cur.pdf) { toast(t('s.needDoc')); return; }
  const go = (shared, close) => { close(); run(t('ac.making'), async (p) => {
    const { renderPage } = await import('../pdf/engine.js'), { contentMargins, withBorder, sharedMargins, applyMargins } = await import('../pdf/autocrop.js'), lib = await loadPdfLib(), n = cur.pdf.numPages, c = document.createElement('canvas'), raw = [];
    for (let i = 1; i <= n; i++) { await renderPage(cur.pdf, i, c, 360, 1); const m = contentMargins(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height); raw.push(m ? withBorder(m) : null); p(i, n); }
    const sh = shared ? sharedMargins(raw) : null; if (!raw.some(Boolean)) throw new Error('bad-crop');
    return { bytes: await applyMargins(lib, cur.bytes, shared ? raw.map(() => sh) : raw), name: `${baseName(cur.name)}-trimmed.pdf`, mime: 'application/pdf' }; }, true); };
  openSheet((close) => [h('h2', null, t('ac.title')), h('p', { class: 'muted' }, t('ac.lead')), h('button', { class: 'btn btn-primary', type: 'button', id: 'ac-each', onclick: () => go(false, close) }, t('ac.each')), h('button', { class: 'btn btn-primary', type: 'button', id: 'ac-same', onclick: () => go(true, close) }, t('ac.same')), h('p', { class: 'muted' }, t('ac.hint')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel'))], { label: t('ac.title') });
}
