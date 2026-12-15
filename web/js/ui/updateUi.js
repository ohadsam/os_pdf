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
const PHASES = { starting: 'upd.starting', downloading: 'upd.downloading', verifying: 'upd.verifying', installing: 'upd.installing', confirm: 'upd.confirm', done: 'upd.done' };
const STEP_OF = { starting: 0, downloading: 0, verifying: 1, installing: 2, confirm: 2, done: 3 };
const STEPS = ['upd.step.get', 'upd.step.check', 'upd.step.install'];
/** Header used by the update and What's-new sheets: round icon, title, subtitle and a close button that is always there. */
export const sheetHead = (title, sub, ico, close) => h('div', { class: 'shead' }, h('span', { class: 'shead-ico', 'aria-hidden': 'true' }, icon(ico)), h('div', { class: 'shead-t' }, h('h2', null, title), sub && h('p', { class: 'muted' }, sub)),
  h('button', { class: 'shead-x', type: 'button', 'aria-label': t('close'), onclick: close }, icon('x')));
export function updateSheet(info) {
  const status = h('p', { class: 'upd-status', role: 'status' }, ''), bar = h('i'), pct = h('b', { class: 'upd-pct' }, ''), prog = h('div', { class: 'progress', role: 'progressbar', 'aria-label': t('upd.progress'), 'aria-valuemin': '0', 'aria-valuemax': '100', hidden: true }, bar),
    steps = h('ol', { class: 'steps', hidden: true }, ...STEPS.map((k, i) => h('li', { 'data-i': String(i) }, h('span', { class: 'dot' }, String(i + 1)), h('span', null, t(k)))));
  let btn, later, closeSheet, timer = 0, phase = '';
  const stage = (ph, d = {}) => {
    phase = ph; clearTimeout(timer); prog.hidden = false; steps.hidden = false; const at = STEP_OF[ph] ?? 0;
    steps.querySelectorAll('li').forEach((li, i) => { li.classList.toggle('on', i === at); li.classList.toggle('ok', i < at || ph === 'done'); });
    const failed = ph === 'error', reason = ['network', 'verify', 'package', 'version', 'signature', 'permission'].includes(d.reason) ? d.reason : 'other';
    status.classList.toggle('bad', failed); status.textContent = failed ? t(`upd.err.${reason}`) : t(PHASES[ph] || 'upd.installing');
    if (typeof d.pct === 'number') { bar.style.inlineSize = `${Math.round(d.pct)}%`; pct.textContent = `${Math.round(d.pct)}%`; prog.setAttribute('aria-valuenow', String(Math.round(d.pct))); }
    prog.classList.toggle('busy', !failed && ph !== 'done' && typeof d.pct !== 'number');
    if (failed || ph === 'done') { btn.disabled = false; btn.lastChild.textContent = t(failed ? 'upd.retry' : 'close'); prog.classList.remove('busy'); if (ph === 'done') { bar.style.inlineSize = '100%'; pct.textContent = '100%'; } }
    // Whatever happens (a lost event, the system installer sent away) the person can always leave; and if nothing is heard for 25 s we say so instead of waiting for ever.
    else timer = setTimeout(() => { if (!s.box.isConnected) return; status.classList.add('bad'); status.textContent = t('upd.stalled'); btn.disabled = false; btn.lastChild.textContent = t('upd.retry'); prog.classList.remove('busy'); }, ph === 'confirm' ? 120000 : 25000);
  };
  const onEvt = (e) => { const d = e.detail || {}; stage(d.phase, d); };
  const onBack = () => { if (document.visibilityState === 'visible' && phase === 'confirm') { status.textContent = t('upd.backFromInstaller'); btn.disabled = false; btn.lastChild.textContent = t('upd.retry'); } };
  addEventListener('pdfos-update', onEvt); document.addEventListener('visibilitychange', onBack);
  const go = async () => {
    if (phase === 'done') { closeSheet(); return; }
    btn.disabled = true; stage('starting'); const ok = await installUpdate(stage);
    if (!ok) stage('error', { reason: 'other' });
  };
  const s = openSheet((close) => { closeSheet = close; return [sheetHead(t('upd.title', { v: info.version }), t('upd.current', { v: info.running }), 'update', () => { if (isNative()) cancelUpdate(); close(); }),
    h('div', { class: 'vers', 'aria-hidden': 'true' }, h('span', { class: 'pill' }, info.running), h('span', { class: 'arrow' }, '→'), h('span', { class: 'pill new' }, info.version)),
    notesIn(info.notes).length > 0 && h('div', { class: 'notes', tabindex: '0', role: 'region', 'aria-label': t('upd.whatsNew') }, h('h3', null, t('upd.whatsNew')), h('ul', { class: 'bul checks' }, ...notesIn(info.notes).map((l) => h('li', null, l)))),
    steps, h('div', { class: 'upd-bar' }, prog, pct), status,
    h('div', { class: 'actions' }, btn = h('button', { class: 'btn btn-primary', type: 'button', autofocus: true, onclick: go }, icon('download'), t(isNative() ? 'upd.install' : 'upd.reload')),
      later = h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { if (isNative()) cancelUpdate(); close(); } }, t('upd.later'))),
    h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { setSkipped(info.version); if (isNative()) cancelUpdate(); close(); } }, t('upd.skip')),
      isNative() && h('a', { class: 'btn btn-ghost btn-sm', href: `https://github.com/${REPO}/releases/latest`, target: '_blank', rel: 'noopener' }, t('upd.manual')))]; }, { label: t('upd.title', { v: info.version }) });
  new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); clearTimeout(timer); removeEventListener('pdfos-update', onEvt); document.removeEventListener('visibilitychange', onBack); } }).observe(document.body, { childList: true, subtree: true });
  return s;
}
/** Settings / About "Check for updates": shows the sheet when newer, a short message otherwise. */
export async function manualCheck(setMsg) {
  setMsg(t('upd.checking')); const info = await checkForUpdate();
  if (info.state === 'failed') { setMsg(t('upd.failed')); return info; }
  if (info.state === 'latest') { setMsg(t('upd.latest', { v: runningVersion() })); return info; }
  setMsg(t('upd.newer', { v: info.version })); updateSheet(info); return info;
}
