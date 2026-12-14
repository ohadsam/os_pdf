// Compare screen (#/compare): the open file against another version; lists the pages that differ with removed / added words marked.
import { h, setChildren, toast } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur, pickFiles, readFile } from '../doc.js';
import { go } from '../router.js';
import { openPdf, pageText } from '../pdf/engine.js';
import { comparePages, withContext } from '../pdf/compare.js';
import { askPassword } from './home.js';
let other = null;
export function unmountCompare() { try { other?.destroy(); } catch { /* gone */ } other = null; }
export function comparePage(main) {
  if (!cur.pdf) { go('/'); return; }
  const box = h('div', { class: 'cmp', role: 'region', 'aria-live': 'polite' }, h('p', { class: 'muted' }, t('cmp.lead', { name: cur.name })));
  const pick = h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => {
    const [f] = await pickFiles({ accept: '.pdf,application/pdf' }); if (!f) return; pick.disabled = true; setChildren(box, h('p', { class: 'muted', role: 'status' }, t('cmp.working')));
    try {
      const r = await readFile(f); unmountCompare(); other = await openPdf(r.bytes, askPassword); const A = cur.pdf, B = other;
      const rows = await comparePages((n) => pageText(A, n), (n) => pageText(B, n), A.numPages, B.numPages), diff = rows.filter((x) => !x.same);
      setChildren(box, h('p', { class: `note ${diff.length ? 'warn' : 'good'}`, role: 'status' }, diff.length ? t('cmp.diff', { n: diff.length, m: rows.length }) : t('cmp.same')), h('p', { class: 'muted' }, t('cmp.legend', { a: cur.name, b: r.name })),
        ...diff.map((x) => h('section', { class: 'cmp-page' }, h('h2', null, t('cmp.page', { n: x.page, a: x.added, r: x.removed })), h('p', { dir: 'auto' }, ...withContext(x.runs).flatMap((run) => [h(run.t === 'del' ? 'del' : run.t === 'add' ? 'ins' : 'span', { class: run.t === 'same' || run.t === 'gap' ? 'muted' : null }, run.text), ' ']))))); 
    } catch (e) { setChildren(box, h('p', { class: 'note warn' }, t(e.message === 'too-big' ? 'err.tooBig' : 'err.broken'))); toast(t('err.broken')); } finally { pick.disabled = false; }
  } }, icon('open'), t('cmp.pick'));
  setChildren(main, h('section', { class: 'page' }, h('h1', null, t('cmp.title')), pick, box));
}
