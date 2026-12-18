// Settings: updates box (top), language, appearance, saved templates, privacy. Sections are collapsed with a one-line summary.
import { h, setChildren, toast } from '../util.js';
import { t, getLanguage, setLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { TBPOS, TBSTYLE, getTbPos, setTbPos, getTbStyle, setTbStyle, ACCENTS, getAccent, setAccent, getTheme, setTheme, getAutoUpdate, setAutoUpdate, getTextSize, setTextSize, getContrast, setContrast, getSafeOpen, setSafeOpen, getHaptics, setHaptics, getSimple, setSimple, getLock, setLock } from '../store.js';
import { isNative } from '../native.js';
import { buzz } from '../haptic.js';
import { runningVersion } from '../update.js';
import { manualCheck } from './updateUi.js';
import { go } from '../router.js';
import { confirmSheet } from './sheet.js';
import { getRecent, setRecent } from '../store.js';
import { getTemplates } from '../templates.js';
import { recentList, recentClear } from '../recent.js';
import { getRecentDays, setRecentDays } from '../store.js';
/** What is stored on this device, whether to keep recent files, and a delete-everything button. */
function privacy() {
  const info = h('p', { class: 'muted', role: 'status' }, ''), prefs = () => { let n = 0; try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i).startsWith('pdfos.')) n++; } catch { /* blocked */ } return n; };
  const refresh = async () => { const rec = await recentList(getRecentDays()); let seal = false; try { seal = ((await indexedDB.databases?.()) || []).some((d) => d.name === 'pdfos-seal'); } catch { /* old browser */ }
    info.textContent = t('set.stored', { prefs: prefs(), tpl: getTemplates().length, rec: rec.length, seal: seal ? t('set.sealKey') : '' }); };
  refresh();
  const wipe = async () => {
    if (!(await confirmSheet({ title: t('set.wipeQ'), text: t('set.wipeText'), ok: t('set.wipeAll'), cancel: t('cancel'), danger: true }))) return;
    await recentClear(); try { indexedDB.deleteDatabase('pdfos-seal'); } catch { /* none */ } try { const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('pdfos.')) ks.push(k); } ks.forEach((k) => localStorage.removeItem(k)); } catch { /* blocked */ }
    toast(t('set.wiped')); setTimeout(() => location.reload(), 600);
  };
  return h('details', { class: 'sec' }, h('summary', null, icon('shield'), t('set.privacy')), h('div', null, h('label', { class: 'row', for: 'recent' }, h('input', { type: 'checkbox', id: 'recent', checked: getRecent() || null, onchange: async (e) => { setRecent(e.target.checked); if (!e.target.checked) await recentClear(); refresh(); } }), t('set.recent')), h('p', { class: 'muted' }, t('set.recentHint')), h('label', { class: 'f', for: 'rdays' }, t('set.recentDays'), h('select', { id: 'rdays', onchange: (e) => { setRecentDays(+e.target.value); refresh(); } }, ...[[7, 'set.days7'], [30, 'set.days30'], [0, 'set.daysNever']].map(([v, k]) => h('option', { value: String(v), selected: getRecentDays() === v || null }, t(k))))), info,
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => { await recentClear(); toast(t('set.cleared')); refresh(); } }, t('set.clearRecent')), h('button', { class: 'btn btn-danger', type: 'button', onclick: wipe }, icon('trash'), t('set.wipeAll'))),
    h('h3', null, t('set.shortcuts')), h('dl', { class: 'kv' }, ...[['Ctrl+O', 'set.scOpen'], ['Ctrl+P', 'set.scPrint'], ['Ctrl+F', 'set.scFind'], ['+  /  -', 'set.scZoom']].flatMap(([k, d]) => [h('dt', { class: 'ltr' }, h('kbd', null, k)), h('dd', null, t(d))]))));
}
export function settingsPage(main, { applyTheme, rerender }) {
  const msg = h('p', { class: 'muted', role: 'status' }, t('upd.version', { v: runningVersion() }));
  const seg = (items, cur, on) => h('div', { class: 'seg', role: 'radiogroup' }, ...items.map(([v, label]) => h('button', { class: `chip${cur === v ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(cur === v), onclick: () => on(v) }, label)));
  const auto = h('input', { type: 'checkbox', id: 'auto', checked: getAutoUpdate() || null }); auto.addEventListener('change', () => { setAutoUpdate(auto.checked); toast(t(auto.checked ? 'set.autoOn' : 'set.autoOff')); });
  setChildren(main, h('section', { class: 'page' }, h('h1', null, t('set.title')),
    h('div', { class: 'card' }, h('h2', null, icon('update'), ' ', t('upd.box')), msg, h('button', { class: 'btn btn-primary', type: 'button', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; await manualCheck((m) => { msg.textContent = m; }); b.disabled = false; } }, t('upd.check')),
      h('label', { class: 'row', for: 'auto' }, auto, t('set.auto')), h('p', { class: 'muted' }, t('set.autoHint'))),
    h('details', { class: 'sec' }, h('summary', null, icon('globe'), t('set.language'), h('span', { class: 'muted' }, ` - ${getLanguage() === 'he' ? 'עברית' : 'English'}`)), h('div', null, seg([['he', 'עברית'], ['en', 'English']], getLanguage(), (v) => { setLanguage(v); rerender(); }))),
    h('details', { class: 'sec' }, h('summary', null, icon('style'), t('set.tb'), h('span', { class: 'muted' }, ` - ${t(`tbp.${getTbPos()}`)}`)), h('div', null, h('p', { class: 'muted' }, t('set.tbHint')), h('h3', null, t('set.tbStyle')), seg(TBSTYLE.map((a) => [a, t(`tbs.${a}`)]), getTbStyle(), (v) => { setTbStyle(v); applyTheme(); rerender(); }), h('h3', null, t('set.tbPos')), seg(TBPOS.map((a) => [a, t(`tbp.${a}`)]), getTbPos(), (v) => { setTbPos(v); applyTheme(); rerender(); }))),
    h('details', { class: 'sec' }, h('summary', null, icon('sparkle'), t('set.accent'), h('span', { class: 'muted' }, ` - ${t(`acc.${getAccent()}`)}`)), h('div', null, seg(ACCENTS.map((a) => [a, t(`acc.${a}`)]), getAccent(), (v) => { setAccent(v); applyTheme(); rerender(); }))),
    h('details', { class: 'sec' }, h('summary', null, icon('sun'), t('set.theme'), h('span', { class: 'muted' }, ` - ${t(`theme.${getTheme()}`)}`)), h('div', null, seg([['auto', t('theme.auto')], ['light', t('theme.light')], ['dark', t('theme.dark')], ['warm', t('theme.warm')]], getTheme(), (v) => { setTheme(v); applyTheme(); rerender(); }))),
    h('details', { class: 'sec' }, h('summary', null, icon('shield'), t('set.protect')), h('div', null, h('label', { class: 'row', for: 'safeopen' }, h('input', { type: 'checkbox', id: 'safeopen', checked: getSafeOpen() || null, onchange: (e) => setSafeOpen(e.target.checked) }), t('set.safeOpen')), h('p', { class: 'muted' }, t('set.safeOpenHint')))),
    h('details', { class: 'sec' }, h('summary', null, icon('sparkle'), t('set.simple'), h('span', { class: 'muted' }, ` - ${t(getSimple() ? 'set.on' : 'set.off')}`)), h('div', null, h('label', { class: 'row', for: 'simple' }, h('input', { type: 'checkbox', id: 'simple', checked: getSimple() || null, onchange: (e) => { setSimple(e.target.checked); rerender(); } }), t('set.simpleOn')), h('p', { class: 'muted' }, t('set.simpleHint')))),
    h('details', { class: 'sec' }, h('summary', null, icon('sound'), t('set.feedback')), h('div', null, h('label', { class: 'row', for: 'haptics' }, h('input', { type: 'checkbox', id: 'haptics', checked: getHaptics() || null, onchange: (e) => { setHaptics(e.target.checked); buzz('ok'); } }), t('set.haptics')), h('p', { class: 'muted' }, t('set.hapticsHint')), isNative() && h('label', { class: 'row', for: 'lockset' }, h('input', { type: 'checkbox', id: 'lockset', checked: getLock() || null, onchange: (e) => setLock(e.target.checked) }), t('set.lock')), isNative() && h('p', { class: 'muted' }, t('set.lockHint')))),
    privacy(),
    h('details', { class: 'sec' }, h('summary', null, icon('save'), t('bk.title')), h('div', null, h('p', { class: 'muted' }, t('bk.hint')),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', id: 'bk-save', onclick: async () => { const { buildBackup } = await import('../backup.js'), { resultSheet } = await import('./shareSheet.js'); resultSheet({ bytes: new TextEncoder().encode(JSON.stringify(buildBackup())), name: `pdfOS-backup-${new Date().toISOString().slice(0, 10)}.json`, mime: 'application/json' }, { title: t('bk.ready') }); } }, icon('download'), t('bk.save')),
        h('button', { class: 'btn btn-ghost', type: 'button', id: 'bk-load', onclick: async () => { const { pickFiles } = await import('../doc.js'), [f] = await pickFiles({ accept: '.json,application/json' }); if (!f) return; const { parseBackup, restoreBackup } = await import('../backup.js'), { confirmSheet } = await import('./sheet.js'), r = parseBackup(await f.slice(0, 9e6).text()); if (!r.ok) { toast(t(r.error === 'big' ? 'bk.big' : 'bk.bad')); return; } if (!(await confirmSheet({ title: t('bk.q'), text: t('bk.qText', { n: Object.keys(r.data).length }), ok: t('bk.go'), cancel: t('cancel'), danger: true }))) return; restoreBackup(r.data); toast(t('bk.done')); setTimeout(() => location.reload(), 700); } }, icon('open'), t('bk.load'))))),
    h('details', { class: 'sec' }, h('summary', null, icon('text'), t('set.comfort')), h('div', null, h('label', { class: 'row', for: 'bigtext' }, h('input', { type: 'checkbox', id: 'bigtext', checked: getTextSize() === 'large' || null, onchange: (e) => { setTextSize(e.target.checked ? 'large' : 'normal'); applyTheme(); } }), t('set.bigText')), h('label', { class: 'row', for: 'hicon' }, h('input', { type: 'checkbox', id: 'hicon', checked: getContrast() || null, onchange: (e) => { setContrast(e.target.checked); applyTheme(); } }), t('set.contrast')))),
    h('button', { class: 'tile', type: 'button', onclick: () => go('/templates') }, icon('stamp'), h('b', null, t('home.templates')), h('span', null, t('home.templatesHint'))),
    h('button', { class: 'tile', type: 'button', onclick: () => go('/about') }, icon('info'), h('b', null, t('nav.about')), h('span', null, t('about.hint')))));
}
