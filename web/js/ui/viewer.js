// Viewer screen: pages, zoom, page indicator, and the actions (edit, share, convert, safe copy, close). Reading only - nothing in the file is executed.
import { h, setChildren, toast, announce, fmtSize, baseName } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur, closeDoc } from '../doc.js';
import { mountPages } from './pages.js';
import { openSheet } from './sheet.js';
import { resultSheet } from './shareSheet.js';
import { pdfToImages, pdfToDocx, pdfToText, pdfToHtml, pdfToMarkdown, pdfToPptx, safeCopy } from '../convert/fromPdf.js';
import { pageSizes } from '../pdf/engine.js';
import { foldable } from './dropdown.js';
import { go } from '../router.js';
import { printSheet } from './print.js';
import { mountSidebar } from './sidebar.js';
import { scanRisks, scanRisksDeep } from '../pdf/risk.js';
import { replaceSheet, stampSheet, shrinkSheet, cropSheet, metaFlow, searchableFlow, splitSheet, imagesSheet } from './pagetools.js';
import { getNight, setNight, readJson, writeJson } from '../store.js';
import { markHits, findBar } from './hits.js';
import { readAloud } from './readaloud.js';
import { ocrFlow } from './ocr.js';
import { sealSheet } from './seal.js';
import { pagesToBlobs } from '../pdf/engine.js';
import { canSpeak } from '../speak.js';
import { anim } from './art.js';
import { recentPage } from '../recent.js';
let pageTimer = 0;
let mounted = null, side = null, reader = null, shown = 1;
export function unmountViewer() { document.querySelector('.findbar')?.remove(); mounted?.destroy(); mounted = null; side?.destroy(); side = null; reader?.destroy(); reader = null; }
export async function viewerPage(main) {
  if (!cur.pdf) { go('/'); return; }
  main.classList.add('wide'); const host = h('div', { class: 'viewer', id: 'pages', tabindex: '0', role: 'region', 'aria-label': t('v.pages') }), ind = h('span', null, ''), indWrap = h('div', { class: 'pageind', 'aria-hidden': 'true' }, ind);
  const bar = foldable(h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': t('v.tools') },
    tb('toc', t('nav.title'), () => side?.toggle(), false, 'nav'), tb('edit', t('v.edit'), () => go('/edit'), true), tb('share', t('v.share'), () => resultSheet({ bytes: cur.bytes, name: cur.name, mime: 'application/pdf' }, { title: t('v.share') })), tb('print', t('v.print'), printSheet), canSpeak() && tb('sound', t('ra.title'), () => { if (reader) { reader.destroy(); reader = null; } else reader = readAloud(document.querySelector('main'), { pdf: cur.pdf, count: cur.sizes.length, page: () => shown, goto: (n) => mounted?.scrollTo(n) }); }),
    h('span', { class: 'tb-sep' }), tb('zoomOut', t('v.zoomOut'), () => zoom(-0.25)), tb('zoomIn', t('v.zoomIn'), () => zoom(0.25)),
    h('span', { class: 'tb-sep' }), tb('convert', t('v.convert'), convertSheet), tb('more', t('v.more'), moreSheet)), [t('tb.collapse'), t('tb.expand')]);
  host.classList.toggle('night', getNight());
  if (!cur.sizes.length) cur.sizes = await pageSizes(cur.pdf);
  unmountViewer(); side = mountSidebar({ host, pdf: cur.pdf, count: cur.sizes.length, goto: (n) => mounted?.scrollTo(n), onReorder: reorderTo, onToggle: (on) => bar.querySelector('[data-role=nav]')?.setAttribute('aria-pressed', String(on)) });
  const riskBar = (risk) => { const why = [risk.js && t('risk.js'), risk.launch && t('risk.launch'), risk.embedded && t('risk.embedded')].filter(Boolean); return why.length ? h('div', { class: 'risk', role: 'status' }, icon('shield'), h('span', { class: 'grow' }, t('risk.title'), ' ', why.join(' · ')), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => run(t('v.making'), (p) => safeCopy(cur.pdf, cur.name, p), true) }, t('v.safe'))) : null; };
  const quick = riskBar(scanRisks(cur.bytes)), doc0 = cur.bytes;
  setChildren(main, h('h1', { class: 'sr-only' }, cur.name), bar, quick, side.el, indWrap);
  if (cur.sizes.length >= 300 || cur.bytes.length > 30e6) { const note = h('div', { class: 'risk', role: 'status', id: 'big-note' }, icon('info'), h('span', { class: 'grow' }, t('big.note', { n: cur.sizes.length, mb: Math.round(cur.bytes.length / 1048576) })), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => note.remove() }, t('close'))); bar.after(note); } // a big file: say once that the heavy actions take longer
  if (!quick) scanRisksDeep(doc0).then((r) => { const b = r.any && cur.bytes === doc0 && riskBar(r); if (b) bar.after(b); }).catch(() => {});
  mounted = mountPages(host, cur.pdf, cur.sizes, { onPage: (n) => { shown = n; if (cur.recentId) { clearTimeout(pageTimer); const id = cur.recentId; pageTimer = setTimeout(() => recentPage(id, n), 800); } ind.textContent = `${n} / ${cur.sizes.length}`; side?.setPage(n); } });
  { let x0 = 0, y0 = 0, t0 = 0; // a quick sideways swipe (touch, not zoomed in) goes to the next / previous page; vertical scrolling is untouched
    host.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { x0 = e.clientX; y0 = e.clientY; t0 = Date.now(); } });
    host.addEventListener('pointerup', (e) => { if (e.pointerType !== 'touch' || !t0) return; const dx = e.clientX - x0, dy = e.clientY - y0, quick = Date.now() - t0 < 600; t0 = 0; if (!quick || Math.abs(dx) < 90 || Math.abs(dy) > 40 || !mounted || mounted.zoom > 1.05) return;
      const next = (dx < 0) !== (getComputedStyle(document.documentElement).direction === 'rtl'); mounted.scrollTo(Math.max(1, Math.min(cur.sizes.length, shown + (next ? 1 : -1)))); }); }
  ind.textContent = `1 / ${cur.sizes.length}`; if (cur.find) { markHits(mounted, cur.pdf, cur.sizes, cur.find); const fb = findBar(mounted, cur.find, () => { cur.find = null; document.querySelectorAll('.hit').forEach((x) => x.remove()); }); if (fb) document.getElementById('app')?.append(fb); } if (cur.jump) { const n = cur.jump; cur.jump = 0; setTimeout(() => mounted?.scrollTo(n), 120); } announce(t('v.opened', { name: cur.name, n: cur.sizes.length }));
  function zoom(d) { const z = mounted.setZoom(mounted.zoom + d); toast(`${Math.round(z * 100)}%`); }
  function moreSheet() {
    const s0 = openSheet((close) => [h('h2', null, t('v.more')),
      h('dl', { class: 'kv' }, h('dt', null, t('v.file')), h('dd', null, cur.name), h('dt', null, t('v.size')), h('dd', null, fmtSize(cur.bytes.length)), h('dt', null, t('v.pages')), h('dd', null, String(cur.sizes.length))),
      h('input', { type: 'search', class: 'mf', id: 'more-filter', 'aria-label': t('g.filter'), placeholder: t('g.filter'), oninput: (e) => { const q = e.target.value.trim().toLowerCase(); e.target.parentElement.querySelectorAll('.mgrp').forEach((g) => { let any = false; g.querySelectorAll('.item').forEach((it) => { const m = !q || it.textContent.toLowerCase().includes(q); it.hidden = !m; any = any || m; }); g.hidden = !any; }); } }),
      h('section', { class: 'mgrp only-narrow' }, h('h3', { class: 'mh' }, t('g.quick')), h('div', { class: 'list' },
        canSpeak() && row('sound', t('ra.title'), '', () => { close(); if (reader) { reader.destroy(); reader = null; } else reader = readAloud(document.querySelector('main'), { pdf: cur.pdf, count: cur.sizes.length, page: () => shown, goto: (n) => mounted?.scrollTo(n) }); }),
        row('zoomIn', t('v.zoomIn'), '', () => { close(); zoom(0.25); }), row('zoomOut', t('v.zoomOut'), '', () => { close(); zoom(-0.25); }))),
      h('section', { class: 'mgrp', id: 'more-recent', hidden: true }, h('h3', { class: 'mh' }, t('g.recent')), h('div', { class: 'list' })),
      h('section', { class: 'mgrp' }, h('h3', { class: 'mh' }, t('g.read')), h('div', { class: 'list' },
        row('moon', t('v.night'), t('v.nightHint'), () => { setNight(!getNight()); host.classList.toggle('night', getNight()); close(); toast(t(getNight() ? 'v.nightOn' : 'v.nightOff')); }),
        row('fView', t('rm.title'), t('rm.row'), async () => { close(); (await import('./readmode.js')).readingMode(shown); }),
        row('sparkle', t('sm.title'), t('sm.row'), async () => { close(); (await import('./smart.js')).summarySheet(); }),
        row('fEdit', t('v.pageToWriter'), t('v.pageToWriterHint'), async () => { close(); const { pageText } = await import('../pdf/engine.js'), tx = (await pageText(cur.pdf, shown).catch(() => '')).trim(); if (!tx) { toast(t('ocr.none')); return; } const { setDraft, getDraft } = await import('./compose.js'), d = getDraft(); setDraft({ name: d.name || baseName(cur.name), text: d.text ? `${d.text}\n\n${tx}` : tx, images: d.images }); go('/write'); toast(t('v.pageToWriterDone', { n: shown })); }),
        row('wand', t('hl.title'), t('hl.hint'), async () => { close(); (await import('./highlights.js')).highlightsSheet(); }),
        row('file', t('ex.nameTitle'), t('ex.nameHint'), async () => { close(); (await import('./extract.js')).suggestName(); }),
        row('convert', t('ex.xlsxTitle'), t('ex.xlsxHint'), async () => { close(); (await import('./extract.js')).tableToXlsx(); }),
        row('convert', t('ex.tableTitle'), t('ex.tableHint'), async () => { close(); (await import('./extract.js')).tableToCsv(); }),
        row('text', t('ocr.title'), t('ocr.hint'), () => { close(); ocrFlow(cur.name, async () => (await pagesToBlobs(cur.pdf, { width: 1800, only: Array.from({ length: Math.min(cur.sizes.length, 30) }, (_, k) => k + 1) })).map((x) => x.blob)); }))),
      h('section', { class: 'mgrp' }, h('h3', { class: 'mh' }, t('g.pages')), h('div', { class: 'list' },
        row('copy', t('v.crop'), t('v.cropHint'), () => { close(); cropSheet(); }),
        row('copy', t('o.title'), t('o.hint'), () => { close(); go('/organize'); }),
        row('pages', t('sp.title'), t('sp.hint'), () => { close(); splitSheet(); }),
        row('image', t('im.title'), t('im.hint'), () => { close(); imagesSheet(); }),
        row('plus', t('ip.title'), t('ip.hint'), async () => { close(); (await import('./insertpages.js')).insertPagesFlow(); }),
        row('eraser', t('cl.title'), t('cl.hint'), async () => { close(); (await import('./goals.js')).cleanSheet(); }),
        row('toc', t('bm.heading'), t('bm.row'), async () => { close(); (await import('./bookmarks.js')).bookmarksSheet(shown); }))),
      h('section', { class: 'mgrp' }, h('h3', { class: 'mh' }, t('g.edit')), h('div', { class: 'list' },
        row('image', t('co.title'), t('co.row'), async () => { close(); (await import('./coloring.js')).coloringFlow('file'); }),
        row('fEdit', t('fr.title'), t('fr.hint2'), () => { close(); replaceSheet(); }),
        row('stamp', t('st.title'), t('st.hint'), () => { close(); stampSheet(); }),
        row('fEdit', t('e.origText'), t('e.origHint'), () => { close(); cur.origEdit = true; go('/edit'); }),
        row('sparkle', t('v.polish'), t('v.polishHint'), async () => { close(); const { polishOpen } = await import('./scan.js'); await polishOpen(cur.pdf); go('/scan'); }),
        row('search', t('v.searchable'), t('v.searchableHint'), () => { close(); searchableFlow(); }),
        row('swap', t('or.title'), t('or.row'), async () => { close(); (await import('./smart.js')).orientFlow(); }))),
      h('section', { class: 'mgrp' }, h('h3', { class: 'mh' }, t('g.safe')), h('div', { class: 'list' },
        row('fSafe', t('v.safe'), t('v.safeHint'), async () => { close(); await run(t('v.making'), (p) => safeCopy(cur.pdf, cur.name, p), true); }),
        row('lock', t('v.meta'), t('v.metaHint'), () => { close(); metaFlow(); }),
        row('shield', t('sv.title'), t('sv.row'), async () => { close(); (await import('./smart.js')).sensitiveFlow(); }),
        row('lock', t('seal.title'), t('seal.hint'), () => { close(); sealSheet(); }),
        cur.locked && row('lock', t('up.title'), t('up.hint'), async () => { close(); (await import('./goals.js')).unprotectedCopy(); }),
        row('info', t('di.heading'), t('di.row'), async () => { close(); (await import('./filedata.js')).infoSheet(); }),
        row('lock', t('fl.title'), t('fl.row'), async () => { close(); (await import('./filedata.js')).flattenFlow(); }))),
      h('section', { class: 'mgrp' }, h('h3', { class: 'mh' }, t('g.file')), h('div', { class: 'list' },
        row('convert', t('cmp.title'), t('cmp.hint'), () => { close(); go('/compare'); }),
        row('download', t('cp.title'), t('cp.hint'), () => { close(); shrinkSheet(); }),
        row('x', t('v.close'), t('v.closeHint'), () => { close(); closeDoc(); go('/'); }))),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close'))], { label: t('v.more') }); recentRows(s0);
  }
  function convertSheet() {
    openSheet((close) => [h('h2', null, t('v.convert')), h('p', { class: 'muted' }, t('v.convertHint')),
      h('div', { class: 'list' },
        row('image', t('v.toPng'), t('v.toPngHint'), () => { close(); run(t('v.making'), (p) => pdfToImages(cur.pdf, cur.name, 'image/png', p)); }),
        row('image', t('v.toJpg'), t('v.toJpgHint'), () => { close(); run(t('v.making'), (p) => pdfToImages(cur.pdf, cur.name, 'image/jpeg', p)); }),
        row('file', t('v.toDocx'), t('v.toDocxHint'), () => { close(); run(t('v.making'), () => pdfToDocx(cur.pdf, cur.name)); }),
        row('text', t('v.toTxt'), t('v.toTxtHint'), () => { close(); run(t('v.making'), () => pdfToText(cur.pdf, cur.name)); }),
        row('convert', t('v.toPptx'), t('v.toPptxHint'), () => { close(); run(t('v.making'), (p) => pdfToPptx(cur.pdf, cur.name, p)); }),
        row('fEdit', t('v.toWriter'), t('v.toWriterHint'), async () => { close(); try { const r = await pdfToMarkdown(cur.pdf, cur.name), { setDraft } = await import('./compose.js'); setDraft({ name: baseName(cur.name), text: new TextDecoder().decode(r.bytes), images: {} }); go('/write'); toast(t('v.toWriterDone')); } catch (e) { toast(t(e.message === 'no-text' ? 'ocr.none' : 'err.broken')); } }),
        row('edit', t('v.toMd'), t('v.toMdHint'), () => { close(); run(t('v.making'), () => pdfToMarkdown(cur.pdf, cur.name)); }),
        row('globe', t('v.toHtml'), t('v.toHtmlHint'), () => { close(); run(t('v.making'), () => pdfToHtml(cur.pdf, cur.name)); })),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close'))], { label: t('v.convert') });
  }
}
const tb = (ic, label, fn, on = false, role = null) => h('button', { class: `tb${on ? ' on' : ''}`, type: 'button', onclick: fn, 'aria-label': label, 'data-role': role, 'data-act': ic, 'aria-pressed': role ? 'true' : null }, icon(ic), h('span', null, label));
/** "Used lately": the last three actions chosen in the More list move to the top of it (the rows themselves are moved, so they keep working). */
function recentRows(sheet) {
  const box = sheet.box, key = 'moreRecent', get = () => { const a = readJson(key, []); return (Array.isArray(a) ? a : []).filter((x) => typeof x === 'string').slice(0, 3); };
  const sec = box.querySelector('#more-recent'); if (!sec) return; const list = sec.querySelector('.list');
  for (const k of get()) { const it = [...box.querySelectorAll('.mgrp:not(#more-recent) .item')].find((x) => x.dataset.k === k); if (it) { list.append(it); sec.hidden = false; } }
  box.addEventListener('click', (e) => { const it = e.target.closest?.('.item[data-k]'); if (!it || it.dataset.k === t('v.close')) return; writeJson(key, [it.dataset.k, ...get().filter((x) => x !== it.dataset.k)].slice(0, 3)); }, true);
}
export const row = (ic, title, hint, fn) => h('button', { class: 'item', type: 'button', 'data-k': title, onclick: fn }, icon(ic), h('span', { class: 'grow' }, h('b', null, title), h('br'), h('span', { class: 'muted' }, hint)));
/** Runs a conversion with a busy sheet; shows the result sheet (or a friendly error). */
/** Makes a new file with the pages in the order the person dragged them into (the original file stays as it is). */
function reorderTo(order) {
  run(t('ro.making'), async () => { const { buildFrom } = await import('../pdf/organize.js'), { loadPdfLib } = await import('../pdf/vendor.js'); return { bytes: await buildFrom(await loadPdfLib(), [cur.bytes], order.map((n) => ({ src: 0, n, rot: 0 }))), name: `${baseName(cur.name).replace(/-reordered$/, '')}-reordered.pdf`, mime: 'application/pdf' }; }, true);
}
/** A message with an "Undo" button that stays for 8 seconds (a normal toast has no button). */
export function undoToast(msg, fn) {
  const box = document.getElementById('toasts'); if (!box) return; const n = h('div', { class: 'toast', role: 'status' }, msg, ' ', h('button', { class: 'toast-btn', type: 'button', onclick: () => { n.remove(); fn(); } }, t('undo.btn'))); box.append(n); setTimeout(() => n.remove(), 8000);
}
export async function run(label, job, openable = false) {
  const bar = h('i'), s = openSheet(() => [anim('working'), h('h2', null, label), h('div', { class: 'progress', role: 'progressbar', 'aria-label': label }, bar)], { label });
  try {
    const name0 = cur.name, before = cur.pdf && openable ? cur.bytes : null, r = await job((i, n) => { bar.style.inlineSize = `${Math.round((i / n) * 100)}%`; }); s.close(); if (before && r.mime === 'application/pdf' && r.bytes !== before && r.name.startsWith(baseName(name0))) r.before = before; // only for results made from this very file
    const open = async () => { const { openDoc } = await import('../doc.js'), prev = cur.pdf ? { name: cur.name, bytes: cur.bytes } : null; await openDoc(r.name, r.bytes); go('/view'); if (prev) undoToast(t('undo.opened'), async () => { await openDoc(prev.name, prev.bytes); go('/view'); }); }; resultSheet(r, { onOpen: openable ? open : null, onPrint: openable ? async () => { await open(); printSheet(); } : null });
  } catch (e) { s.close(); toast(t(e.message === 'already-small' ? 'cp.already' : e.message === 'no-fields' ? 'fl.none' : e.message === 'no-text' ? 'err.noText' : e.message === 'bad-crop' ? 'crop.bad' : e.message === 'too-big' ? 'err.tooBig' : 'err.convert')); }
}
