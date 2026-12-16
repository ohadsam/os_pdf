// Lazy page rendering: a column of page boxes (sized from the PDF), canvases drawn only near the screen, one render at a time. Shared by viewer and editor.
import { h } from '../util.js';
import { renderPage } from '../pdf/engine.js';
export function mountPages(host, pdf, sizes, { zoom = 1, overlay, onPage } = {}) {
  const boxes = [], state = { zoom }; let queue = Promise.resolve(), alive = true, fast = false, idle = 0, lastY = 0, lastT = 0;
  const width = () => Math.max(220, Math.min(host.clientWidth - 16, 1000)) * state.zoom;
  const layout = () => { const w = width(); boxes.forEach((b, i) => { const s = sizes[i]; b.el.style.width = `${w}px`; b.el.style.height = `${(w * s.h) / s.w}px`; b.cssW = w; b.drawn = 0; b.canvas.width = b.canvas.height = 1; }); };
  // While the person flings the page past, new pages are drawn at half resolution (quick); when the scrolling stops they are redrawn sharp.
  // A small cache of the last sharp pages (as bitmaps): scrolling back to a page shows it at once instead of rendering it again.
  const cache = new Map(), CAP = 8, keyOf = (b) => `${b.n}|${Math.round(b.cssW)}`;
  const remember = (b) => { const k = keyOf(b); createImageBitmap(b.canvas).then((bm) => { if (!alive) { bm.close(); return; } cache.get(k)?.close(); cache.delete(k); cache.set(k, bm); while (cache.size > CAP) { const [old] = cache.keys(); cache.get(old).close(); cache.delete(old); } }).catch(() => {}); };
  const draw = (b) => { if (b.drawn === b.cssW || !alive) return; b.drawn = b.cssW; const low = fast; queue = queue.then(() => { if (!(alive && b.near)) { b.drawn = 0; return null; } b.low = low;
    const hit = !low && cache.get(keyOf(b)); if (hit) { cache.delete(keyOf(b)); cache.set(keyOf(b), hit); b.canvas.width = hit.width; b.canvas.height = hit.height; b.canvas.getContext('2d').drawImage(hit, 0, 0); return null; }
    return renderPage(pdf, b.n, b.canvas, b.cssW, low ? 0.5 : undefined).then(() => { if (!low && b.drawn === b.cssW) remember(b); }).catch(() => { b.drawn = 0; }); }); };
  const onScroll = () => { const now = performance.now(), y = scrollY + (host.scrollTop || 0), v = Math.abs(y - lastY) / Math.max(1, now - lastT); lastY = y; lastT = now; if (v > 2.5) fast = true; clearTimeout(idle); idle = setTimeout(() => { fast = false; for (const b of boxes) if (b.near && b.low) { b.low = false; b.drawn = 0; draw(b); } }, 220); };
  addEventListener('scroll', onScroll, { passive: true }); host.addEventListener('scroll', onScroll, { passive: true });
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
    destroy() { alive = false; cache.forEach((bm) => bm.close()); cache.clear(); clearTimeout(idle); removeEventListener('scroll', onScroll); host.removeEventListener('scroll', onScroll); io.disconnect(); vis.disconnect(); ro.disconnect(); },
  };
}
