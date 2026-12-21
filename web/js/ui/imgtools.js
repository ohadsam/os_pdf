// Picture editor, part 2: blur / mosaic a part, text and stickers, flatten a photographed page (4 corners), cut out a plain background, erase a small object.
// Each tool works on the editor's current picture through ctx.commit (so undo works) and draws its own preview on a transparent layer over the picture.
import { h, toast, setChildren } from '../util.js';
import { t } from '../i18n.js';
import { drawStroke, DRAW_TOOLS } from './imgdraw.js';
import { shapeMask, brushMask, hideArea, fillFromSurroundings, cutOutBackground, maskCount, cloneStamp, healSpot} from '../pdf/imgfx.js';
import { warp, outputSize, orderCorners, detectQuad } from '../convert/docscan.js';
export const RETOUCH_TABS = ['draw', 'text', 'hide', 'fix'];
const STICKERS = ['✔', '✖', '★', '♥', '➜', '❗', '☺', '☎'], INKS = [['#000000', 'black'], ['#ffffff', 'white'], ['#b00020', 'red'], ['#ffd400', 'yellow'], ['#1b3fa0', 'blue']];
const pressed = (box, on) => box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === on)));
/** @param {{st:object,wrap:HTMLElement,view:HTMLCanvasElement,base:()=>HTMLCanvasElement,commit:(fn:(b:HTMLCanvasElement)=>HTMLCanvasElement)=>void,again:()=>void}} ctx */
export function retouch(ctx) {
  const { st, wrap, view } = ctx; Object.assign(st, { hmode: 'blur', hshape: 'brush', hstr: 5, hbr: 4, ink: '#000000', fsize: 8, text: '', pick: '', tol: 40, quad: null, ftool: 'erase', dtool: 'pen', dw: 4, dfill: false, csrc: null });
  const ov = document.createElement('canvas'); ov.className = 'ie-ov'; ov.hidden = true; wrap.append(ov);
  const pts = h('div', { class: 'ie-pts' }); pts.hidden = true; wrap.append(pts);
  const at = (e) => { const q = ov.getBoundingClientRect(), b = ctx.base(); return [((e.clientX - q.left) / q.width) * b.width, ((e.clientY - q.top) / q.height) * b.height]; };
  const edit = (fn) => ctx.commit((b) => { const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.drawImage(b, 0, 0); const id = g.getImageData(0, 0, c.width, c.height); g.putImageData(new ImageData(fn(id.data, c.width, c.height), c.width, c.height), 0, 0); return c; });
  const slider = (id, label, key, min, max) => h('label', { class: 'f', for: id }, t(label), h('input', { type: 'range', id, min, max, value: st[key], oninput: (e) => { st[key] = +e.target.value; } }));
  const seg = (label, items, key, after) => { const box = h('div', { class: 'seg', role: 'group', 'aria-label': t(label) }); for (const [k, v] of items) { const b = h('button', { class: 'btn btn-ghost', type: 'button', id: `ie-${key}-${v}`, 'aria-pressed': String(st[key] === v), onclick: () => { st[key] = v; pressed(box, b); after?.(); } }, t(k)); box.append(b); } return box; };
  // ---- the transparent drawing layer
  let live = null;
  const sizeOv = () => { ov.width = view.width; ov.height = view.height; };
  const toView = (p) => [(p[0] / ctx.base().width) * ov.width, (p[1] / ctx.base().height) * ov.height];
  const shapeOf = (a, b, mode) => (mode === 'brush' ? null : { x0: a[0], y0: a[1], x1: b[0], y1: b[1], ell: mode === 'ell' });
  const paintLive = () => {
    sizeOv(); const g = ov.getContext('2d'); g.clearRect(0, 0, ov.width, ov.height); if (!live) return; if (st.tab === 'draw') { g.save(); g.scale(ov.width / ctx.base().width, ov.height / ctx.base().height); drawStroke(g, st.dtool, live.pts.length > 1 || st.dtool === 'pen' || st.dtool === 'marker' ? [live.a, ...live.pts] : [live.a], lineW(), st.ink, st.dfill); g.restore(); return; } g.fillStyle = 'rgba(220,40,40,.35)'; g.strokeStyle = 'rgba(220,40,40,.9)'; g.lineWidth = 2;
    const brush = st.tab === 'fix' || st.hshape === 'brush';
    if (brush) { g.lineCap = g.lineJoin = 'round'; g.lineWidth = (brushR() / ctx.base().width) * ov.width * 2; g.strokeStyle = 'rgba(220,40,40,.45)'; g.beginPath(); live.pts.forEach((p, i) => { const [x, y] = toView(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); if (live.pts.length === 1) g.lineTo(toView(live.pts[0])[0] + 0.1, toView(live.pts[0])[1]); g.stroke(); }
    else { const [ax, ay] = toView(live.a), [bx, by] = toView(live.pts[live.pts.length - 1]); g.beginPath(); if (st.hshape === 'ell') g.ellipse((ax + bx) / 2, (ay + by) / 2, Math.abs(bx - ax) / 2, Math.abs(by - ay) / 2, 0, 0, Math.PI * 2); else g.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay)); g.fill(); g.stroke(); }
  };
  const lineW = () => Math.max(1, st.dw * 0.002 * Math.max(ctx.base().width, ctx.base().height));
  const brushR = () => Math.max(3, (st.tab === 'fix' ? st.hbr : st.hbr) * 0.01 * Math.max(ctx.base().width, ctx.base().height));
  const drawText = (p) => {
    const item = st.pick || st.text.trim(); if (!item) { toast(t('ie.noText')); return; }
    ctx.commit((b) => { const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.drawImage(b, 0, 0); const px = Math.round(Math.max(b.width, b.height) * st.fsize * 0.01 * (st.pick ? 2 : 1));
      g.font = `${st.pick ? '' : 'bold '}${px}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = Math.max(2, px / 8); g.strokeStyle = st.ink === '#ffffff' || st.ink === '#ffd400' ? '#000000' : '#ffffff'; if (!st.pick || true) g.strokeText(item, p[0], p[1]); g.fillStyle = st.ink; g.fillText(item, p[0], p[1]); return c; });
  };
  ov.addEventListener('pointerdown', (e) => {
    if (ov.hidden) return; e.preventDefault(); ov.setPointerCapture(e.pointerId); const p = at(e);
    if (st.tab === 'text') { drawText(p); return; }
    if (st.tab === 'fix' && st.ftool === 'clone' && !st.csrc) { st.csrc = p; toast(t('ie.cloneSet')); return; }
    live = { a: p, pts: [p] }; paintLive();
  });
  ov.addEventListener('pointermove', (e) => { if (!live) return; live.pts.push(at(e)); paintLive(); });
  const finish = (go) => async () => {
    const l = live; live = null; paintLive(); if (!l || !go) return;
    if (st.tab === 'draw') { const w = lineW(), pts = st.dtool === 'pen' || st.dtool === 'marker' ? l.pts : [l.a, l.pts[l.pts.length - 1]]; if (pts.length < 2 && st.dtool !== 'pen' && st.dtool !== 'marker') return; ctx.commit((b) => { const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.drawImage(b, 0, 0); drawStroke(g, st.dtool, pts, w, st.ink, st.dfill); return c; }); return; }
    const b = ctx.base(), w = b.width, hh = b.height, last = l.pts[l.pts.length - 1];
    const brush = st.tab === 'fix' || st.hshape === 'brush'; const m = brush ? brushMask(w, hh, l.pts, brushR()) : (() => { const s = shapeOf(l.a, last, st.hshape); return shapeMask(w, hh, s.x0, s.y0, s.x1, s.y1, s.ell); })();
    const n = maskCount(m); if (n < 20) return;
    if (st.tab === 'fix' && st.ftool === 'heal') { if (n > w * hh * 0.1) { toast(t('ie.tooBig')); return; } edit((d) => healSpot(d, w, hh, m)); return; }
    if (st.tab === 'fix' && st.ftool === 'clone') { const dx = st.csrc[0] - l.a[0], dy = st.csrc[1] - l.a[1]; edit((d) => cloneStamp(d, w, hh, l.pts, brushR(), dx, dy)); return; }
    if (st.tab === 'fix') { if (n > w * hh * 0.1) { toast(t('ie.tooBig')); return; } edit((d) => fillFromSurroundings(d, w, hh, m)); } else edit((d) => hideArea(d, w, hh, m, st.hmode, st.hstr));
  };
  ov.addEventListener('pointerup', finish(true)); ov.addEventListener('pointercancel', finish(false));
  // ---- the four flatten handles
  const quadFrom = () => st.quad || (st.quad = [{ x: 0.08, y: 0.08 }, { x: 0.92, y: 0.08 }, { x: 0.92, y: 0.92 }, { x: 0.08, y: 0.92 }]);
  const paintPts = () => { setChildren(pts, ...quadFrom().map((q, i) => { const d = h('i', { class: 'ie-pt', 'data-i': String(i), role: 'img', 'aria-label': `${t('ie.corner')} ${i + 1}` }); d.style.left = `${q.x * 100}%`; d.style.top = `${q.y * 100}%`; let on = false; d.addEventListener('pointerdown', (e) => { on = true; d.setPointerCapture(e.pointerId); e.preventDefault(); }); d.addEventListener('pointermove', (e) => { if (!on) return; const r = wrap.getBoundingClientRect(); q.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); q.y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)); d.style.left = `${q.x * 100}%`; d.style.top = `${q.y * 100}%`; }); d.addEventListener('pointerup', () => { on = false; }); return d; })); };
  const flatten = () => {
    const b = ctx.base(), corners = orderCorners(quadFrom().map((q) => ({ x: q.x * b.width, y: q.y * b.height }))); let size; try { size = outputSize(corners, 2600); } catch { toast(t('ie.flatErr')); return; }
    try { ctx.commit((s) => { const g = s.getContext('2d'), id = g.getImageData(0, 0, s.width, s.height), r = warp(id.data, s.width, s.height, corners, size.w, size.h), c = document.createElement('canvas'); c.width = r.w; c.height = r.h; c.getContext('2d').putImageData(new ImageData(r.data, r.w, r.h), 0, 0); return c; }); st.quad = null; } catch { toast(t('ie.flatErr')); }
  };
  const autoQuad = () => { const b = ctx.base(), id = b.getContext('2d').getImageData(0, 0, b.width, b.height), r = detectQuad(id.data, b.width, b.height); if (!r.found) toast(t('ie.noEdges')); st.quad = r.corners.map((c) => ({ x: c.x, y: c.y })); paintPts(); };
  const cutOut = () => { const b = ctx.base(); let share = 0; const id = b.getContext('2d').getImageData(0, 0, b.width, b.height), r = cutOutBackground(id.data, b.width, b.height, st.tol); share = r.share; if (share < 0.02 || share > 0.97) { toast(t(share < 0.02 ? 'ie.noBg' : 'ie.allBg')); return; } edit(() => r.data); st.fmt = 'png'; toast(t('ie.cutDone')); };
  const ink = () => h('div', { class: 'seg', role: 'group', 'aria-label': t('ie.ink') }, ...INKS.map(([c, n]) => { const b = h('button', { class: 'swatch', type: 'button', id: `ie-ink-${n}`, 'aria-label': `${t('ie.ink')}: ${t(`c.${n}`)}`, onclick: () => { st.ink = c; } }); b.style.background = c; b.style.border = '2px solid #888'; return b; }));
  const panels = {
    draw: () => [h('p', { class: 'muted' }, t('ie.drawHint')), seg('ie.dtool', DRAW_TOOLS.map((k) => [`ie.d.${k}`, k]), 'dtool'), ink(), slider('ie-dw', 'ie.lineW', 'dw', 1, 20),
      h('label', { class: 'item', for: 'ie-dfill' }, h('span', { class: 'grow' }, t('ie.dfill')), h('input', { type: 'checkbox', id: 'ie-dfill', checked: st.dfill || null, onchange: (e) => { st.dfill = e.target.checked; } }))],
    hide: () => [h('p', { class: 'muted' }, t('ie.hideHint')), seg('ie.hmode', [['ie.blur', 'blur'], ['ie.mosaic', 'mosaic']], 'hmode'), seg('ie.hshape', [['ie.brush', 'brush'], ['m.sh.rect', 'rect'], ['m.sh.ell', 'ell']], 'hshape'), slider('ie-hs', 'ie.strength', 'hstr', 1, 10), slider('ie-hb', 'ie.brushSize', 'hbr', 1, 10)],
    text: () => [h('label', { class: 'f', for: 'ie-txt' }, t('ie.text'), h('input', { type: 'text', id: 'ie-txt', maxlength: 60, value: st.text, oninput: (e) => { st.text = e.target.value; st.pick = ''; pickBox.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', 'false')); } })),
      pickBox = h('div', { class: 'seg', role: 'group', 'aria-label': t('ie.stickers') }, ...STICKERS.map((s) => { const b = h('button', { class: 'btn btn-ghost', type: 'button', 'aria-label': `${t('ie.sticker')} ${s}`, 'aria-pressed': String(st.pick === s), onclick: () => { st.pick = st.pick === s ? '' : s; pressed(pickBox, st.pick ? b : null); } }, s); return b; })),
      ink(), slider('ie-fs', 'ie.fsize', 'fsize', 2, 30), h('p', { class: 'muted' }, t('ie.tapPlace'))],
    fix: () => [seg('ie.ftool', [['ie.eraseT', 'erase'], ['ie.healT', 'heal'], ['ie.cloneT', 'clone'], ['ie.cutT', 'cut'], ['ie.flatT', 'flat']], 'ftool', () => { ctx.again(); }),
      ...(st.ftool === 'erase' ? [h('p', { class: 'muted' }, t('ie.eraseHint')), slider('ie-eb', 'ie.brushSize', 'hbr', 1, 10)]
        : st.ftool === 'heal' ? [h('p', { class: 'muted' }, t('ie.healHint')), slider('ie-hlb', 'ie.brushSize', 'hbr', 1, 10)]
        : st.ftool === 'clone' ? [h('p', { class: 'muted' }, t('ie.cloneHint')), slider('ie-cb', 'ie.brushSize', 'hbr', 1, 10), h('button', { class: 'btn btn-ghost', type: 'button', id: 'ie-cnew', onclick: () => { st.csrc = null; toast(t('ie.cloneNew')); } }, t('ie.cloneNewB'))]
        : st.ftool === 'cut' ? [h('p', { class: 'muted' }, t('ie.cutHint')), slider('ie-tol', 'ie.tol', 'tol', 10, 120), h('button', { class: 'btn btn-ghost', type: 'button', id: 'ie-cut', onclick: cutOut }, t('ie.cut'))]
        : [h('p', { class: 'muted' }, t('ie.flatHint')), h('div', { class: 'seg' }, h('button', { class: 'btn btn-ghost', type: 'button', id: 'ie-find', onclick: autoQuad }, t('ie.find')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'ie-flat', onclick: flatten }, t('ie.flat')))])],
  };
  let pickBox;
  /** Called by the editor whenever the tab or the picture changes. */
  const sync = () => { const on = st.tab === 'hide' || st.tab === 'draw' || st.tab === 'text' || (st.tab === 'fix' && (st.ftool === 'erase' || st.ftool === 'clone' || st.ftool === 'heal')); ov.hidden = !on; ov.style.cursor = st.tab === 'text' ? 'text' : 'crosshair'; pts.hidden = !(st.tab === 'fix' && st.ftool === 'flat'); if (!pts.hidden) paintPts(); if (on) sizeOv(); };
  return { panels, sync };
}
