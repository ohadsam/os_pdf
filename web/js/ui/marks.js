// Marking tools for the editor: highlight, underline, strike-through, free pen and black-out (redaction). Drag on a page to draw; the marks are items like any other (move, copy, delete, undo).
// Geometry is stored as fractions of the page. A pen stroke keeps its points relative to its own box so it can be moved. Black-out pages are saved as pictures (pdf/redact.js) so the hidden text is really gone.
import { h } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { openSheet } from './sheet.js';
import { COLORS } from './format.js';
export const TOOLS = [['hl', 'wand', 'm.hl'], ['ul', 'minus', 'm.ul'], ['st', 'minus', 'm.st'], ['pen', 'edit', 'm.pen'], ['redact', 'shield', 'm.redact']];
export const MARK_COLORS = { hl: '#ffe14d', ul: '#111111', st: '#b00020', redact: '#000000' };
const NS = 'http://www.w3.org/2000/svg';
/** Opens the tool sheet; resolves to {tool, color} or null (cancel) / {tool:null} (stop marking). */
export function markSheet(current) {
  return new Promise((res) => {
    let pen = '#b00020', done = false; const fin = (v, close) => { if (!done) { done = true; close(); res(v); } };
    const s = openSheet((close) => [h('h2', null, t('m.title')), h('p', { class: 'muted' }, t('m.hint')),
      h('div', { class: 'list' }, ...TOOLS.map(([id, ic, key]) => h('button', { class: 'item', type: 'button', 'aria-pressed': String(current === id), onclick: () => fin({ tool: id, color: id === 'pen' ? pen : MARK_COLORS[id] }, close) }, icon(ic), h('span', { class: 'grow' }, h('b', null, t(key)), h('br'), h('span', { class: 'muted' }, t(`${key}.h`)))))),
      h('div', { class: 'seg', role: 'group', 'aria-label': t('m.penColor') }, ...COLORS.map(([c, name]) => { const b = h('button', { class: 'swatch', type: 'button', 'aria-label': `${t('m.penColor')}: ${t(`c.${name}`)}`, onclick: () => { pen = c; } }); b.style.background = c; return b; })),
      h('div', { class: 'actions' }, current && h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => fin({ tool: null }, close) }, t('m.stop')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => fin(null, close) }, t('cancel')))], { label: t('m.title') });
    new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); if (!done) { done = true; res(null); } } }).observe(document.body, { childList: true, subtree: true });
  });
}
/** Draws the DOM of a mark item into its element (the editor sets left/top). */
export function renderMark(el, it) {
  el.style.width = `${it.w * 100}%`; el.style.height = `${it.h * 100}%`; el.dataset.mark = it.mark; el.setAttribute('aria-label', t(`m.${it.mark}`));
  if (it.mark === 'pen') {
    let svg = el.querySelector('svg');
    if (!svg) { svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true'); const pl = document.createElementNS(NS, 'polyline'); pl.setAttribute('fill', 'none'); pl.setAttribute('stroke-width', '3'); pl.setAttribute('stroke-linecap', 'round'); pl.setAttribute('stroke-linejoin', 'round'); pl.setAttribute('vector-effect', 'non-scaling-stroke'); svg.append(pl); el.append(svg); }
    const pl = svg.firstChild; pl.setAttribute('stroke', it.color); pl.setAttribute('points', it.pts.map(([x, y]) => `${(x * 100).toFixed(2)},${(y * 100).toFixed(2)}`).join(' '));
  } else if (it.mark === 'redact') { el.style.background = '#000'; }
  else if (it.mark === 'hl') { el.style.background = it.color; el.style.opacity = '0.45'; }
  else { el.style.background = 'transparent'; el.style.borderBottom = `3px solid ${it.color}`; if (it.mark === 'st') { el.style.borderBottom = '0'; el.style.backgroundImage = `linear-gradient(${it.color},${it.color})`; el.style.backgroundSize = '100% 3px'; el.style.backgroundPosition = 'center'; el.style.backgroundRepeat = 'no-repeat'; } }
}
/** Lets a page overlay draw marks while a tool is active. @param {HTMLElement} o overlay @param {number} page @param {()=>{tool:string,color:string}|null} tool @param {(item:object)=>void} add */
export function attachMarks(o, page, tool, add) {
  let st = null, pv = null;
  const pt = (e) => { const r = o.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  o.addEventListener('pointerdown', (e) => { const tl = tool(); if (!tl || e.target !== o) return; e.stopImmediatePropagation(); e.preventDefault(); o.setPointerCapture(e.pointerId); st = { tl, a: pt(e), pts: [pt(e)] }; pv = h('div', { class: 'it mark pv' }); o.append(pv); }, true);
  o.addEventListener('pointermove', (e) => { if (!st) return; const p = pt(e); st.pts.push(p); const b = box(st); const it = { mark: st.tl.tool, color: st.tl.color, x: b.x, y: b.y, w: b.w, h: b.h, pts: rel(st.pts, b) }; pv.style.left = `${b.x * 100}%`; pv.style.top = `${b.y * 100}%`; pv.replaceChildren(); renderMark(pv, it); });
  const end = (commit) => (e) => { if (!st) return; e.stopImmediatePropagation(); const s = st, b = box(s); st = null; pv?.remove(); pv = null; if (!commit) return; const min = s.tl.tool === 'pen' ? 0.004 : 0.01; if (b.w < min && b.h < min) return; const hh = s.tl.tool === 'ul' || s.tl.tool === 'st' ? Math.max(b.h, 0.012) : b.h; add({ kind: 'mark', mark: s.tl.tool, color: s.tl.color, page, x: b.x, y: b.y, w: Math.max(b.w, 0.004), h: Math.max(hh, 0.004), pts: s.tl.tool === 'pen' ? rel(s.pts, { ...b, w: Math.max(b.w, 0.004), h: Math.max(b.h, 0.004) }) : undefined }); };
  o.addEventListener('pointerup', end(true), true); o.addEventListener('pointercancel', end(false), true);
}
function box(s) { if (s.tl.tool === 'pen') { let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (const [px, py] of s.pts) { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; } return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; } const [ax, ay] = s.a, [bx, by] = s.pts[s.pts.length - 1]; return { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(ax - bx), h: Math.abs(ay - by) }; }
const thin = (pts, max = 600) => (pts.length <= max ? pts : pts.filter((_, i) => i % Math.ceil(pts.length / max) === 0 || i === pts.length - 1)); // decimate (keeps both ends) instead of cutting the tail off
const rel = (pts, b) => thin(pts).map(([x, y]) => [b.w ? (x - b.x) / b.w : 0, b.h ? (y - b.y) / b.h : 0]);
