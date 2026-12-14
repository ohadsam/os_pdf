// Highlights where the searched words are on the pages that matched (drawn over the page, nothing is written to the file). Skips rotated pages (their text positions differ).
import { h } from '../util.js';
import { norm } from '../search.js';
import { textItems } from '../pdf/engine.js';
export async function markHits(mounted, pdf, sizes, find) {
  const words = norm(find.q).split(' ').filter(Boolean).slice(0, 6); if (!words.length) return;
  for (const n of find.pages.slice(0, 40)) {
    const box = mounted?.boxes[n - 1]; if (!box || box.el.querySelector('.hit')) continue; const s = sizes[n - 1];
    try { if ((await pdf.getPage(n)).rotate % 360) continue; let cap = 300; for (const it of await textItems(pdf, [n])) { if (cap-- <= 0) break; const x = norm(it.str); if (!words.some((w) => x.includes(w))) continue; box.el.append(h('span', { class: 'hit', 'aria-hidden': 'true', 'data-w': words[0] })); const e = box.el.lastChild; e.style.left = `${(it.x / s.w) * 100}%`; e.style.top = `${((it.y - it.h) / s.h) * 100}%`; e.style.width = `${(it.w / s.w) * 100}%`; e.style.height = `${(it.h * 1.2 / s.h) * 100}%`; } } catch { /* a page that cannot be read just gets no highlight */ }
  }
}
