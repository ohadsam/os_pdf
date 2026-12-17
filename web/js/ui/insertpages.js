// "Add pages from another file": pick a PDF, say which of its pages and where they go; makes a new file (the original stays as it is).
import { h, toast, baseName } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur, pickFiles, readFile } from '../doc.js';
import { openSheet } from './sheet.js';
import { run } from './viewer.js';
import { openPdf } from '../pdf/engine.js';
import { loadPdfLib } from '../pdf/vendor.js';
import { buildFrom, insertPlan, MAX_PAGES_OUT } from '../pdf/organize.js';
import { parseRange } from '../pdf/printplan.js';
export async function insertPagesFlow() {
  const [f] = await pickFiles({ accept: '.pdf,application/pdf' }); if (!f) return;
  let other, count; try { other = await readFile(f); const d = await openPdf(other.bytes, async () => null); count = d.numPages; d.destroy?.(); } catch { toast(t('err.broken')); return; }
  const total = cur.pdf.numPages, range = h('input', { type: 'text', id: 'ip-range', dir: 'ltr', inputmode: 'numeric', autocomplete: 'off', placeholder: `1-${count}`, 'aria-describedby': 'ip-hint' }), where = h('select', { id: 'ip-where' }, h('option', { value: String(total) }, t('ip.end')), h('option', { value: '0' }, t('ip.start')), h('option', { value: 'n' }, t('ip.after'))), after = h('input', { type: 'number', id: 'ip-after', min: 1, max: total, value: '1', inputmode: 'numeric', dir: 'ltr', hidden: true, 'aria-label': t('ip.after') });
  where.addEventListener('change', () => { after.hidden = where.value !== 'n'; });
  openSheet((close) => [h('h2', null, t('ip.title')), h('p', { class: 'muted' }, t('ip.lead', { name: f.name, n: count })), h('label', { class: 'f', for: 'ip-range' }, t('ip.range'), range), h('p', { class: 'muted', id: 'ip-hint' }, t('pr.rangeHint'), ' ', h('bdi', { dir: 'ltr' }, '1-3, 5')),
    h('label', { class: 'f', for: 'ip-where' }, t('ip.where'), where), after,
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => {
      const pages = parseRange(range.value, count); if (!pages) { toast(t('ip.bad')); return; } const at = where.value === 'n' ? +after.value : +where.value; if (total + pages.length > MAX_PAGES_OUT) { toast(t('err.tooBig')); return; }
      close(); run(t('v.making'), async () => ({ bytes: await buildFrom(await loadPdfLib(), [cur.bytes, other.bytes], insertPlan(total, at, pages)), name: `${baseName(cur.name)}-added.pdf`, mime: 'application/pdf' }), true);
    } }, icon('plus'), t('ip.go')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')))], { label: t('ip.title') });
}
