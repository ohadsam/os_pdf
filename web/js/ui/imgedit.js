// Picture editor: crop (free or fixed shape), turn / flip, brightness / contrast / colour / warmth / sharpness, ready-made looks, size and file size, then save a NEW picture. Works on a copy on the device; undo / redo; EXIF (place, date) is dropped because the picture is redrawn.
import { h, toast, baseName } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { pickFiles } from '../doc.js';
import { openSheet } from './sheet.js';
import { resultSheet } from './shareSheet.js';
import { retouch, RETOUCH_TABS } from './imgtools.js';
import { curveLut, autoLevels, adjustPixels, applyFilter, FILTERS, ASPECTS, cropRect, clampRect, fitSize, SIZES, nextTry } from '../pdf/imgops.js';
const MAXSIDE = 3000, MAXPIX = 40e6, HISTORY = 5;
const copyOf = (c) => { const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); return k; };
/** Reads any picture the device can decode (png, jpeg, webp; heic only where the browser supports it) onto a canvas of at most MAXSIDE. */
export async function loadPicture(file) {
  if (file.size > 40e6) throw new Error('big');
  let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Error('format'); }
  if (bmp.width * bmp.height > MAXPIX) { bmp.close?.(); throw new Error('big'); }
  const k = Math.min(1, MAXSIDE / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.(); return c;
}
export async function pictureEditFlow(file = null, { onDone = null, tab = 'crop' } = {}) {
  const f = file || (await pickFiles({ accept: 'image/*' }))[0]; if (!f) return;
  let base; try { base = await loadPicture(f); } catch (e) { toast(t(e.message === 'big' ? 'err.tooBig' : 'ie.formatErr')); return; }
  const name = baseName(f.name), hist = [], redo = [], st = { b: 0, c: 0, s: 0, w: 0, sh: 0, lb: 0, lw: 100, lg: 0, sd: 0, hl: 0, hu: 0, cv: [0, 0.25, 0.5, 0.75, 1], filter: 'none', tab, aspect: 'free', rect: { x: 0, y: 0, w: 1, h: 1 }, size: 'original', kb: 0, fmt: 'jpg' };
  const view = document.createElement('canvas'); view.className = 'ie-view'; view.setAttribute('role', 'img'); view.setAttribute('aria-label', t('ie.title'));
  const crop = h('div', { class: 'ie-crop', 'aria-hidden': 'true' }), wrap = h('div', { class: 'ie-wrap' }, view, crop), panel = h('div', { class: 'ie-panel' });
  const render = () => { const sm = fitSize(base.width, base.height, 900); view.width = sm.w; view.height = sm.h; const g = view.getContext('2d'); g.drawImage(base, 0, 0, sm.w, sm.h); const id = g.getImageData(0, 0, sm.w, sm.h); g.putImageData(new ImageData(applyFilter(adjustPixels(id.data, st, sm.w, sm.h), st.filter), sm.w, sm.h), 0, 0); placeCrop(); };
  const placeCrop = () => { crop.hidden = st.tab !== 'crop'; const r = st.rect; crop.style.left = `${r.x * 100}%`; crop.style.top = `${r.y * 100}%`; crop.style.width = `${r.w * 100}%`; crop.style.height = `${r.h * 100}%`; };
  const push = () => { hist.push(copyOf(base)); if (hist.length > HISTORY) hist.shift(); redo.length = 0; };
  const commit = (fn) => { push(); const c = fn(base); base = c; st.rect = { x: 0, y: 0, w: 1, h: 1 }; if (st.aspect !== 'free') st.rect = cropRect(ASPECTS[st.aspect], base.width, base.height); render(); };
  const turn = (deg) => commit((b) => { const c = document.createElement('canvas'), q = deg % 180 !== 0; c.width = q ? b.height : b.width; c.height = q ? b.width : b.height; const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate((deg * Math.PI) / 180); g.drawImage(b, -b.width / 2, -b.height / 2); return c; });
  const flip = (h2) => commit((b) => { const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.translate(h2 ? b.width : 0, h2 ? 0 : b.height); g.scale(h2 ? -1 : 1, h2 ? 1 : -1); g.drawImage(b, 0, 0); return c; });
  const straighten = (deg) => commit((b) => { const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.translate(c.width / 2, c.height / 2); g.rotate((deg * Math.PI) / 180); const z = 1 + Math.abs(Math.sin((deg * Math.PI) / 180)) * Math.max(b.width / b.height, b.height / b.width); g.scale(z, z); g.drawImage(b, -b.width / 2, -b.height / 2); return c; });
  const applyCrop = () => { const r = st.rect; if (r.w > 0.995 && r.h > 0.995) { toast(t('ie.cropAll')); return; } commit((b) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(b.width * r.w)); c.height = Math.max(1, Math.round(b.height * r.h)); c.getContext('2d').drawImage(b, b.width * r.x, b.height * r.y, b.width * r.w, b.height * r.h, 0, 0, c.width, c.height); return c; }); st.rect = { x: 0, y: 0, w: 1, h: 1 }; st.aspect = 'free'; drawPanel(); placeCrop(); };
  // dragging the crop box: the box moves, the corner square resizes
  let drag = null; const handle = h('i', { class: 'ie-h' }); crop.append(handle);
  crop.addEventListener('pointerdown', (e) => { crop.setPointerCapture(e.pointerId); const q = wrap.getBoundingClientRect(); drag = { mode: e.target === handle ? 'size' : 'move', x: e.clientX, y: e.clientY, r: { ...st.rect }, q }; e.preventDefault(); });
  crop.addEventListener('pointermove', (e) => { if (!drag) return; const dx = (e.clientX - drag.x) / drag.q.width, dy = (e.clientY - drag.y) / drag.q.height, r = { ...drag.r };
    if (drag.mode === 'move') { r.x += dx; r.y += dy; } else { r.w += dx; r.h = st.aspect !== 'free' ? (r.w * base.width) / (ASPECTS[st.aspect] * base.height) : r.h + dy; if (st.aspect !== 'free' && r.x + r.w > 1) { r.w = 1 - r.x; r.h = (r.w * base.width) / (ASPECTS[st.aspect] * base.height); } if (st.aspect !== 'free' && r.y + r.h > 1) { r.h = 1 - r.y; r.w = (r.h * ASPECTS[st.aspect] * base.height) / base.width; } }
    st.rect = clampRect(r); placeCrop(); });
  const end = () => { drag = null; }; crop.addEventListener('pointerup', end); crop.addEventListener('pointercancel', end);
  const slider = (key, label, min = -100, max = 100) => h('label', { class: 'f', for: `ie-${key}` }, t(label), h('input', { type: 'range', id: `ie-${key}`, min, max, value: st[key], oninput: (e) => { st[key] = +e.target.value; render(); } }));
  const segBtns = (label, items, get, set) => h('div', { class: 'seg', role: 'group', 'aria-label': t(label) }, ...items.map(([k, v]) => { const b = h('button', { class: 'btn btn-ghost', type: 'button', 'aria-pressed': String(get() === v), onclick: () => { set(v); b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); } }, t(k)); return b; }));
  const curveBox = () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 120; cv.className = 'ie-curve'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', t('ie.curve'));
    const draw = () => { const g = cv.getContext('2d'), lut = curveLut(st.cv); g.clearRect(0, 0, 120, 120); g.fillStyle = '#fff'; g.fillRect(0, 0, 120, 120); g.strokeStyle = '#bbb'; g.strokeRect(0.5, 0.5, 119, 119); g.beginPath(); g.moveTo(0, 120); g.lineTo(120, 0); g.stroke(); g.strokeStyle = '#1b6ef3'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x < 120; x++) { const y = 120 - (lut[Math.round((x / 119) * 255)] / 255) * 120; if (x) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); };
    draw(); const names = ['ie.cv0', 'ie.cv1', 'ie.cv2', 'ie.cv3', 'ie.cv4'];
    return h('div', { class: 'ie-cvbox' }, h('p', { class: 'muted' }, t('ie.curve')), cv, ...names.map((k, i) => h('label', { class: 'f', for: `ie-cv${i}` }, t(k), h('input', { type: 'range', id: `ie-cv${i}`, min: 0, max: 100, value: Math.round(st.cv[i] * 100), oninput: (e) => { st.cv[i] = +e.target.value / 100; draw(); render(); } }))));
  };
  const PANELS = {
    crop: () => [segBtns('ie.aspect', [['ie.free', 'free'], ['1:1', '1:1'], ['4:3', '4:3'], ['3:4', '3:4'], ['16:9', '16:9'], ['ie.passport', 'passport']], () => st.aspect, (v) => { st.aspect = v; st.rect = cropRect(ASPECTS[v], base.width, base.height); placeCrop(); }), h('p', { class: 'muted' }, t('ie.cropHint')), h('button', { class: 'btn btn-primary', type: 'button', id: 'ie-crop', onclick: applyCrop }, icon('copy'), t('ie.cropApply'))],
    turn: () => [h('div', { class: 'seg' }, h('button', { class: 'btn btn-ghost', type: 'button', id: 'ie-left', onclick: () => turn(270) }, icon('undo'), t('ie.left')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'ie-right', onclick: () => turn(90) }, icon('redo'), t('ie.right')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'ie-fh', onclick: () => flip(true) }, t('ie.flipH')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'ie-fv', onclick: () => flip(false) }, t('ie.flipV'))),
      h('label', { class: 'f', for: 'ie-str' }, t('ie.straighten'), h('input', { type: 'range', id: 'ie-str', min: -15, max: 15, step: 0.5, value: 0 })), h('button', { class: 'btn btn-ghost', type: 'button', id: 'ie-strgo', onclick: () => { const v = +document.getElementById('ie-str').value; if (v) straighten(v); document.getElementById('ie-str').value = 0; } }, t('ie.straightenGo'))],
    adjust: () => [slider('b', 'ie.bright'), slider('c', 'ie.contrast'), slider('s', 'ie.sat'), slider('w', 'ie.warm'), slider('sh', 'ie.sharp', 0, 100), h('button', { class: 'btn btn-ghost', type: 'button', id: 'ie-auto', onclick: () => { const sm = fitSize(base.width, base.height, 400), c = document.createElement('canvas'); c.width = sm.w; c.height = sm.h; const g = c.getContext('2d'); g.drawImage(base, 0, 0, sm.w, sm.h); Object.assign(st, autoLevels(g.getImageData(0, 0, sm.w, sm.h).data)); drawPanel(); render(); } }, icon('sparkle'), t('ie.auto')),
      h('details', { class: 'ie-more' }, h('summary', null, t('ie.levels')), slider('lb', 'ie.lblack', 0, 60), slider('lw', 'ie.lwhite', 40, 100), slider('lg', 'ie.lgamma'), slider('sd', 'ie.shadows'), slider('hl', 'ie.highlights'), slider('hu', 'ie.hue', -180, 180), curveBox()),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { Object.assign(st, { b: 0, c: 0, s: 0, w: 0, sh: 0, lb: 0, lw: 100, lg: 0, sd: 0, hl: 0, hu: 0, cv: [0, 0.25, 0.5, 0.75, 1] }); drawPanel(); render(); } }, t('ie.reset'))],
    filter: () => [h('div', { class: 'seg', role: 'group', 'aria-label': t('ie.filter') }, ...FILTERS.map((k) => h('button', { class: 'btn btn-ghost', type: 'button', 'aria-pressed': String(st.filter === k), onclick: (e) => { st.filter = k; e.currentTarget.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === e.currentTarget))); render(); } }, t(`ie.f.${k}`))))],
    size: () => [segBtns('ie.size', [['ie.s.original', 'original'], ['ie.s.large', 'large'], ['ie.s.medium', 'medium'], ['ie.s.small', 'small']], () => st.size, (v) => { st.size = v; }), segBtns('ie.format', [['JPG', 'jpg'], ['PNG', 'png'], ['WebP', 'webp']], () => st.fmt, (v) => { st.fmt = v; }),
      h('label', { class: 'f', for: 'ie-kb' }, t('ie.kb'), h('input', { type: 'number', id: 'ie-kb', min: 0, max: 20000, step: 50, value: st.kb || '', placeholder: t('ie.kbAny'), oninput: (e) => { st.kb = Math.max(0, +e.target.value || 0); } })), h('p', { class: 'muted' }, t('ie.exif'))],
  };
  let rt = null; const again = () => { drawPanel(); rt?.sync(); };
  rt = retouch({ st, wrap, view, base: () => base, commit: (fn) => { commit(fn); rt.sync(); }, again }); Object.assign(PANELS, rt.panels);
  const tabs = h('div', { class: 'seg ie-tabs', role: 'tablist', 'aria-label': t('ie.title') });
  const drawPanel = () => { while (panel.firstChild) panel.firstChild.remove(); for (const n of PANELS[st.tab]()) panel.append(n); tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === st.tab))); };
  for (const k of ['crop', 'turn', 'adjust', 'filter', ...RETOUCH_TABS, 'size']) tabs.append(h('button', { class: 'btn btn-ghost', type: 'button', role: 'tab', 'data-tab': k, id: `ie-tab-${k}`, onclick: () => { st.tab = k; drawPanel(); placeCrop(); rt.sync(); } }, t(`ie.t.${k}`)));
  const undo = () => { const p = hist.pop(); if (!p) return; redo.push(copyOf(base)); base = p; st.rect = { x: 0, y: 0, w: 1, h: 1 }; render(); }, redoIt = () => { const p = redo.pop(); if (!p) return; hist.push(copyOf(base)); base = p; render(); };
  const save = async (close) => {
    if (onDone && st.fmt === 'webp') st.fmt = 'jpg'; // the page editor takes JPG / PNG pictures
    const dims = SIZES[st.size] ? fitSize(base.width, base.height, SIZES[st.size]) : { w: base.width, h: base.height }, type = st.fmt === 'png' ? 'image/png' : st.fmt === 'webp' ? 'image/webp' : 'image/jpeg';
    const make = async (k, q) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(dims.w * k)); c.height = Math.max(1, Math.round(dims.h * k)); const g = c.getContext('2d'); if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(base, 0, 0, c.width, c.height); const id = g.getImageData(0, 0, c.width, c.height); g.putImageData(new ImageData(applyFilter(adjustPixels(id.data, st, c.width, c.height), st.filter), c.width, c.height), 0, 0); const blob = await new Promise((r) => c.toBlob(r, type, q)); c.width = c.height = 1; return blob; };
    let q = 0.92, k = 1, blob = await make(k, q);
    if (st.kb && type !== 'image/png') { let n = nextTry(q, k); while (blob.size > st.kb * 1024 && n) { q = n.q; k = n.k; blob = await make(k, q); n = nextTry(q, k); } if (blob.size > st.kb * 1024) toast(t('ie.kbMiss')); }
    close(); const out = { bytes: new Uint8Array(await blob.arrayBuffer()), name: `${name}-edited.${st.fmt}`, mime: type }; if (onDone) onDone(out); else resultSheet(out, { title: t('ie.ready') });
  };
  openSheet((close) => [h('h2', null, t('ie.title')), wrap, tabs, panel, h('div', { class: 'actions' }, h('button', { class: 'icon-btn', type: 'button', id: 'ie-undo', 'aria-label': t('e.undo'), onclick: undo }, icon('undo')), h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('e.redo'), onclick: redoIt }, icon('redo')),
    h('button', { class: 'btn btn-primary', type: 'button', id: 'ie-save', onclick: () => save(close) }, icon('save'), t('ie.save')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('ie.title') });
  drawPanel(); render(); rt.sync(); placeCrop();
}
