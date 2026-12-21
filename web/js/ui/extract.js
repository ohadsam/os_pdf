// Two helpers that read the open file: "Suggest a file name" (what kind of document it is + name ideas) and "Table to Excel" (rows and columns to CSV).
// Text comes from the PDF itself; for a scan the person is asked before the (slow) text recognition runs. Nothing leaves the device.
import { h, toast, baseName } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { cur } from '../doc.js';
import { openSheet, confirmSheet } from './sheet.js';
import { resultSheet } from './shareSheet.js';
import { anim } from './art.js';
import { textItems, pagesToBlobs } from '../pdf/engine.js';
import { groupLines } from '../pdf/textedit.js';
import { docInfo } from '../pdf/docname.js';
import { wordsToTable, toCsv } from '../pdf/tables.js';
import { buildXlsx } from '../pdf/xlsxwrite.js';
import { loadZip } from '../pdf/vendor.js';
const MAX_PAGES = 30;
/** Words (with boxes) of the given pages: the PDF's own text, or OCR when it has none and the person agrees. */
async function wordsOf(pages) {
  const items = await textItems(cur.pdf, pages); if (items.length) return pages.map((n) => items.filter((i) => i.page === n).map((i) => ({ text: i.str, x0: i.x, x1: i.x + i.w, y0: i.y - i.h, y1: i.y })));
  if (!(await confirmSheet({ title: t('ex.scanQ'), text: t('ex.scanText'), ok: t('ex.scanGo'), cancel: t('cancel') }))) return null;
  const { recognize } = await import('../convert/ocr.js'), bar = h('i'), sh = openSheet(() => [anim('working'), h('h2', null, t('ocr.title')), h('div', { class: 'progress', role: 'progressbar', 'aria-label': t('ocr.title') }, bar)], { label: t('ocr.title') });
  try {
    const blobs = await pagesToBlobs(cur.pdf, { width: 1800, only: pages }), langs = getLanguage() === 'he' ? 'heb+eng' : 'eng+heb';
    return (await recognize(blobs.map((x) => x.blob), { langs, detail: true, onProgress: (i, n) => { bar.style.inlineSize = `${Math.round((i / n) * 100)}%`; } })).map((r) => r.words);
  } catch { toast(t('err.convert')); return null; } finally { sh.close(); }
}
export async function suggestName() {
  const pages = [1, Math.min(2, cur.pdf.numPages)].filter((n, i, a) => a.indexOf(n) === i), items = await textItems(cur.pdf, pages); let text = items.length ? pages.flatMap((n) => groupLines(items.filter((i) => i.page === n)).map((l) => l.str)).join('\n') : '';
  if (!text) { const w = await wordsOf([1]); if (!w) return; text = w[0].map((x) => x.text).join(' '); }
  const info = docInfo(text, getLanguage()); if (!info.names.length) { toast(t('ex.noName')); return; }
  openSheet((close) => [h('h2', null, t('ex.nameTitle')), info.kind && h('p', { class: 'note' }, icon('file'), ' ', t('ex.kind', { k: t(`ex.k.${info.kind}`) })), h('p', { class: 'muted' }, t('ex.nameLead')),
    h('div', { class: 'list' }, ...info.names.map((n) => h('button', { class: 'item', type: 'button', onclick: () => { close(); resultSheet({ bytes: cur.bytes, name: `${n}.pdf`, mime: 'application/pdf' }, { title: n }); } }, icon('save'), h('span', { class: 'grow' }, h('b', { dir: 'auto' }, n))))),
    h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close'))], { label: t('ex.nameTitle') });
}
export async function tableToCsv() {
  const pages = Array.from({ length: Math.min(cur.pdf.numPages, MAX_PAGES) }, (_, i) => i + 1); let per = await wordsOf(pages); if (!per) return;
  const tables = per.map(wordsToTable).filter(Boolean); if (!tables.length) { toast(t('ex.noTable')); return; }
  resultSheet({ bytes: new TextEncoder().encode(toCsv(tables.flatMap((tb, i) => (i ? [[''], ...tb] : tb)))), name: `${baseName(cur.name)}.csv`, mime: 'text/csv' }, { title: t('ex.tableDone', { n: tables.length }) });
}
export async function tableToXlsx() {
  const pages = Array.from({ length: Math.min(cur.pdf.numPages, MAX_PAGES) }, (_, i) => i + 1), per = await wordsOf(pages); if (!per) return;
  const sheets = per.map((w, i) => ({ name: `${t('ex.page')} ${pages[i]}`, rows: wordsToTable(w) })).filter((s) => s.rows); if (!sheets.length) { toast(t('ex.noTable')); return; }
  const { zipSync } = await loadZip(); resultSheet({ bytes: buildXlsx(zipSync, sheets), name: `${baseName(cur.name)}.xlsx`, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }, { title: t('ex.tableDone', { n: sheets.length }) });
}
