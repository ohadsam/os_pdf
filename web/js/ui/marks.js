// Marking tools for the editor: highlight, underline, strike-through, free pen and black-out (redaction). Drag on a page to draw; the marks are items like any other (move, copy, delete, undo).
// Geometry is stored as fractions of the page. A pen stroke keeps its points relative to its own box so it can be moved. Black-out pages are saved as pictures (pdf/redact.js) so the hidden text is really gone.
import { h } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { openSheet } from './sheet.js';
import { COLORS } from './format.js';
export const TOOLS = [['hl', 'wand', 'm.hl'], ['ul', 'minus', 'm.ul'], ['st', 'minus', 'm.st'], ['pen', 'edit', 'm.pen'], ['redact', 'shield', 'm.redact'], ['rpen', 'edit', 'm.rpen'], ['rect', 'square', 'm.rect'], ['ell', 'circle', 'm.ell'], ['arrow', 'arrow', 'm.arrow'], ['erase', 'eraser', 'm.erase']];
export const WIDTHS = [['m.w1', 1.8], ['m.w2', 3.5], ['m.w3', 7]];
const SHAPES = new Set(['pen', 'rpen', 'rect', 'ell', 'arrow']), isPen = (x) => x === 'pen' || x === 'rpen'; // rpen = the black marker: a thick freehand black-out
/** Cover-up (black-out) shapes and fill colours; the colour is also used by the black marker. */
export const COVER_SHAPES = [['rect', 'm.sh.rect'], ['round', 'm.sh.round'], ['ell', 'm.sh.ell']];
export const COVER_COLORS = [['#000000', 'black'], ['#ffffff', 'white'], ['#555555', 'gray'], ['#1b3fa0', 'blue'], ['#b00020', 'red'], ['#fff3b0', 'yellow']];
/** CSS corner rounding of a cover-up shape (rectangle / rounded rectangle / ellipse). */
export const shapeRadius = (shape) => (shape === 'ell' ? '50%' : shape === 'round' ? '18%' : '0');
export const MARK_COLORS = { hl: '#ffe14d', ul: '#111111', st: '#b00020', redact: '#000000' };
const NS = 'http://www.w3.org/2000/svg';
/** Opens the tool sheet; resolves to {tool, color} or null (cancel) / {tool:null} (stop marking). */
export function markSheet(current) {
  return new Promise((res) => {
    let pen = '#b00020', sw = 3.5, done = false, cov = '#000000', shp = 'rect'; const fin = (v, close) => { if (!done) { done = true; close(); res(v); } };
    const s = openSheet((close) => [h('h2', null, t('m.title')), h('p', { class: 'muted' }, t('m.hint')),
      h('div', { class: 'list' }, ...TOOLS.map(([id, ic, key]) => h('button', { class: 'item', type: 'button', 'aria-pressed': String(current === id), onclick: () => fin({ tool: id, color: id === 'rpen' || id === 'redact' ? cov : SHAPES.has(id) ? pen : MARK_COLORS[id] || '#000000', sw: id === 'rpen' ? sw * 3.5 : sw, shape: id === 'redact' ? shp : undefined }, close) }, icon(ic), h('span', { class: 'grow' }, h('b', null, t(key)), h('br'), h('span', { class: 'muted' }, t(`${key}.h`)))))),
      h('div', { class: 'seg', role: 'group', 'aria-label': t('m.shape') }, ...COVER_SHAPES.map(([id, key]) => { const b = h('button', { class: 'btn btn-ghost', type: 'button', id: `m-shape-${id}`, 'aria-pressed': String(id === shp), onclick: () => { shp = id; b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); } }, t(key)); return b; })),
      h('div', { class: 'seg', role: 'group', 'aria-label': t('m.cover') }, ...COVER_COLORS.map(([c, name]) => { const b = h('button', { class: 'swatch', type: 'button', id: `m-cover-${name}`, 'aria-label': `${t('m.cover')}: ${t(`c.${name}`)}`, onclick: () => { cov = c; } }); b.style.background = c; b.style.border = '2px solid #888'; return b; })),
      h('div', { class: 'seg', role: 'group', 'aria-label': t('m.penColor') }, ...COLORS.map(([c, name]) => { const b = h('button', { class: 'swatch', type: 'button', 'aria-label': `${t('m.penColor')}: ${t(`c.${name}`)}`, onclick: () => { pen = c; } }); b.style.background = c; return b; })),
      h('div', { class: 'seg', role: 'group', 'aria-label': t('m.width') }, ...WIDTHS.map(([k, v]) => { const b = h('button', { class: 'btn btn-ghost', type: 'button', 'aria-pressed': String(v === sw), onclick: () => { sw = v; b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); } }, t(k)); return b; })),
      h('div', { class: 'actions' }, current && h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => fin({ tool: null }, close) }, t('m.stop')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => fin(null, close) }, t('cancel')))], { label: t('m.title') });
    new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); if (!done) { done = true; res(null); } } }).observe(document.body, { childList: true, subtree: true });
  });
}
/** Draws the DOM of a mark item into its element (the editor sets left/top). */
/** Start and tip of an arrow, as fractions of its own box. */
export const arrowPts = (it) => (Array.isArray(it.pts) && it.pts.length > 1 ? [it.pts[0], it.pts[it.pts.length - 1]] : [[0, 0], [1, 1]]);
/** The two barbs of an arrow head (points near the tip, in box fractions; the box aspect is ignored so heads stay a sensible size on screen). */
export function head(a, c, it, len = 0.18) {
  const ar = (it.w && it.h) ? (it.w / it.h) * 0.707 : 1, dx = (c[0] - a[0]) * ar, dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, k = Math.min(len, l * 0.6), out = [];
  for (const s of [1, -1]) { const ang = Math.PI / 6 * s, rx = ux * Math.cos(ang) - uy * Math.sin(ang), ry = ux * Math.sin(ang) + uy * Math.cos(ang); out.push([c[0] - (rx * k) / ar, c[1] - ry * k]); }
  return [[out[0]], [out[1]]];
}
export function renderMark(el, it) {
  el.style.width = `${it.w * 100}%`; el.style.height = `${it.h * 100}%`; el.dataset.mark = it.mark; el.setAttribute('aria-label', t(`m.${it.mark}`));
  if (SHAPES.has(it.mark)) {
    let svg = el.querySelector('svg'); const mk = (n) => document.createElementNS(NS, n);
    if (!svg) { svg = mk('svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true'); el.append(svg); }
    const kind = it.mark === 'ell' ? 'ellipse' : it.mark === 'rect' ? 'rect' : 'polyline'; let g = svg.firstChild;
    if (!g || g.localName !== kind) { while (svg.firstChild) svg.firstChild.remove(); g = mk(kind); g.setAttribute('fill', 'none'); g.setAttribute('stroke-linecap', 'round'); g.setAttribute('stroke-linejoin', 'round'); g.setAttribute('vector-effect', 'non-scaling-stroke'); svg.append(g); }
    g.setAttribute('stroke', it.color); g.setAttribute('stroke-width', String((it.sw || 1.8) * 1.4));
    const P = (a) => a.map(([x, y]) => `${(x * 100).toFixed(2)},${(y * 100).toFixed(2)}`).join(' ');
    if (isPen(it.mark)) g.setAttribute('points', P(it.pts || [])); else if (it.mark === 'rect') { for (const [k, v] of [['x', 1], ['y', 1], ['width', 98], ['height', 98]]) g.setAttribute(k, String(v)); } else if (it.mark === 'ell') { for (const [k, v] of [['cx', 50], ['cy', 50], ['rx', 49], ['ry', 49]]) g.setAttribute(k, String(v)); }
    else { const [a, c] = arrowPts(it); g.setAttribute('points', P([a, c, ...head(a, c, it)[0], c, ...head(a, c, it)[1]])); }
  } else if (it.mark === 'redact') { el.style.background = it.color || '#000'; el.style.borderRadius = shapeRadius(it.shape); }
  else if (it.mark === 'hl') { el.style.background = it.color; el.style.opacity = '0.45'; }
  else { el.style.background = 'transparent'; el.style.borderBottom = `3px solid ${it.color}`; if (it.mark === 'st') { el.style.borderBottom = '0'; el.style.backgroundImage = `linear-gradient(${it.color},${it.color})`; el.style.backgroundSize = '100% 3px'; el.style.backgroundPosition = 'center'; el.style.backgroundRepeat = 'no-repeat'; } }
}
/** Lets a page overlay draw marks while a tool is active. @param {HTMLElement} o overlay @param {number} page @param {()=>{tool:string,color:string}|null} tool @param {(item:object)=>void} add */
export function attachMarks(o, page, tool, add) {
  let st = null, pv = null;
  const pt = (e) => { const r = o.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  o.addEventListener('pointerdown', (e) => { const tl = tool(); if (!tl || e.target !== o) return; e.stopImmediatePropagation(); e.preventDefault(); o.setPointerCapture(e.pointerId); st = { tl, a: pt(e), pts: [pt(e)] }; if (tl.tool === 'erase') { st = null; return; }; pv = h('div', { class: 'it mark pv' }); o.append(pv); }, true);
  o.addEventListener('pointermove', (e) => { if (!st) return; const p = pt(e); st.pts.push(p); const b = box(st); const it = { mark: st.tl.tool, color: st.tl.color, sw: st.tl.sw, x: b.x, y: b.y, w: b.w, h: b.h, pts: rel(st.tl.tool === 'arrow' ? [st.a, p] : st.pts, b) }; pv.style.left = `${b.x * 100}%`; pv.style.top = `${b.y * 100}%`; pv.replaceChildren(); renderMark(pv, it); });
  const end = (commit) => (e) => { if (!st) return; e.stopImmediatePropagation(); const s = st, b = box(s); st = null; pv?.remove(); pv = null; if (!commit) return; const min = isPen(s.tl.tool) ? 0.004 : s.tl.tool === 'arrow' ? 0.02 : 0.01; if (b.w < min && b.h < min) return; const hh = s.tl.tool === 'ul' || s.tl.tool === 'st' ? Math.max(b.h, 0.012) : b.h; add({ kind: 'mark', mark: s.tl.tool, color: s.tl.color, shape: s.tl.tool === 'redact' ? s.tl.shape || 'rect' : undefined, sw: SHAPES.has(s.tl.tool) ? s.tl.sw : undefined, page, x: b.x, y: b.y, w: Math.max(b.w, 0.004), h: Math.max(hh, 0.004), pts: isPen(s.tl.tool) ? rel(s.pts, { ...b, w: Math.max(b.w, 0.004), h: Math.max(b.h, 0.004) }) : s.tl.tool === 'arrow' ? rel([s.a, s.pts[s.pts.length - 1]], { ...b, w: Math.max(b.w, 0.004), h: Math.max(b.h, 0.004) }) : undefined }); };
  o.addEventListener('pointerup', end(true), true); o.addEventListener('pointercancel', end(false), true);
}
function box(s) { if (isPen(s.tl.tool)) { let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (const [px, py] of s.pts) { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; } return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; } const [ax, ay] = s.a, [bx, by] = s.pts[s.pts.length - 1]; return { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(ax - bx), h: Math.abs(ay - by) }; }
const thin = (pts, max = 600) => (pts.length <= max ? pts : pts.filter((_, i) => i % Math.ceil(pts.length / max) === 0 || i === pts.length - 1)); // decimate (keeps both ends) instead of cutting the tail off
const rel = (pts, b) => thin(pts).map(([x, y]) => [b.w ? (x - b.x) / b.w : 0, b.h ? (y - b.y) / b.h : 0]);
