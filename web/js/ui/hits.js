// Highlights where the searched words are on the pages that matched (drawn over the page, nothing is written to the file). Skips rotated pages (their text positions differ).
import { h } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { norm } from '../search.js';
import { textItems } from '../pdf/engine.js';
export async function markHits(mounted, pdf, sizes, find) {
  const words = norm(find.q).split(' ').filter(Boolean).slice(0, 6); if (!words.length) return;
  for (const n of find.pages.slice(0, 40)) {
    const box = mounted?.boxes[n - 1]; if (!box || box.el.querySelector('.hit')) continue; const s = sizes[n - 1];
    try { if ((await pdf.getPage(n)).rotate % 360) continue; let cap = 300; for (const it of await textItems(pdf, [n])) { if (cap-- <= 0) break; const x = norm(it.str); if (!words.some((w) => x.includes(w))) continue; box.el.append(h('span', { class: 'hit', 'aria-hidden': 'true', 'data-w': words[0] })); const e = box.el.lastChild; e.style.left = `${(it.x / s.w) * 100}%`; e.style.top = `${((it.y - it.h) / s.h) * 100}%`; e.style.width = `${(it.w / s.w) * 100}%`; e.style.height = `${(it.h * 1.2 / s.h) * 100}%`; } } catch { /* a page that cannot be read just gets no highlight */ }
  }
}

/** A small "result 2 of 5" bar with previous / next, to step through the pages that matched. Returns the element (or null when there is only one page). */
export function findBar(mounted, find, onClose) {
  const pages = [...new Set(find.pages)].sort((a, b) => a - b); if (pages.length < 2) return null; let i = 0;
  const label = h('span', { role: 'status' }), go = (d) => { i = (i + d + pages.length) % pages.length; mounted?.scrollTo(pages[i]); label.textContent = t('fb.of', { i: i + 1, n: pages.length, p: pages[i] }); };
  const bar = h('div', { class: 'findbar', role: 'group', 'aria-label': t('fb.title') }, h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('fb.prev'), onclick: () => go(-1) }, icon('back', 'flip-rtl')), label,
    h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('fb.next'), onclick: () => go(1) }, icon('back', 'flip-rtl-r')), h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('close'), onclick: () => { bar.remove(); onClose?.(); } }, icon('x')));
  label.textContent = t('fb.of', { i: 1, n: pages.length, p: pages[0] }); return bar;
}
