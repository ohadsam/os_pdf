// "Seal / check" sheet: make a tamper-evident seal file for the open PDF, or check a PDF against a seal someone sent. See seal.js for what a seal does and does not prove.
import { h, toast, baseName } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur, pickFiles, readFile } from '../doc.js';
import { openSheet } from './sheet.js';
import { resultSheet } from './shareSheet.js';
import { createSeal, checkSeal, deviceKeys } from '../seal.js';
import { unlock } from '../lock.js';
import { buzz } from '../haptic.js';
export function sealSheet() {
  const note = h('p', { role: 'status' }, '');
  openSheet((close) => [h('h2', null, t('seal.title')), h('p', { class: 'muted' }, t('seal.lead')),
    h('div', { class: 'list' },
      h('button', { class: 'item', type: 'button', onclick: async () => { if (!(await unlock())) return; try { const seal = await createSeal(cur.bytes, cur.name, await deviceKeys()); close(); buzz('ok'); resultSheet({ bytes: new TextEncoder().encode(JSON.stringify(seal, null, 1)), name: `${baseName(cur.name)}-seal.json`, mime: 'application/json' }, { title: t('seal.made') }); } catch { toast(t('seal.fail')); } } }, icon('shield'), h('span', { class: 'grow' }, h('b', null, t('seal.make')), h('br'), h('span', { class: 'muted' }, t('seal.makeHint')))),
      h('button', { class: 'item', type: 'button', onclick: async () => {
        const [f] = await pickFiles({ accept: '.json,application/json' }); if (!f) return; let r;
        try { const seal = JSON.parse(new TextDecoder().decode((await readFile(f)).bytes)); r = await checkSeal(cur.bytes, seal); } catch { r = { ok: false }; }
        note.className = `note ${r.ok ? 'good' : 'warn'}`; note.textContent = r.ok ? t('seal.ok', { fp: r.fingerprint, d: (r.created || '').slice(0, 10) }) : r.validSignature ? t('seal.changed') : t('seal.bad'); buzz(r.ok ? 'ok' : 'warn');
      } }, icon('check'), h('span', { class: 'grow' }, h('b', null, t('seal.check')), h('br'), h('span', { class: 'muted' }, t('seal.checkHint'))))),
    note, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close'))], { label: t('seal.title') });
}
