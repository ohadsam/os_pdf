// Convert screen: any supported file -> PDF (several pictures merge into one), and the current PDF -> pictures / Word / text.
import { h, setChildren, toast } from '../util.js';
import { art } from './art.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { pickFiles, readFile, cur } from '../doc.js';
import { convertToPdf, ACCEPT } from '../convert/toPdf.js';
import { pdfToImages, pdfToDocx, pdfToText, pdfToHtml, pdfToMarkdown, pdfToPptx } from '../convert/fromPdf.js';
import { run, row } from './viewer.js';
import { go } from '../router.js';
import { openAny } from './home.js';
const E = { unsupported: 'err.unsupported', 'too-big': 'err.tooBig', encrypted: 'err.encrypted', broken: 'err.broken' };
export function convertPage(main) {
  const toPdf = async () => {
    const files = await pickFiles({ accept: ACCEPT, multiple: true }); if (!files.length) return;
    try { const read = await Promise.all(files.map(readFile)); await run(t('c.converting'), async () => ({ ...(await convertToPdf(read, { totals: !!document.getElementById('c-totals')?.checked, label: t('c.totalWord') })), mime: 'application/pdf' }), true); } catch (e) { toast(t(E[e.message] || 'err.convert')); }
  };
  const fromPdf = async (fn) => { if (!cur.pdf) { const [f] = await pickFiles({ accept: '.pdf,application/pdf' }); if (!f) return; await openAny(f); if (!cur.pdf) return; } await run(t('v.making'), fn); };
  setChildren(main, h('section', { class: 'page' }, h('h1', null, t('c.title')), art('converting', 'art-sm'), h('p', { class: 'lead' }, t('c.lead')),
    h('div', { class: 'card' }, h('h2', null, t('c.toPdf')), h('p', { class: 'muted' }, t('c.toPdfHint')), h('div', { class: 'seg', 'aria-label': t('c.types') }, ...['Word', 'PNG / JPG', 'Excel', 'CSV', 'TXT'].map((x) => h('span', { class: 'chip' }, x))),
      h('label', { class: 'row', for: 'c-totals' }, h('input', { type: 'checkbox', id: 'c-totals' }), t('c.totals')), h('p', { class: 'muted' }, t('c.totalsHint')),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: toPdf }, icon('open'), t('c.choose'))),
    h('div', { class: 'card' }, h('h2', null, t('c.pictures')), h('p', { class: 'muted' }, t('c.picturesHint')), h('div', { class: 'cgrid' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => (await import('./slideshow.js')).slideshowFlow() }, icon('image'), t('ss.title')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'c-imgred', onclick: async () => (await import('./imgredact.js')).imageRedactFlow() }, icon('shield'), t('ir.title')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'c-imgmark', onclick: async () => (await import('./imgredact.js')).imageRedactFlow(true) }, icon('edit'), t('ir.byHand')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'c-coloring', onclick: async () => (await import('./coloring.js')).coloringFlow('picture') }, icon('image'), t('co.title')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'c-imgedit', onclick: async () => (await import('./imgedit.js')).pictureEditFlow() }, icon('image'), t('ie.title')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'c-make', onclick: async () => (await import('./make.js')).makeHub() }, icon('sparkle'), t('mk.title'))
      , h('button', { class: 'btn btn-ghost', type: 'button', id: 'c-imgdraw', onclick: async () => (await import('./imgedit.js')).pictureEditFlow(null, { tab: 'draw' }) }, icon('edit'), t('s.imgdraw')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'c-studio', onclick: async () => (await import('./studio.js')).studioFlow() }, icon('image'), t('s.studio')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'c-mosaic', onclick: async () => (await import('./mosaic.js')).mosaicFlow() }, icon('image'), t('mo.title')))),
    h('div', { class: 'card' }, h('h2', null, t('c.fromPdf')), h('p', { class: 'muted' }, cur.pdf ? t('c.fromCurrent', { name: cur.name }) : t('c.fromPick')),
      h('div', { class: 'list' },
        row('image', t('v.toPng'), t('v.toPngHint'), () => fromPdf((p) => pdfToImages(cur.pdf, cur.name, 'image/png', p))), row('image', t('v.toJpg'), t('v.toJpgHint'), () => fromPdf((p) => pdfToImages(cur.pdf, cur.name, 'image/jpeg', p))),
        row('file', t('v.toDocx'), t('v.toDocxHint'), () => fromPdf(() => pdfToDocx(cur.pdf, cur.name))), row('text', t('v.toTxt'), t('v.toTxtHint'), () => fromPdf(() => pdfToText(cur.pdf, cur.name))), row('convert', t('v.toPptx'), t('v.toPptxHint'), () => fromPdf((p) => pdfToPptx(cur.pdf, cur.name, p))), row('edit', t('v.toMd'), t('v.toMdHint'), () => fromPdf(() => pdfToMarkdown(cur.pdf, cur.name))), row('globe', t('v.toHtml'), t('v.toHtmlHint'), () => fromPdf(() => pdfToHtml(cur.pdf, cur.name))))),
    h('p', { class: 'note' }, t('c.limits')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => go('/') }, t('back'))));
}
