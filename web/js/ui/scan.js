// Scan to PDF sheet: take photos with the camera (or pick pictures), choose how clean they should look, and save one PDF. Pictures never leave the device.
import { h, setChildren, toast } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { pickFiles, readFile } from '../doc.js';
import { openSheet } from './sheet.js';
import { run } from './viewer.js';
import { MODES, enhanceImage } from '../convert/scan.js';
import { convertToPdf } from '../convert/toPdf.js';
const MAX_PAGES = 40, MAX_TOTAL = 150e6;
export function scanSheet() {
  const pages = []; let mode = 'document';
  openSheet((close) => {
    const list = h('p', { class: 'muted', role: 'status' }), modes = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': t('sc.mode') }), go = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { close(); make(); } }, t('sc.make'));
    const paint = () => { list.textContent = pages.length ? t('sc.count', { n: pages.length }) : t('sc.none'); go.disabled = !pages.length; setChildren(modes, ...MODES.map((m) => h('button', { class: `chip${mode === m ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(mode === m), onclick: () => { mode = m; paint(); } }, t(`sc.mode.${m}`)))); };
    const add = async (fs) => { for (const f of fs) { if (pages.length >= MAX_PAGES) { toast(t('sc.full', { n: MAX_PAGES })); break; } try { const r = await readFile(f); if (r.bytes.length > 25e6 || pages.reduce((s, p) => s + p.bytes.length, 0) + r.bytes.length > MAX_TOTAL) throw new Error('too-big'); pages.push({ name: r.name, bytes: r.bytes, mime: /png$/i.test(r.name) ? 'image/png' : 'image/jpeg' }); } catch { toast(t('err.tooBig')); } } paint(); };
    paint();
    return [h('h2', null, t('sc.title')), h('p', { class: 'muted' }, t('sc.lead')),
      h('div', { class: 'list' }, h('button', { class: 'item', type: 'button', onclick: async () => add(await pickFiles({ accept: 'image/*', capture: 'environment' })) }, icon('image'), h('span', { class: 'grow' }, h('b', null, t('sc.camera')), h('br'), h('span', { class: 'muted' }, t('sc.cameraHint')))),
        h('button', { class: 'item', type: 'button', onclick: async () => add(await pickFiles({ accept: 'image/png,image/jpeg', multiple: true })) }, icon('open'), h('span', { class: 'grow' }, h('b', null, t('sc.pick')), h('br'), h('span', { class: 'muted' }, t('sc.pickHint'))))),
      list, h('p', { class: 'muted' }, t('sc.mode')), modes, h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')), go)];
  }, { label: t('sc.title') });
  async function make() {
    await run(t('v.making'), async (p) => {
      const out = []; for (let i = 0; i < pages.length; i++) { const b = await enhanceImage(pages[i].bytes, pages[i].mime, mode); out.push({ name: `scan-${i + 1}.jpg`, bytes: b }); p(i + 1, pages.length + 1); }
      const r = await convertToPdf(out); return { ...r, name: `scan-${new Date().toISOString().slice(0, 10)}.pdf`, mime: 'application/pdf' };
    }, true);
  }
}
