// More PDF screens: links (list / remove / turn text into a link), line numbers, a quote / invoice maker, the list of recent edits.
import { h, toast, baseName } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { cur } from '../doc.js';
import { openSheet } from './sheet.js';
import { run } from './viewer.js';
import { resultSheet } from './shareSheet.js';
import { loadPdfLib } from '../pdf/vendor.js';
import { listLinks, removeLink, addLinks, findSpots, safeUri } from '../pdf/links.js';
import { pageLines, numberPlan, drawNumbers } from '../pdf/linenum.js';
import { quoteTotals, quoteMarkdown } from '../pdf/quote.js';
import { loadEdits, clearEdits } from '../edithistory.js';
const needDoc = () => { if (cur.bytes) return false; toast(t('s.needDoc')); return true; };
export async function linksSheet() {
  if (needDoc()) return; const lib = await loadPdfLib(); let links = []; try { links = await listLinks(lib, cur.bytes); } catch { toast(t('err.convert')); return; }
  const apply = (job, name) => run(t('v.making'), async () => ({ bytes: await job(), name: `${baseName(cur.name)}-${name}.pdf`, mime: 'application/pdf' }), true);
  openSheet((close) => {
    const word = h('input', { type: 'text', id: 'lk-word', maxlength: 80, autocomplete: 'off' }), url = h('input', { type: 'text', id: 'lk-url', dir: 'ltr', maxlength: 300, placeholder: 'example.org', autocomplete: 'off' }), pg = h('input', { type: 'number', id: 'lk-page', min: 1, max: cur.pdf?.numPages || 1, dir: 'ltr', inputmode: 'numeric' });
    const make = async (toPage) => {
      const w = word.value.trim(); if (!w) { toast(t('lk.needWord')); return; } let target;
      if (toPage) { const n = Math.floor(+pg.value); if (!(n >= 1 && n <= (cur.pdf?.numPages || 1))) { toast(t('lk.badPage')); return; } target = { toPage: n }; } else { const raw = url.value.trim(), u = safeUri(/^[a-z]+:/i.test(raw) ? raw : ['https:', raw].join('//')); if (!u) { toast(t('lk.badUrl')); return; } target = { uri: u }; }
      const { textItems } = await import('../pdf/engine.js'), spots = findSpots(await textItems(cur.pdf), w); if (!spots.length) { toast(t('lk.notFound')); return; }
      close(); apply(() => addLinks(lib, cur.bytes, spots, target), 'links').catch(() => toast(t('err.convert')));
    };
    return [h('h2', null, t('lk.title')), h('p', { class: 'muted' }, links.length ? t('lk.count', { n: links.length }) : t('lk.none')),
      h('div', { class: 'list' }, ...links.slice(0, 60).map((l) => h('div', { class: 'item' }, icon('link'), h('span', { class: 'grow', dir: 'auto' }, h('b', null, t('rec.page', { n: l.page })), ' ', l.uri || t('lk.toPage', { n: l.toPage || '?' })),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'data-rm': `${l.page}-${l.index}`, onclick: () => { close(); apply(() => removeLink(lib, cur.bytes, l.page, l.index), 'nolink').catch(() => toast(t('err.convert'))); } }, t('lk.remove'))))),
      h('h3', null, t('lk.make')), h('label', { class: 'f', for: 'lk-word' }, t('lk.word'), word), h('label', { class: 'f', for: 'lk-url' }, t('lk.url'), url), h('button', { class: 'btn btn-primary', type: 'button', id: 'lk-goweb', onclick: () => make(false) }, t('lk.goWeb')),
      h('label', { class: 'f', for: 'lk-page' }, t('lk.page'), pg), h('button', { class: 'btn btn-primary', type: 'button', id: 'lk-gopage', onclick: () => make(true) }, t('lk.goPage')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close'))];
  }, { label: t('lk.title') });
}
export function lineNumbersSheet() {
  if (needDoc()) return; let every = 1, restart = true;
  openSheet((close) => [h('h2', null, t('ln.title')), h('p', { class: 'muted' }, t('ln.lead')),
    h('label', { class: 'f', for: 'ln-every' }, t('ln.every'), h('input', { type: 'number', id: 'ln-every', min: 1, max: 50, value: '1', dir: 'ltr', inputmode: 'numeric', oninput: (e) => { every = Math.max(1, Math.min(50, Math.floor(+e.target.value) || 1)); } })),
    h('label', { class: 'item', for: 'ln-restart' }, h('span', { class: 'grow' }, t('ln.restart')), h('input', { type: 'checkbox', id: 'ln-restart', checked: true, onchange: (e) => { restart = e.target.checked; } })),
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', id: 'ln-go', onclick: () => { close(); run(t('v.making'), async (p) => {
      const lib = await loadPdfLib(), { textItems } = await import('../pdf/engine.js'), n = cur.pdf.numPages, items = await textItems(cur.pdf), per = []; for (let i = 1; i <= n; i++) per.push(pageLines(items, i)); p(1, 2);
      const plan = numberPlan(per, { every, restart }); if (!plan.length) throw new Error('no-text'); return { bytes: await drawNumbers(lib, cur.bytes, plan), name: `${baseName(cur.name)}-numbered.pdf`, mime: 'application/pdf' }; }, true); } }, t('ln.go')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')))], { label: t('ln.title') });
}
export function quoteFlow() {
  const kinds = [['qt.quote', 'quote'], ['qt.invoice', 'invoice'], ['qt.receipt', 'receipt']]; let kind = 'quote'; const rows = Array.from({ length: 6 }, () => ({ desc: '', qty: 1, price: 0 }));
  openSheet((close) => {
    const f = (id, label, extra = {}) => h('label', { class: 'f', for: id }, t(label), h('input', { type: 'text', id, maxlength: 120, ...extra })), total = h('p', { class: 'muted', id: 'qt-total', role: 'status' }), vat = h('input', { type: 'number', id: 'qt-vat', min: 0, max: 100, value: '17', inputmode: 'decimal', dir: 'ltr', oninput: () => upd() });
    const upd = () => { const q = quoteTotals(rows, +vat.value); total.textContent = t('qt.sum', { v: q.total.toFixed(2) }); };
    const grid = h('div', { class: 'qt-rows' }, ...rows.map((r, i) => h('div', { class: 'qt-row' }, h('input', { type: 'text', 'aria-label': `${t('qt.item')} ${i + 1}`, id: `qt-d${i}`, maxlength: 120, oninput: (e) => { r.desc = e.target.value; upd(); } }), h('input', { type: 'number', 'aria-label': `${t('qt.qty')} ${i + 1}`, id: `qt-q${i}`, min: 0, value: '1', inputmode: 'decimal', dir: 'ltr', oninput: (e) => { r.qty = +e.target.value; upd(); } }), h('input', { type: 'number', 'aria-label': `${t('qt.price')} ${i + 1}`, id: `qt-p${i}`, min: 0, step: '0.01', inputmode: 'decimal', dir: 'ltr', oninput: (e) => { r.price = +e.target.value; upd(); } }))));
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': t('qt.kind') }, ...kinds.map(([k, v]) => { const b = h('button', { class: 'btn btn-ghost', type: 'button', id: `qt-k-${v}`, 'aria-pressed': String(v === kind), onclick: () => { kind = v; seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); } }, t(k)); return b; }));
    upd();
    return [h('h2', null, t('qt.title')), h('p', { class: 'muted' }, t('qt.lead')), seg, f('qt-no', 'qt.number'), f('qt-from', 'qt.from'), f('qt-to', 'qt.to'), f('qt-date', 'qt.date', { value: new Date().toISOString().slice(0, 10), dir: 'ltr' }), f('qt-cur', 'qt.cur', { value: '₪', maxlength: 6 }), grid, h('label', { class: 'f', for: 'qt-vat' }, t('qt.vat'), vat), total, f('qt-notes', 'qt.notes'),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', id: 'qt-go', onclick: async () => {
        const q = quoteTotals(rows, +vat.value); if (!q.lines.length) { toast(t('qt.empty')); return; } const v = (id) => document.getElementById(id).value, L = Object.fromEntries(['item', 'qty', 'price', 'total', 'sub', 'vat', 'grand', 'from', 'to', 'date'].map((k) => [k, t(`qt.${k}`)]));
        const md = quoteMarkdown({ title: t(`qt.${kind}`), number: v('qt-no'), from: v('qt-from'), to: v('qt-to'), date: v('qt-date'), cur: v('qt-cur'), vat: +vat.value, notes: v('qt-notes'), rows }, L), num = v('qt-no').replace(/[^\w-]/g, ''); close();
        try { const { parseMd } = await import('../convert/markdown.js'), { blocksToPdf } = await import('../pdf/build.js'); resultSheet({ bytes: await blocksToPdf(parseMd(md, {})), name: `${t(`qt.${kind}`).replace(/[^\w\u0590-\u05ff -]/g, '')}${num ? `-${num}` : ''}.pdf`, mime: 'application/pdf' }, { title: t('qt.ready') }); } catch (e) { toast(t('err.convert')); } } }, icon('save'), t('qt.go')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')))];
  }, { label: t('qt.title') });
  void getLanguage;
}
export function historySheet() {
  const list = loadEdits(), KN = ['text', 'image', 'date', 'signature', 'seal', 'handwriting', 'fingerprint', 'field', 'note'], name = (k) => (k.startsWith('mark-') ? t('hs.mark') : KN.includes(k) ? t(`hs.${k}`) : t('hs.other')), when = (at) => new Date(at).toLocaleString(getLanguage() === 'he' ? 'he-IL' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  openSheet((close) => [h('h2', null, t('hs.title')), h('p', { class: 'muted' }, list.length ? t('hs.lead') : t('hs.none')),
    h('div', { class: 'list' }, ...list.map((e) => h('div', { class: 'item' }, icon('fEdit'), h('span', { class: 'grow', dir: 'auto' }, h('b', null, e.name), h('br'), h('span', { class: 'muted' }, `${when(e.at)} · ${Object.entries(e.counts).map(([k, n]) => `${name(k)} ${n}`).join(', ') || t('hs.nothing')}`))))),
    h('div', { class: 'actions' }, list.length > 0 && h('button', { class: 'btn btn-ghost', type: 'button', id: 'hs-clear', onclick: () => { clearEdits(); close(); toast(t('hs.cleared')); } }, t('hs.clear')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('hs.title') });
}
