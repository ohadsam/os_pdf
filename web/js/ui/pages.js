// Lazy page rendering: a column of page boxes (sized from the PDF), canvases drawn only near the screen, one render at a time. Shared by viewer and editor.
import { h } from '../util.js';
import { renderPage } from '../pdf/engine.js';
export function mountPages(host, pdf, sizes, { zoom = 1, overlay, onPage } = {}) {
  const boxes = [], state = { zoom }; let queue = Promise.resolve(), alive = true;
  const width = () => Math.max(220, Math.min(host.clientWidth - 16, 1000)) * state.zoom;
  const layout = () => { const w = width(); boxes.forEach((b, i) => { const s = sizes[i]; b.el.style.width = `${w}px`; b.el.style.height = `${(w * s.h) / s.w}px`; b.cssW = w; b.drawn = 0; b.canvas.width = b.canvas.height = 1; }); };
  const draw = (b) => { if (b.drawn === b.cssW || !alive) return; b.drawn = b.cssW; queue = queue.then(() => alive && b.near ? renderPage(pdf, b.n, b.canvas, b.cssW).catch(() => { b.drawn = 0; }) : (b.drawn = 0)); };
  const io = new IntersectionObserver((es) => { for (const e of es) { const b = e.target._b; b.near = e.isIntersecting; if (b.near) draw(b); else if (b.drawn) { b.drawn = 0; b.canvas.width = b.canvas.height = 1; } } }, { rootMargin: '900px 0px' });
  const seen = new Set(); let last = 0; // the current page = the top-most page that is at least 45% visible
  const vis = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting && e.intersectionRatio > 0.45) seen.add(e.target._b.n); else seen.delete(e.target._b.n); } const n = seen.size ? Math.min(...seen) : 0; if (n && n !== last) { last = n; onPage?.(n); } }, { threshold: [0.45, 0.8] });
  sizes.forEach((s, i) => {
    const canvas = h('canvas', { 'aria-hidden': 'true' }), el = h('div', { class: 'pagebox', 'data-page': i + 1 }, canvas);
    const b = { n: i + 1, el, canvas, near: false, drawn: 0, cssW: 0 }; el._b = b; boxes.push(b);
    if (overlay) el.append(overlay(i + 1, s));
    host.append(el); io.observe(el); vis.observe(el);
  });
  layout();
  const ro = new ResizeObserver(() => { if (Math.abs(width() - (boxes[0]?.cssW || 0)) > 2) { layout(); boxes.filter((b) => b.near).forEach(draw); } }); ro.observe(host);
  return {
    boxes,
    setZoom(z) { state.zoom = Math.min(4, Math.max(0.5, z)); layout(); boxes.filter((b) => b.near).forEach(draw); return state.zoom; },
    get zoom() { return state.zoom; },
    scrollTo(n) { boxes[n - 1]?.el.scrollIntoView({ block: 'start' }); },
    destroy() { alive = false; io.disconnect(); vis.disconnect(); ro.disconnect(); },
  };
}
