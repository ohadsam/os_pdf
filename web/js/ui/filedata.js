// File care sheets: edit the document information (and clear personal details) and make form fields permanent.
import { h, toast, baseName } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur } from '../doc.js';
import { openSheet } from './sheet.js';
import { run } from './viewer.js';
import { setInfo, flattenForm } from '../pdf/docinfo.js';
export async function infoSheet() {
  const m = await cur.pdf.getMetadata().then((r) => r.info || {}).catch(() => ({})), f = (k, v, max) => { const i = h('input', { type: 'text', id: `di-${k}`, value: String(v || '').slice(0, max), maxlength: max, dir: 'auto', autocomplete: 'off' }); return [h('label', { class: 'f', for: `di-${k}` }, t(`di.${k}`), i), i]; };
  const fs = { title: f('title', m.Title, 200), author: f('author', m.Author, 120), subject: f('subject', m.Subject, 200), keywords: f('keywords', m.Keywords, 300) };
  openSheet((close) => [h('h2', null, t('di.heading')), h('p', { class: 'muted' }, t('di.hint')), ...Object.values(fs).map((x) => x[0]),
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => Object.values(fs).forEach((x) => { x[1].value = ''; x[1].dispatchEvent(new Event('input')); }) }, icon('trash'), t('di.clear')),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { const info = Object.fromEntries(Object.entries(fs).map(([k, x]) => [k, x[1].value])); close(); run(t('v.making'), async () => ({ bytes: await setInfo(cur.bytes, info), name: `${baseName(cur.name)}-info.pdf`, mime: 'application/pdf' }), true); } }, icon('save'), t('di.save')),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')))], { label: t('di.heading') });
}
export function flattenFlow() {
  run(t('v.making'), async () => { const r = await flattenForm(cur.bytes); if (!r.fields) throw new Error('no-fields'); return { bytes: r.bytes, name: `${baseName(cur.name)}-final.pdf`, mime: 'application/pdf' }; }, true);
}
