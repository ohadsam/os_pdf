// Two small page tools on a copy of the open file: "Numbers and watermark" (page numbers, header/footer, diagonal watermark) and "Smaller file" (re-saves pages as pictures at a lower quality).
import { h, baseName } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { cur } from '../doc.js';
import { openSheet } from './sheet.js';
import { run } from './viewer.js';
import { stampPdf, POSITIONS, NUMBER_FORMATS, numberText } from '../pdf/stamp.js';
import { pagesToBlobs } from '../pdf/engine.js';
export const SHRINK = { medium: { width: 1240, quality: 0.7 }, strong: { width: 900, quality: 0.5 } };
export function stampSheet() {
  openSheet((close) => {
    const on = h('input', { type: 'checkbox', id: 'st-num', checked: true }), pos = h('select', { id: 'st-pos' }, ...POSITIONS.map((p) => h('option', { value: p, selected: p === 'bc' || null }, t(`st.pos.${p}`)))), fmt = h('select', { id: 'st-fmt' }, ...NUMBER_FORMATS.map((f) => h('option', { value: f }, numberText(f, 3, 12, getLanguage())))), start = h('input', { type: 'number', id: 'st-start', value: '1', min: '1', max: '9999', inputmode: 'numeric' });
    const head = h('input', { type: 'text', id: 'st-head', maxlength: 80 }), foot = h('input', { type: 'text', id: 'st-foot', maxlength: 80 }), wm = h('input', { type: 'text', id: 'st-wm', maxlength: 30, placeholder: t('st.wmEx') });
    const f = (id, label, el) => h('label', { class: 'f', for: id }, label, el);
    return [h('h2', null, t('st.title')), h('p', { class: 'muted' }, t('st.lead')), h('label', { class: 'row', for: 'st-num' }, on, t('st.numbers')), f('st-pos', t('st.where'), pos), f('st-fmt', t('st.format'), fmt), f('st-start', t('st.start'), start), f('st-head', t('st.header'), head), f('st-foot', t('st.footer'), foot), f('st-wm', t('st.watermark'), wm),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => {
        const o = { numbers: on.checked ? { pos: pos.value, fmt: fmt.value, start: Math.max(1, Math.min(9999, Math.round(+start.value) || 1)) } : null, header: head.value.trim(), footer: foot.value.trim(), watermark: wm.value.trim(), lang: getLanguage() };
        close(); run(t('st.making'), async () => ({ bytes: await stampPdf(cur.bytes, o), name: `${baseName(cur.name)}-stamped.pdf`, mime: 'application/pdf' }), true);
      } }, t('st.go')))];
  }, { label: t('st.title') });
}
export function shrinkSheet() {
  openSheet((close) => [h('h2', null, t('cp.title')), h('p', { class: 'muted' }, t('cp.lead')),
    h('div', { class: 'list' }, ...Object.keys(SHRINK).map((k) => h('button', { class: 'item', type: 'button', onclick: () => { close(); go(k); } }, h('span', { class: 'grow' }, h('b', null, t(`cp.${k}`)), h('br'), h('span', { class: 'muted' }, t(`cp.${k}.h`)))))),
    h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel'))], { label: t('cp.title') });
  function go(level) {
    run(t('v.making'), async (p) => {
      const { flattenToPdf } = await import('../pdf/build.js'), pages = await pagesToBlobs(cur.pdf, { ...SHRINK[level], type: 'image/jpeg', onProgress: p }), out = await Promise.all(pages.map(async (x) => ({ bytes: new Uint8Array(await x.blob.arrayBuffer()), w: x.w, h: x.h }))), bytes = await flattenToPdf(out);
      if (bytes.length >= cur.bytes.length) throw new Error('already-small');
      return { bytes, name: `${baseName(cur.name)}-small.pdf`, mime: 'application/pdf' };
    }, true);
  }
}
