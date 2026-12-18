// "Make a colouring page": a picture (or the pages of the open file) becomes black outlines on white paper, with live preview, saved as a PDF to print or as a picture. Nothing leaves the device.
import { h, toast, baseName } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { pickFiles, readFile, cur } from '../doc.js';
import { openSheet } from './sheet.js';
import { resultSheet } from './shareSheet.js';
import { run } from './viewer.js';
import { checkImage } from '../convert/scan.js';
import { coloringPage } from '../pdf/coloring.js';
const MAXSIDE = 1800, MAXPAGES = 20;
const toCanvas = (src, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(src, 0, 0, w, h); return c; };
/** @param {'picture'|'file'} from */
export async function coloringFlow(from = 'picture') {
  const sources = []; // canvases at working size
  let name = 'coloring';
  if (from === 'file') {
    if (!cur.pdf) return; name = baseName(cur.name); const { pagesToBlobs } = await import('../pdf/engine.js'), n = Math.min(cur.pdf.numPages, MAXPAGES);
    for (const b of await pagesToBlobs(cur.pdf, { width: 1400, type: 'image/png', only: Array.from({ length: n }, (_, i) => i + 1) })) { const bmp = await createImageBitmap(b.blob); sources.push({ c: toCanvas(bmp, bmp.width, bmp.height), w: b.w, h: b.h }); bmp.close?.(); }
  } else {
    const f = (await pickFiles({ accept: 'image/png,image/jpeg' }))[0]; if (!f) return; name = baseName(f.name);
    try { const r = await readFile(f); checkImage(r.bytes.subarray(0, 4194304)); const bmp = await createImageBitmap(new Blob([r.bytes])), k = Math.min(1, MAXSIDE / Math.max(bmp.width, bmp.height)); sources.push({ c: toCanvas(bmp, Math.round(bmp.width * k), Math.round(bmp.height * k)), w: bmp.width, h: bmp.height }); bmp.close?.(); } catch { toast(t('err.image')); return; }
  }
  if (!sources.length) return;
  const opt = { detail: 0.5, thick: 1 }, pv = document.createElement('canvas'); pv.className = 'cl-view'; pv.setAttribute('role', 'img'); pv.setAttribute('aria-label', t('co.title'));
  const render = (src, o) => { const g = src.c.getContext('2d'), d = g.getImageData(0, 0, src.c.width, src.c.height), out = coloringPage(d.data, src.c.width, src.c.height, { ...o, smooth: src.c.width > 1000 ? 2 : 1 }), c = document.createElement('canvas'); c.width = src.c.width; c.height = src.c.height; c.getContext('2d').putImageData(new ImageData(out, c.width, c.height), 0, 0); return c; };
  let timer = 0, as = 'pdf'; const draw = () => { clearTimeout(timer); timer = setTimeout(() => { const first = sources[0], k = Math.min(1, 700 / first.c.width), sm = toCanvas(first.c, Math.max(1, Math.round(first.c.width * k)), Math.max(1, Math.round(first.c.height * k))); const r = render({ c: sm }, opt); pv.width = r.width; pv.height = r.height; pv.getContext('2d').drawImage(r, 0, 0); }, 60); };
  const seg = (label, key, items) => h('div', { class: 'seg', role: 'group', 'aria-label': t(label) }, h('span', { class: 'muted' }, t(label)), ...items.map(([k, v]) => { const b = h('button', { class: 'btn btn-ghost', type: 'button', 'aria-pressed': String(opt[key] === v), onclick: () => { opt[key] = v; b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); draw(); } }, t(k)); return b; }));
  const asSeg = h('div', { class: 'seg', role: 'group', 'aria-label': t('co.as') }, h('span', { class: 'muted' }, t('co.as')), ...[['co.pdf', 'pdf'], ['co.png', 'png']].map(([k, v]) => { const b = h('button', { class: 'btn btn-ghost', type: 'button', 'aria-pressed': String(as === v), onclick: () => { as = v; b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); } }, t(k)); return b; }));
  if (sources.length > 1) asSeg.querySelectorAll('button')[1].disabled = true;
  openSheet((close) => [h('h2', null, t('co.title')), h('p', { class: 'muted' }, t(sources.length > 1 ? 'co.hintMany' : 'co.hint', { n: sources.length })), pv,
    h('label', { class: 'f', for: 'co-detail' }, t('co.detail'), h('input', { type: 'range', id: 'co-detail', min: 0, max: 100, value: 50, oninput: (e) => { opt.detail = +e.target.value / 100; draw(); } })),
    seg('co.thick', 'thick', [['co.t0', 0], ['co.t1', 1], ['co.t2', 2]]), asSeg,
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', id: 'co-make', onclick: () => { close(); run(t('co.making'), async () => {
      const outs = sources.map((s) => render(s, opt)), blobs = await Promise.all(outs.map((c) => new Promise((r) => c.toBlob(r, 'image/png')))), bytes = await Promise.all(blobs.map(async (b) => new Uint8Array(await b.arrayBuffer())));
      if (as === 'png' && bytes.length === 1) return { bytes: bytes[0], name: `${name}-coloring.png`, mime: 'image/png' };
      const { imagesToPdf } = await import('../pdf/build.js'); return { bytes: await imagesToPdf(bytes.map((b, i) => ({ bytes: b, type: 'image/png', page: from === 'file' ? [sources[i].w, sources[i].h] : undefined }))), name: `${name}-coloring.pdf`, mime: 'application/pdf' };
    }, true); } }, icon('image'), t('co.make')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('co.title') });
  draw();
}
