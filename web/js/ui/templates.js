// Templates screen: signatures, pictures/stamps, personal details, date. Everything stays on this device; one button wipes it all.
import { getProfile, setProfile } from '../store.js';
import { h, setChildren, toast } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { PROFILES, inProfile, exportTemplates, importTemplates, getTemplates, addTemplate, removeTemplate, updateTemplate, clearTemplates, MAX_TEMPLATES } from '../templates.js';
import { FIELD_KINDS } from '../pdf/fields.js';
import { signatureSheet, padSheet } from './signpad.js';
import { fileToDataUrl } from './imageTools.js';
import { pickFiles } from '../doc.js';
import { openSheet, confirmSheet } from './sheet.js';
import { resultSheet } from './shareSheet.js';
import { art } from './art.js';
const FIELDS = FIELD_KINDS.filter((k) => k !== 'signature' && k !== 'fingerprint');
export function templatesPage(main) {
  const draw = () => {
    const list = inProfile(), by = (k) => list.filter((x) => x.kind === k);
    const section = (title, hint, kind, addBtn) => h('details', { class: 'sec', open: by(kind).length > 0 || null }, h('summary', null, title, h('span', { class: 'muted' }, ` (${by(kind).length})`)),
      h('div', null, h('p', { class: 'muted' }, hint), by(kind).length ? h('ul', { class: 'list' }, ...by(kind).map(row)) : h('div', null, art('templates', 'art-sm'), h('p', { class: 'note' }, t('tpl.empty'))), addBtn));
    const row = (x) => h('li', { class: 'item' }, x.data ? h('img', { class: 'thumb', src: x.data, alt: '' }) : icon(x.kind === 'date' ? 'calendar' : 'text'),
      h('span', { class: 'grow' }, h('b', null, x.name), x.kind === 'text' && h('div', { class: 'muted' }, `${t(`f.${x.field}`)}: ${x.value.slice(0, 50)}`), x.kind === 'date' && h('div', { class: 'muted' }, t('tpl.dateHint'))),
      x.kind !== 'date' && h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${t('tpl.edit')} ${x.name}`, onclick: () => editSheet(x) }, icon('edit')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${t('delete')} ${x.name}`, onclick: async () => { if (await confirmSheet({ title: t('tpl.deleteQ', { name: x.name }), ok: t('delete'), cancel: t('cancel'), danger: true })) { removeTemplate(x.id); draw(); } } }, icon('trash')));
    const add = (label, ic, fn) => h('button', { class: 'btn btn-ghost', type: 'button', onclick: fn }, icon(ic), label);
    const saved = (r) => { if (r === 'ok') toast(t('tpl.saved')); else toast(t(r === 'full' ? 'tpl.full' : 'tpl.notSaved', { n: MAX_TEMPLATES })); draw(); };
    setChildren(main, h('section', { class: 'page' }, h('h1', null, t('tpl.title')), h('p', { class: 'lead' }, t('tpl.lead')), h('p', { class: 'note' }, icon('lock'), ' ', t('tpl.privacy')), h('div', { class: 'seg', role: 'radiogroup', 'aria-label': t('pf.title') }, ...PROFILES.map((p) => h('button', { class: `chip${getProfile() === p ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(getProfile() === p), onclick: () => { setProfile(p); draw(); } }, t(`pf.${p}`)))),
      section(t('tpl.sigs'), t('tpl.sigsHint'), 'signature', add(t('tpl.addSig'), 'sign', async () => { const d = await signatureSheet(); if (d && !getTemplates().some((x) => x.data === d)) addTemplate({ kind: 'signature', name: t('sig.name'), data: d }); draw(); })),
      section(t('hw.tpls'), t('hw.tplsHint'), 'handwriting', add(t('hw.add'), 'edit', async () => { const d = await padSheet('handwriting'); if (d && !getTemplates().some((x) => x.data === d)) addTemplate({ kind: 'handwriting', name: t('hw.name'), data: d }); draw(); })),
      section(t('fp.tpls'), t('fp.tplsHint'), 'fingerprint', add(t('fp.add'), 'finger', async () => { const d = await padSheet('fingerprint'); if (d && !getTemplates().some((x) => x.data === d)) addTemplate({ kind: 'fingerprint', name: t('fp.name'), data: d }); draw(); })),
      section(t('tpl.details'), t('tpl.detailsHint'), 'text', add(t('tpl.addDetail'), 'plus', () => editSheet(null))),
      section(t('tpl.images'), t('tpl.imagesHint'), 'image', add(t('tpl.addImage'), 'image', async () => { const [f] = await pickFiles({ accept: 'image/png,image/jpeg' }); if (!f) return; try { saved(addTemplate({ kind: 'image', name: f.name.replace(/\.[^.]+$/, '').slice(0, 40) || t('e.image'), data: await fileToDataUrl(f, 700) })); } catch { toast(t('err.image')); } })),
      section(t('tpl.dates'), t('tpl.datesHint'), 'date', by('date').length ? null : add(t('tpl.addDate'), 'calendar', () => saved(addTemplate({ kind: 'date', name: t('f.date') })))),
      h('details', { class: 'sec' }, h('summary', null, icon('save'), t('tpl.backup')), h('div', null, h('p', { class: 'muted' }, t('tpl.backupHint')), h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', disabled: !list.length || null, onclick: () => resultSheet({ bytes: new TextEncoder().encode(exportTemplates()), name: 'pdfos-templates.json', mime: 'application/json' }, { title: t('tpl.backup') }) }, icon('download'), t('tpl.export')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => { const [f] = await pickFiles({ accept: '.json,application/json' }); if (!f) return; const r = f.size < 14e6 ? importTemplates(await f.text()) : null; toast(r ? t('tpl.imported', { n: r.added, m: r.skipped }) : t('tpl.badBackup')); draw(); } }, icon('open'), t('tpl.import'))))),
      h('button', { class: 'btn btn-danger', type: 'button', disabled: !list.length || null, onclick: async () => { if (await confirmSheet({ title: t('tpl.wipeQ'), text: t('tpl.wipeText'), ok: t('tpl.wipe'), cancel: t('cancel'), danger: true })) { clearTemplates(); draw(); toast(t('tpl.wiped')); } } }, icon('trash'), t('tpl.wipe'))));
  };
  function editSheet(x) {
    openSheet((close) => {
      const name = h('input', { type: 'text', id: 'tp-name', value: x?.name ?? '', maxlength: 60, autofocus: true }), val = h('textarea', { id: 'tp-val', rows: 3, maxlength: 600 }, ''); val.value = x?.value ?? '';
      const field = h('select', { id: 'tp-field' }, ...[...FIELDS, 'other'].map((k) => h('option', { value: k, selected: (x?.field ?? 'name') === k || null }, t(`f.${k}`))));
      const isText = !x || x.kind === 'text';
      return [h('h2', null, t(x ? 'tpl.edit' : 'tpl.addDetail')), h('label', { class: 'f', for: 'tp-name' }, t('tpl.name'), name), isText && h('label', { class: 'f', for: 'tp-field' }, t('tpl.kind'), field), isText && h('label', { class: 'f', for: 'tp-val' }, t('tpl.value'), val),
        h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { const patch = isText ? { name: name.value || field.value, field: field.value, value: val.value } : { name: name.value }; if (x) updateTemplate(x.id, patch); else saved2(addTemplate({ kind: 'text', ...patch })); close(); draw(); } }, t('save')))];
    }, { label: t('tpl.edit') });
    function saved2(r) { toast(t(r === 'ok' ? 'tpl.saved' : r === 'full' ? 'tpl.full' : 'tpl.notSaved', { n: MAX_TEMPLATES })); }
  }
  draw();
}
