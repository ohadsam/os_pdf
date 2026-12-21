// Global search screen: app features, saved templates, guide steps and the text of the open PDF - in one box. Typing searches; tapping a result goes there.
import { h, setChildren, toast } from '../util.js';
import { art } from './art.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur } from '../doc.js';
import { go } from '../router.js';
import { getTemplates } from '../templates.js';
import { searchList, searchTemplates, searchText } from '../search.js';
import { FEATURES } from '../searchIndex.js';
import { GUIDE } from './guide.js';
import { textItems } from '../pdf/engine.js';
const cache = new WeakMap(); // open document -> its text items (read once)
const features = () => FEATURES.map((f) => ({ ...f, title: t(`s.${f.id}`), hint: t(`s.${f.id}.h`) }));
const guideSteps = () => GUIDE.map(([id, to]) => ({ id: `g-${id}`, ic: 'book', to, title: t(`g.${id}.t`), hint: t(`g.${id}.x`), kw: 'guide מדריך', guide: true }));
async function fileText() { if (!cur.pdf) return []; if (!cache.has(cur.pdf)) cache.set(cur.pdf, textItems(cur.pdf, [...Array(Math.min(cur.pdf.numPages, 400)).keys()].map((i) => i + 1))); return cache.get(cur.pdf); }
export async function runFeature(f) {
  if (f.doc && !cur.pdf) { toast(t('s.needDoc')); go('/'); return; }
  go(f.to);
  if (f.act === 'print') { const { printSheet } = await import('./print.js'); setTimeout(printSheet, 350); }
  if (f.act === 'replace') { const { replaceSheet } = await import('./pagetools.js'); setTimeout(replaceSheet, 350); }
  if (f.act === 'goals') { const { goalsSheet } = await import('./goals.js'); setTimeout(goalsSheet, 350); }
  if (f.act === 'clean') { const { cleanSheet } = await import('./goals.js'); setTimeout(cleanSheet, 350); }
  if (f.act === 'repair') { const { repairPick } = await import('./goals.js'); setTimeout(repairPick, 350); }
  if (f.act === 'batch') { const { batchSheet } = await import('./goals.js'); setTimeout(batchSheet, 350); }
  if (f.act === 'inside') setTimeout(() => [...document.querySelectorAll('.btn')].find((b) => b.textContent.includes(t('rt.inside')))?.click(), 500);
  if (f.act === 'slideshow') { const { slideshowFlow } = await import('./slideshow.js'); setTimeout(slideshowFlow, 350); }
  if (f.act === 'allhl') { const { highlightsSheet } = await import('./highlights.js'); setTimeout(highlightsSheet, 350); }
  if (f.act === 'addpages') { const { insertPagesFlow } = await import('./insertpages.js'); setTimeout(insertPagesFlow, 350); }
  if (f.act === 'bookmarks') { const { bookmarksSheet } = await import('./bookmarks.js'); setTimeout(() => bookmarksSheet(1), 350); }
  if (f.act === 'docinfo') { const { infoSheet } = await import('./filedata.js'); setTimeout(infoSheet, 350); }
  if (f.act === 'flatform') { const { flattenFlow } = await import('./filedata.js'); setTimeout(flattenFlow, 350); }
  if (f.act === 'imgredact') { const { imageRedactFlow } = await import('./imgredact.js'); setTimeout(imageRedactFlow, 350); }
  if (f.act === 'imgmark') { const { imageRedactFlow } = await import('./imgredact.js'); setTimeout(() => imageRedactFlow(true), 350); }
  if (f.act === 'pdfimages') { const m = await import('./pdfextra.js'); setTimeout(m.imagesSheet, 350); }
  if (f.act === 'autocrop') { const m = await import('./pdfextra.js'); setTimeout(m.autoCropSheet, 350); }
  if (f.act === 'links') { const m = await import('./pdfextra2.js'); setTimeout(m.linksSheet, 350); }
  if (f.act === 'linenum') { const m = await import('./pdfextra2.js'); setTimeout(m.lineNumbersSheet, 350); }
  if (f.act === 'quote') { const m = await import('./pdfextra2.js'); setTimeout(m.quoteFlow, 350); }
  if (f.act === 'edithistory') { const m = await import('./pdfextra2.js'); setTimeout(m.historySheet, 350); }
  if (f.act === 'studio') { const m = await import('./studio.js'); setTimeout(m.studioFlow, 350); }
  if (f.act === 'origtext') { const { cur } = await import('../doc.js'), { go } = await import('../router.js'); cur.origEdit = true; go('/edit'); }
  if (f.act === 'imgheal') { const m = await import('./imgedit.js'); setTimeout(() => m.pictureEditFlow(null, { tab: 'fix' }), 350); }
  if (f.act === 'imglevels') { const m = await import('./imgedit.js'); setTimeout(() => m.pictureEditFlow(null, { tab: 'adjust' }), 350); }
  if (f.act === 'mosaic') { const m = await import('./mosaic.js'); setTimeout(m.mosaicFlow, 350); }
  if (f.act === 'deskew') { const m = await import('./pdfextra.js'); setTimeout(m.deskewFlow, 350); }
  if (f.act === 'interleave') { const m = await import('./pdfextra.js'); setTimeout(m.interleaveFlow, 350); }
  if (f.act === 'coloring') { const { coloringFlow } = await import('./coloring.js'); setTimeout(() => coloringFlow('picture'), 350); }
  const MK = { mkbook: 'bookFlow', mkcollage: 'collageFlow', mkpractice: 'practiceFlow', mkws: 'wordSearchFlow', mklabels: 'labelsFlow' };
  if (MK[f.act]) { const m = await import('./make.js'); setTimeout(m[MK[f.act]], 350); }
  if (f.act === 'receipts') { const m = await import('./receipts.js'); setTimeout(m.receiptsSheet, 350); }
  if (f.act === 'qrpage') { const m = await import('./qrpage.js'); setTimeout(m.qrOnPageFlow, 350); }
  if (f.act === 'readmode') { const m = await import('./readmode.js'); setTimeout(() => m.readingMode(1), 350); }
  if (f.act === 'imgedit') { const m = await import('./imgedit.js'); setTimeout(() => m.pictureEditFlow(), 350); }
  if (f.act === 'imgdraw') { const m = await import('./imgedit.js'); setTimeout(() => m.pictureEditFlow(null, { tab: 'draw' }), 350); }
  if (f.act === 'summary') { const { summarySheet } = await import('./smart.js'); setTimeout(summarySheet, 350); }
  if (f.act === 'sensitive') { const { sensitiveFlow } = await import('./smart.js'); setTimeout(sensitiveFlow, 350); }
  if (f.act === 'orient') { const { orientFlow } = await import('./smart.js'); setTimeout(orientFlow, 350); }
  if (f.act === 'pagetext') { setTimeout(() => [...document.querySelectorAll('.tb')].find((b) => b.getAttribute('aria-label') === t('v.more'))?.click(), 350); }
  if (f.act === 'sugname') { const { suggestName } = await import('./extract.js'); setTimeout(suggestName, 350); }
  if (f.act === 'tablexlsx') { const { tableToXlsx } = await import('./extract.js'); setTimeout(tableToXlsx, 350); }
  if (f.act === 'batch') { const m = await import('./convert.js'); setTimeout(m.batchConvert, 350); }
  if (f.act === 'table') { const { tableToCsv } = await import('./extract.js'); setTimeout(tableToCsv, 350); }
  if (f.act === 'whatsnew') { const { whatsNewSheet } = await import('./whatsnew.js'); setTimeout(() => whatsNewSheet(), 350); }
}
export function searchPage(main) {
  const input = h('input', { type: 'search', id: 'q', autofocus: true, autocomplete: 'off', enterkeyhint: 'search', maxlength: 80, placeholder: t('s.placeholder'), 'aria-label': t('s.placeholder') }), out = h('div', { 'aria-live': 'polite' });
  let seq = 0;
  const group = (title, rows) => rows.length ? h('section', { class: 'card' }, h('h2', null, title), h('ul', { class: 'list' }, ...rows)) : null;
  const row = (ic, title, sub, fn) => h('li', null, h('button', { class: 'item', type: 'button', onclick: fn }, icon(ic), h('span', { class: 'grow' }, h('b', null, title), sub && h('div', { class: 'muted' }, sub))));
  async function search() {
    const q = input.value.trim(), my = ++seq; if (!q) { setChildren(out, h('p', { class: 'muted' }, t('s.tip'))); return; }
    const feats = searchList(q, features()), steps = searchList(q, guideSteps(), 4), tpls = searchTemplates(q, getTemplates(), (k) => t(`f.${k}`) === `f.${k}` ? k : t(`f.${k}`));
    const draw = (hits, searching) => setChildren(out,
      group(t('s.features'), feats.map((f) => row(f.ic, f.title, f.hint, () => runFeature(f)))), group(t('s.templates'), tpls.map((x) => row(x.data ? 'image' : 'stamp', x.name, x.value?.slice(0, 60), () => go('/templates')))),
      group(t('s.guide'), steps.map((f) => row('book', f.title, null, () => go('/guide')))),
      cur.pdf && group(t('s.inFile', { name: cur.name }), hits.map((r) => row('file', t('s.page', { n: r.page }), r.snippet, () => { cur.jump = r.page; cur.find = { q, pages: hits.map((x) => x.page) }; go('/view'); }))),
      searching && h('p', { class: 'muted' }, t('s.searching')), !searching && !feats.length && !tpls.length && !steps.length && !hits.length && h('div', null, art('error', 'art-sm'), h('p', { class: 'note' }, t('s.none', { q }))));
    draw([], !!cur.pdf);
    if (cur.pdf) { try { const hits = searchText(q, await fileText()); if (my === seq) draw(hits, false); } catch { if (my === seq) draw([], false); } }
  }
  let timer = 0; input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 180); });
  setChildren(main, h('section', { class: 'page' }, h('h1', { class: 'sr-only' }, t('s.title')), h('label', { class: 'f', for: 'q' }, t('s.title'), input), out)); search();
}
