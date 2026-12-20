// Photo mosaic: one big background picture + many small pictures. Each small picture is placed where its colour fits, optionally tinted toward the background, and the background can be blended in so the big picture stays clear. Save as a picture or a print-ready PDF.
import { h, toast, baseName } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { pickFiles } from '../doc.js';
import { openSheet } from './sheet.js';
import { resultSheet } from './shareSheet.js';
import { loadPicture } from './imgedit.js';
import { cellColors, assignTiles, avgColor, rowsFor } from '../pdf/mosaic.js';
const THUMB = 64, MAX_TILES = 300;
async function toThumb(file) { // a square 64 px copy (centre crop) and its average colour
  let bmp; try { bmp = await createImageBitmap(file); } catch { return null; } const k = Math.max(THUMB / bmp.width, THUMB / bmp.height), c = document.createElement('canvas'); c.width = c.height = THUMB; const g = c.getContext('2d'); g.drawImage(bmp, (THUMB - bmp.width * k) / 2, (THUMB - bmp.height * k) / 2, bmp.width * k, bmp.height * k); bmp.close?.();
  const d = g.getImageData(0, 0, THUMB, THUMB).data; return { c, color: avgColor(d, THUMB, THUMB) };
}
export async function mosaicFlow() {
  const st = { cols: 40, variety: 4, tint: 25, clear: 15 }; let bg = null, tiles = [], grid = null;
  const view = document.createElement('canvas'); view.className = 'mo-view'; view.setAttribute('role', 'img'); view.setAttribute('aria-label', t('mo.title'));
  const info = h('p', { class: 'muted', role: 'status', id: 'mo-info' }, t('mo.start'));
  const plan = () => { if (!bg || !tiles.length) return null; const small = document.createElement('canvas'), rows = rowsFor(st.cols, bg.width, bg.height); small.width = st.cols * 4; small.height = rows * 4; small.getContext('2d').drawImage(bg, 0, 0, small.width, small.height); const d = small.getContext('2d').getImageData(0, 0, small.width, small.height).data, cells = cellColors(d, small.width, small.height, st.cols, rows); return { rows, cells, pick: assignTiles(cells, tiles.map((x) => x.color), st.cols, st.variety) }; };
  const paint = (cv, long) => { // draws the mosaic onto cv at about `long` pixels on the long side
    grid = grid || plan(); if (!grid) return; const cell = Math.max(4, Math.floor(long / Math.max(st.cols, grid.rows * (bg.width / bg.height)))); cv.width = st.cols * cell; cv.height = grid.rows * cell; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
    grid.pick.forEach((k, i) => { const x = (i % st.cols) * cell, y = Math.floor(i / st.cols) * cell; g.drawImage(tiles[k].c, 0, 0, THUMB, THUMB, x, y, cell, cell); if (st.tint) { const [r, gg, b] = grid.cells[i]; g.fillStyle = `rgba(${r | 0},${gg | 0},${b | 0},${st.tint / 100})`; g.fillRect(x, y, cell, cell); } });
    if (st.clear) { g.globalAlpha = st.clear / 100; g.drawImage(bg, 0, 0, cv.width, cv.height); g.globalAlpha = 1; }
  };
  let timer = 0; const redraw = (replan = false) => { if (replan) grid = null; clearTimeout(timer); timer = setTimeout(() => { if (!bg || !tiles.length) { info.textContent = t('mo.start'); return; } paint(view, 700); info.textContent = t('mo.info', { n: tiles.length, c: st.cols, r: grid.rows }); }, 60); };
  const slider = (id, label, key, min, max, replan) => h('label', { class: 'f', for: id }, t(label), h('input', { type: 'range', id, min, max, value: st[key], oninput: (e) => { st[key] = +e.target.value; redraw(replan); } }));
  const out = async (kind) => {
    if (!bg || !tiles.length) { toast(t('mo.start')); return; } const big = document.createElement('canvas'); paint(big, 3600); const name = `${baseName(bg.__name || 'mosaic')}-mosaic`;
    if (kind === 'pdf') { const { imagesToPdf } = await import('../pdf/build.js'), blob = await new Promise((r) => big.toBlob(r, 'image/jpeg', 0.9)); resultSheet({ bytes: await imagesToPdf([{ bytes: new Uint8Array(await blob.arrayBuffer()), type: 'image/jpeg' }]), name: `${name}.pdf`, mime: 'application/pdf' }, { title: t('mo.ready') }); return; }
    const blob = await new Promise((r) => big.toBlob(r, 'image/png')); resultSheet({ bytes: new Uint8Array(await blob.arrayBuffer()), name: `${name}.png`, mime: 'image/png' }, { title: t('mo.ready') });
  };
  openSheet((close) => [h('h2', null, t('mo.title')), h('p', { class: 'muted' }, t('mo.lead')), view, info,
    h('div', { class: 'seg' }, h('button', { class: 'btn btn-ghost', type: 'button', id: 'mo-bg', onclick: async () => { const [f] = await pickFiles({ accept: 'image/*' }); if (!f) return; try { bg = await loadPicture(f); bg.__name = f.name; grid = null; redraw(true); toast(t('mo.bgOk')); } catch { toast(t('ie.formatErr')); } } }, icon('image'), t('mo.pickBg')),
      h('button', { class: 'btn btn-ghost', type: 'button', id: 'mo-tiles', onclick: async () => { const fs = (await pickFiles({ accept: 'image/*', multiple: true })).slice(0, MAX_TILES); if (!fs.length) return; toast(t('mo.reading')); const got = []; for (const f of fs) { const x = await toThumb(f); if (x) got.push(x); } if (!got.length) { toast(t('ie.formatErr')); return; } tiles = got; grid = null; redraw(true); } }, icon('copy'), t('mo.pickTiles'))),
    slider('mo-cols', 'mo.cols', 'cols', 10, 80, true), slider('mo-var', 'mo.variety', 'variety', 0, 10, true), slider('mo-tint', 'mo.tint', 'tint', 0, 60, false), slider('mo-clear', 'mo.clear', 'clear', 0, 50, false),
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', id: 'mo-save', onclick: () => out('png') }, icon('save'), t('mo.save')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'mo-pdf', onclick: () => out('pdf') }, icon('print'), t('mo.pdf')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('mo.title') });
}
