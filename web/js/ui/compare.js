// Compare screen (#/compare): the open file against another version; lists the pages that differ with removed / added words marked.
import { h, setChildren, toast } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur, pickFiles, readFile } from '../doc.js';
import { go } from '../router.js';
import { openPdf, pageText, pageSizes, renderPage, textItems } from '../pdf/engine.js';
import { comparePages, withContext, changedWords, wordBoxes } from '../pdf/compare.js';
import { askPassword } from './home.js';
let other = null, rendering = Promise.resolve();
/** Both versions of a differing page side by side: removed words boxed in red on the old one, added words boxed in green on the new one. Drawn when scrolled near. */
function pics(x, A, B, sizesA, sizesB) {
  const ch = changedWords(x.runs), side = (doc, sizes, set, cls, label, n) => {
    if (n > sizes.length) return h('div', { class: 'cmp-side muted' }, label, ': ', t('cmp.missing')); const s = sizes[n - 1], cv = h('canvas', { 'aria-hidden': 'true' }), box = h('div', { class: `cmp-pic ${cls}`, role: 'img', 'aria-label': `${label}: ${t('cmp.picAlt', { n })}` }, cv);
    let drawn = false; const io = new IntersectionObserver((es) => { if (!es[0].isIntersecting || drawn) return; drawn = true; io.disconnect(); rendering = rendering.then(async () => {
      try { await renderPage(doc, n, cv, 420, 1); const items = await textItems(doc, [n]); for (const b of wordBoxes(items, set)) { const m = h('i', { class: 'cmp-box' }); m.style.left = `${(b.x / s.w) * 100}%`; m.style.top = `${(b.y / s.h) * 100}%`; m.style.width = `${(b.w / s.w) * 100}%`; m.style.height = `${(b.h / s.h) * 100}%`; box.append(m); } } catch { /* the word list below still tells the story */ }
    }); }, { rootMargin: '200px' }); io.observe(box); return h('figure', { class: 'cmp-side' }, box, h('figcaption', { class: 'muted' }, label));
  };
  return h('div', { class: 'cmp-pics' }, side(A, sizesA, ch.del, 'old', t('cmp.old'), x.page), side(B, sizesB, ch.add, 'new', t('cmp.new'), x.page));
}
export function unmountCompare() { try { other?.destroy(); } catch { /* gone */ } other = null; }
export function comparePage(main) {
  if (!cur.pdf) { go('/'); return; }
  const box = h('div', { class: 'cmp', role: 'region', 'aria-live': 'polite' }, h('p', { class: 'muted' }, t('cmp.lead', { name: cur.name })));
  const pick = h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => {
    const [f] = await pickFiles({ accept: '.pdf,application/pdf' }); if (!f) return; pick.disabled = true; setChildren(box, h('p', { class: 'muted', role: 'status' }, t('cmp.working')));
    try {
      const r = await readFile(f); unmountCompare(); other = await openPdf(r.bytes, askPassword); const A = cur.pdf, B = other;
      const sizesA = await pageSizes(A), sizesB = await pageSizes(B), rows = await comparePages((n) => pageText(A, n), (n) => pageText(B, n), A.numPages, B.numPages), diff = rows.filter((x) => !x.same);
      setChildren(box, h('p', { class: `note ${diff.length ? 'warn' : 'good'}`, role: 'status' }, diff.length ? t('cmp.diff', { n: diff.length, m: rows.length }) : t('cmp.same')), h('p', { class: 'muted' }, t('cmp.legend', { a: cur.name, b: r.name })),
        ...diff.map((x) => h('section', { class: 'cmp-page' }, h('h2', null, t('cmp.page', { n: x.page, a: x.added, r: x.removed })), pics(x, A, B, sizesA, sizesB), h('p', { dir: 'auto' }, ...withContext(x.runs).flatMap((run) => [h(run.t === 'del' ? 'del' : run.t === 'add' ? 'ins' : 'span', { class: run.t === 'same' || run.t === 'gap' ? 'muted' : null }, run.text), ' ']))))); 
    } catch (e) { setChildren(box, h('p', { class: 'note warn' }, t(e.message === 'too-big' ? 'err.tooBig' : 'err.broken'))); toast(t('err.broken')); } finally { pick.disabled = false; }
  } }, icon('open'), t('cmp.pick'));
  setChildren(main, h('section', { class: 'page' }, h('h1', null, t('cmp.title')), pick, box));
}
