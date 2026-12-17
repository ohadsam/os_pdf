// Print sheet: paper, orientation, pages per sheet, colour mode, quality, margins, scale, page range. Builds a print-ready PDF (pdf/print.js) and sends it to Android's print dialog,
// or opens it in the browser's PDF viewer to print from there. Everything stays on the device.
import { h, toast, announce, baseName } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur } from '../doc.js';
import { readJson, writeJson } from '../store.js';
import { openSheet } from './sheet.js';
import { resultSheet } from './shareSheet.js';
import { DEFAULTS, PER_SHEET, planPrint, parseRange } from '../pdf/printplan.js';
import { buildPrintPdf } from '../pdf/print.js';
import { isNative, printPdf } from '../native.js';
const OPTIONS = {
  paper: ['a4', 'a5', 'letter', 'legal'], orient: ['auto', 'portrait', 'landscape'], per: PER_SHEET, color: ['color', 'gray', 'bw'], quality: ['draft', 'normal', 'high'], margin: ['none', 'small', 'normal'], scale: ['fit', 'actual'],
};
const label = (key, v) => (key === 'paper' ? { a4: 'A4', a5: 'A5', letter: 'Letter', legal: 'Legal' }[v] : key === 'per' ? t('pr.perN', { n: v }) : t(`pr.${key}.${v}`));
export function printOptions() { const o = { ...DEFAULTS, ...readJson('print', {}) }; for (const [k, list] of Object.entries(OPTIONS)) if (!list.includes(o[k])) o[k] = DEFAULTS[k]; o.border = o.border === true; o.range = String(o.range || '').slice(0, 80); return o; }
export function printSheet() {
  const o = printOptions(), summary = h('p', { class: 'note', 'aria-live': 'polite' }), sizes = cur.sizes;
  const refresh = () => {
    const pages = parseRange(o.range, sizes.length), plan = pages && planPrint(o, sizes); summary.classList.toggle('warn', !plan);
    summary.textContent = plan ? t('pr.summary', { pages: pages.length, sheets: plan.sheets.length }) : t('pr.badRange'); writeJson('print', o);
  };
  const sel = (key) => { const id = `pr-${key}`, s = h('select', { id, onchange: () => { o[key] = key === 'per' ? +s.value : s.value; refresh(); } }, ...OPTIONS[key].map((v) => h('option', { value: String(v), selected: String(o[key]) === String(v) || null }, label(key, v)))); return h('label', { class: 'f', for: id }, t(`pr.${key}`), s); };
  const make = async (progress) => { const r = await buildPrintPdf(cur.pdf, cur.bytes, o, progress); return { ...r, name: `${baseName(cur.name)}-print.pdf` }; };
  const job = async (close, mode) => {
    if (!planPrint(o, sizes)) { toast(t('pr.badRange')); return; }
    close(); const bar = h('i'), s = openSheet(() => [h('h2', null, t('pr.making')), h('div', { class: 'progress', role: 'progressbar', 'aria-label': t('pr.making') }, bar)], { label: t('pr.making') });
    try {
      const r = await make((i, n) => { bar.style.inlineSize = `${Math.round((i / n) * 100)}%`; }); s.close();
      if (mode === 'save') { resultSheet({ bytes: r.bytes, name: r.name, mime: 'application/pdf' }, { title: t('pr.save') }); return; }
      if (isNative()) { if (printPdf(r.name, r.bytes, o.paper, r.landscape)) announce(t('pr.title')); else { toast(t('pr.failed')); resultSheet({ bytes: r.bytes, name: r.name, mime: 'application/pdf' }, { title: t('pr.save') }); } return; }
      const url = URL.createObjectURL(new Blob([r.bytes], { type: 'application/pdf' })), a = h('a', { href: url, target: '_blank', rel: 'noopener' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 120000); toast(t('pr.opened'));
    } catch (e) { s.close(); toast(t(e.message === 'range' ? 'pr.badRange' : 'pr.failed')); }
  };
  openSheet((close) => {
    const range = h('input', { type: 'text', id: 'pr-range', value: o.range, maxlength: 80, inputmode: 'text', autocomplete: 'off', 'aria-describedby': 'pr-range-hint', oninput: () => { o.range = range.value; refresh(); } });
    const border = h('input', { type: 'checkbox', id: 'pr-border', checked: o.border || null, onchange: () => { o.border = border.checked; refresh(); } });
    const booklet = h('input', { type: 'checkbox', id: 'pr-booklet', checked: o.booklet || null, onchange: () => { o.booklet = booklet.checked; refresh(); } });
    const body = [h('h2', null, t('pr.title')), h('p', { class: 'muted' }, t('pr.lead')),
      h('div', { class: 'grid2' }, sel('paper'), sel('orient'), sel('per'), sel('color'), sel('quality'), sel('margin'), sel('scale')),
      h('label', { class: 'f', for: 'pr-range' }, t('pr.range'), range), h('p', { class: 'muted', id: 'pr-range-hint' }, t('pr.rangeHint'), ' ', h('bdi', { dir: 'ltr' }, '1-3, 5')),
      h('label', { class: 'chk', for: 'pr-border' }, border, ' ', t('pr.border')), h('label', { class: 'chk', for: 'pr-booklet' }, booklet, ' ', t('pr.booklet')), h('p', { class: 'muted' }, t('pr.bookletHint')), summary,
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => job(close, 'print') }, icon('print'), t('pr.go')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => job(close, 'save') }, icon('save'), t('pr.save')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))];
    refresh(); return body;
  }, { label: t('pr.title') });
}
