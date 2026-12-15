// Update UI: the "new version" banner on Home, and the update sheet (what's new in that version + Update now with progress). Texts in both languages.
import { h } from '../util.js';
import { art } from './art.js';
import { t, getLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { openSheet } from './sheet.js';
import { installUpdate, checkForUpdate, REPO, runningVersion } from '../update.js';
import { isNative, cancelUpdate } from '../native.js';
import { setSkipped, getSkipped } from '../store.js';
export const notesIn = (notes) => (notes ? notes[getLanguage()] || notes.en || [] : []);
export function updateBanner(info) {
  if (info.state !== 'newer' || getSkipped() === info.version) return null;
  return h('div', { class: 'note warn', role: 'status' }, h('div', { class: 'row between' }, h('span', null, icon('update'), ' ', h('b', null, t('upd.newer', { v: info.version }))),
    h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => updateSheet(info) }, t('upd.see'))));
}
const PHASES = { downloading: 'upd.downloading', verifying: 'upd.verifying', installing: 'upd.installing', confirm: 'upd.confirm', done: 'upd.done' };
export function updateSheet(info) {
  const status = h('p', { class: 'muted', role: 'status' }, ''), bar = h('i'), prog = h('div', { class: 'progress', role: 'progressbar', 'aria-label': t('upd.progress'), hidden: true }, bar);
  let btn; const onEvt = (e) => {
    const d = e.detail || {}; prog.hidden = false; if (d.phase === 'error' && d.reason === 'network' && !status.previousElementSibling?.classList.contains('art')) status.before(art('offline', 'art-sm')); status.textContent = d.phase === 'error' ? t(`upd.err.${['network', 'verify', 'package', 'version', 'signature', 'permission'].includes(d.reason) ? d.reason : 'other'}`) : t(PHASES[d.phase] || 'upd.installing');
    if (typeof d.pct === 'number') bar.style.inlineSize = `${Math.round(d.pct)}%`; if (d.phase === 'error' || d.phase === 'done') { if (btn) btn.disabled = false; prog.hidden = d.phase === 'done'; }
  };
  addEventListener('pdfos-update', onEvt);
  const s = openSheet((close) => [h('h2', null, t('upd.title', { v: info.version })), h('p', { class: 'muted' }, t('upd.current', { v: info.running })),
    notesIn(info.notes).length > 0 && h('div', null, h('h3', null, t('upd.whatsNew')), h('ul', { class: 'bul' }, ...notesIn(info.notes).map((l) => h('li', null, l)))),
    prog, status,
    h('div', { class: 'actions' }, btn = h('button', { class: 'btn btn-primary', type: 'button', autofocus: true, onclick: async () => { btn.disabled = true; prog.hidden = false; status.textContent = t('upd.starting'); const ok = await installUpdate(); if (!ok) { status.textContent = t('upd.err.other'); btn.disabled = false; } } }, icon('download'), t(isNative() ? 'upd.install' : 'upd.reload')),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { if (isNative()) cancelUpdate(); close(); } }, t('upd.later'))),
    h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { setSkipped(info.version); close(); } }, t('upd.skip')),
      isNative() && h('a', { class: 'btn btn-ghost btn-sm', href: `https://github.com/${REPO}/releases/latest`, target: '_blank', rel: 'noopener' }, t('upd.manual')))], { label: t('upd.title', { v: info.version }) });
  new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); removeEventListener('pdfos-update', onEvt); } }).observe(document.body, { childList: true, subtree: true });
  return s;
}
/** Settings / About "Check for updates": shows the sheet when newer, a short message otherwise. */
export async function manualCheck(setMsg) {
  setMsg(t('upd.checking')); const info = await checkForUpdate();
  if (info.state === 'failed') { setMsg(t('upd.failed')); return info; }
  if (info.state === 'latest') { setMsg(t('upd.latest', { v: runningVersion() })); return info; }
  setMsg(t('upd.newer', { v: info.version })); updateSheet(info); return info;
}
