// Receipts: photograph a receipt, the text is read on the device, the total / date / shop are filled in for you to correct, and a list with a sum can be saved as a spreadsheet (CSV). Stored only on this device.
import { h, toast, setChildren } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { pickFiles, readFile } from '../doc.js';
import { readJson, writeJson } from '../store.js';
import { openSheet, confirmSheet } from './sheet.js';
import { resultSheet } from './shareSheet.js';
import { checkImage } from '../convert/scan.js';
import { parseReceipt, receiptsCsv, MAX_RECEIPTS } from '../pdf/receipt.js';
const KEY = 'receipts', rid = () => Math.random().toString(36).slice(2, 10);
export const loadReceipts = () => { const a = readJson(KEY, []); return (Array.isArray(a) ? a : []).filter((r) => r && typeof r.id === 'string').map((r) => ({ id: r.id.slice(0, 12), date: /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : '', vendor: String(r.vendor || '').slice(0, 60), total: Number.isFinite(+r.total) && r.total !== null ? +r.total : null, note: String(r.note || '').slice(0, 80) })).slice(0, MAX_RECEIPTS); };
const save = (l) => writeJson(KEY, l.slice(0, MAX_RECEIPTS));
export const sumOf = (l) => Math.round(l.reduce((s, r) => s + (r.total || 0), 0) * 100) / 100;
function editSheet(r, done) {
  const date = h('input', { type: 'date', id: 'rc-date', value: r.date, 'aria-label': t('rc.date') }), shop = h('input', { type: 'text', id: 'rc-shop', maxlength: 60, dir: 'auto', value: r.vendor, 'aria-label': t('rc.shop') }), total = h('input', { type: 'number', id: 'rc-total', step: '0.01', min: 0, value: r.total ?? '', 'aria-label': t('rc.total') }), note = h('input', { type: 'text', id: 'rc-note', maxlength: 80, dir: 'auto', value: r.note, 'aria-label': t('rc.note') });
  openSheet((close) => [h('h2', null, t('rc.edit')), r.guess && h('p', { class: 'note' }, t('rc.guess')), h('label', { class: 'f', for: 'rc-date' }, t('rc.date'), date), h('label', { class: 'f', for: 'rc-shop' }, t('rc.shop'), shop), h('label', { class: 'f', for: 'rc-total' }, t('rc.total'), total), h('label', { class: 'f', for: 'rc-note' }, t('rc.note'), note),
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', id: 'rc-save', onclick: () => { const l = loadReceipts().filter((x) => x.id !== r.id); l.unshift({ id: r.id, date: date.value, vendor: shop.value.trim(), total: total.value === '' ? null : +total.value, note: note.value.trim() }); save(l); close(); done(); } }, icon('save'), t('save')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')))], { label: t('rc.edit') });
}
async function addByPhoto(done) {
  const [f] = await pickFiles({ accept: 'image/png,image/jpeg', capture: 'environment' }); if (!f) return;
  let blob; try { const r = await readFile(f); checkImage(r.bytes.subarray(0, 4194304)); blob = new Blob([r.bytes]); } catch { toast(t('err.image')); return; }
  const bar = h('i'), wait = openSheet(() => [h('h2', null, t('rc.reading')), h('div', { class: 'progress', role: 'progressbar', 'aria-label': t('rc.reading') }, bar)], { label: t('rc.reading') }); let text = '';
  try { const { recognize } = await import('../convert/ocr.js'); text = (await recognize([blob], { langs: getLanguage() === 'he' ? 'heb+eng' : 'eng+heb', onProgress: (i, n) => { bar.style.inlineSize = `${Math.round((i / n) * 100)}%`; } }))[0] || ''; } catch { /* the person can type it */ }
  wait.close(); const g = parseReceipt(text); editSheet({ id: rid(), date: g.date || new Date().toISOString().slice(0, 10), vendor: g.vendor, total: g.total, note: '', guess: true }, done);
}
export function receiptsSheet() {
  const list = h('div', { class: 'list' }), sum = h('p', { class: 'note good', role: 'status' });
  const paint = () => { const l = loadReceipts(); setChildren(sum, t('rc.sum', { n: l.length, s: sumOf(l).toFixed(2) })); setChildren(list, ...l.map((r) => h('div', { class: 'rec-row' }, h('button', { class: 'item', type: 'button', onclick: () => editSheet(r, paint) }, icon('note'), h('span', { class: 'grow' }, h('b', { dir: 'auto' }, r.vendor || t('rc.noShop')), h('br'), h('span', { class: 'muted' }, `${r.date || '-'} · ${r.total === null ? '-' : r.total.toFixed(2)}${r.note ? ` · ${r.note}` : ''}`))),
    h('button', { class: 'iconbtn', type: 'button', 'aria-label': `${t('delete')} ${r.vendor}`, onclick: async () => { if (await confirmSheet({ title: t('rc.deleteQ'), ok: t('delete'), cancel: t('cancel'), danger: true })) { save(loadReceipts().filter((x) => x.id !== r.id)); paint(); } } }, icon('trash'))))); };
  paint();
  openSheet((close) => [h('h2', null, t('rc.title')), h('p', { class: 'muted' }, t('rc.hint')), sum, list, h('div', { class: 'actions' },
    h('button', { class: 'btn btn-primary', type: 'button', id: 'rc-add', onclick: () => addByPhoto(paint) }, icon('scan'), t('rc.add')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'rc-manual', onclick: () => editSheet({ id: rid(), date: new Date().toISOString().slice(0, 10), vendor: '', total: null, note: '' }, paint) }, icon('plus'), t('rc.manual')),
    h('button', { class: 'btn btn-ghost', type: 'button', id: 'rc-csv', onclick: () => { const l = loadReceipts(); if (!l.length) { toast(t('rc.none')); return; } close(); resultSheet({ bytes: new TextEncoder().encode(receiptsCsv(l)), name: `${t('rc.fileName')}.csv`, mime: 'text/csv' }, { title: t('rc.ready') }); } }, icon('download'), t('rc.csv')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('rc.title') });
}
