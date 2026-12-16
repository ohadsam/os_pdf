// "Pictures to a slideshow": pick pictures, type an optional caption under each, get a PDF with one picture per slide.
import { h, toast, setChildren } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { pickFiles, readFile } from '../doc.js';
import { openSheet } from './sheet.js';
import { run } from './viewer.js';
import { slideshowPres, MAX_SLIDES } from '../convert/slideshow.js';
import { checkImage } from '../convert/scan.js';
export async function slideshowFlow() {
  const files = await pickFiles({ accept: 'image/png,image/jpeg', multiple: true }); if (!files.length) return;
  const items = []; for (const f of files.slice(0, MAX_SLIDES)) {
    try { const r = await readFile(f); checkImage(r.bytes.subarray(0, 4194304)); const mime = r.bytes[0] === 0x89 ? 'image/png' : 'image/jpeg', url = URL.createObjectURL(new Blob([r.bytes], { type: mime })), bmp = await createImageBitmap(new Blob([r.bytes], { type: mime })); items.push({ data: r.bytes, mime, w: bmp.width, h: bmp.height, caption: '', url, name: r.name }); bmp.close?.(); } catch { /* not a usable picture */ }
  }
  if (!items.length) { toast(t('err.image')); return; }
  const free = () => items.forEach((x) => URL.revokeObjectURL(x.url));
  const s = openSheet((close) => [h('h2', null, t('ss.title')), h('p', { class: 'muted' }, t('ss.hint', { n: items.length })),
    h('div', { class: 'list ss-list' }, ...items.map((x, i) => h('label', { class: 'item ss-row', for: `ss-${i}` }, h('img', { class: 'thumb', src: x.url, alt: '' }), h('input', { type: 'text', id: `ss-${i}`, maxlength: 140, placeholder: t('ss.caption', { n: i + 1 }), 'aria-label': t('ss.caption', { n: i + 1 }), autocomplete: 'off', oninput: (e) => { x.caption = e.target.value; } })))),
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { close(); run(t('ss.making'), async () => { const { slidesToPdf } = await import('../pdf/build.js'); return { bytes: await slidesToPdf(slideshowPres(items)), name: 'slideshow.pdf', mime: 'application/pdf' }; }, true).finally(free); } }, icon('save'), t('ss.make')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { free(); close(); } }, t('cancel')))], { label: t('ss.title') });
  return s;
}
