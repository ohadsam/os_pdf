// Settings: updates box (top), language, appearance, saved templates, privacy. Sections are collapsed with a one-line summary.
import { h, setChildren, toast } from '../util.js';
import { t, getLanguage, setLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { getTheme, setTheme, getAutoUpdate, setAutoUpdate, getTextSize, setTextSize, getContrast, setContrast, getSafeOpen, setSafeOpen, getHaptics, setHaptics, getLock, setLock } from '../store.js';
import { isNative } from '../native.js';
import { buzz } from '../haptic.js';
import { runningVersion } from '../update.js';
import { manualCheck } from './updateUi.js';
import { go } from '../router.js';
export function settingsPage(main, { applyTheme, rerender }) {
  const msg = h('p', { class: 'muted', role: 'status' }, t('upd.version', { v: runningVersion() }));
  const seg = (items, cur, on) => h('div', { class: 'seg', role: 'radiogroup' }, ...items.map(([v, label]) => h('button', { class: `chip${cur === v ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(cur === v), onclick: () => on(v) }, label)));
  const auto = h('input', { type: 'checkbox', id: 'auto', checked: getAutoUpdate() || null }); auto.addEventListener('change', () => { setAutoUpdate(auto.checked); toast(t(auto.checked ? 'set.autoOn' : 'set.autoOff')); });
  setChildren(main, h('section', { class: 'page' }, h('h1', null, t('set.title')),
    h('div', { class: 'card' }, h('h2', null, icon('update'), ' ', t('upd.box')), msg, h('button', { class: 'btn btn-primary', type: 'button', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; await manualCheck((m) => { msg.textContent = m; }); b.disabled = false; } }, t('upd.check')),
      h('label', { class: 'row', for: 'auto' }, auto, t('set.auto')), h('p', { class: 'muted' }, t('set.autoHint'))),
    h('details', { class: 'sec' }, h('summary', null, icon('globe'), t('set.language'), h('span', { class: 'muted' }, ` - ${getLanguage() === 'he' ? 'עברית' : 'English'}`)), h('div', null, seg([['he', 'עברית'], ['en', 'English']], getLanguage(), (v) => { setLanguage(v); rerender(); }))),
    h('details', { class: 'sec' }, h('summary', null, icon('sun'), t('set.theme'), h('span', { class: 'muted' }, ` - ${t(`theme.${getTheme()}`)}`)), h('div', null, seg([['auto', t('theme.auto')], ['light', t('theme.light')], ['dark', t('theme.dark')]], getTheme(), (v) => { setTheme(v); applyTheme(); rerender(); }))),
    h('details', { class: 'sec' }, h('summary', null, icon('shield'), t('set.protect')), h('div', null, h('label', { class: 'row', for: 'safeopen' }, h('input', { type: 'checkbox', id: 'safeopen', checked: getSafeOpen() || null, onchange: (e) => setSafeOpen(e.target.checked) }), t('set.safeOpen')), h('p', { class: 'muted' }, t('set.safeOpenHint')))),
    h('details', { class: 'sec' }, h('summary', null, icon('sound'), t('set.feedback')), h('div', null, h('label', { class: 'row', for: 'haptics' }, h('input', { type: 'checkbox', id: 'haptics', checked: getHaptics() || null, onchange: (e) => { setHaptics(e.target.checked); buzz('ok'); } }), t('set.haptics')), h('p', { class: 'muted' }, t('set.hapticsHint')), isNative() && h('label', { class: 'row', for: 'lockset' }, h('input', { type: 'checkbox', id: 'lockset', checked: getLock() || null, onchange: (e) => setLock(e.target.checked) }), t('set.lock')), isNative() && h('p', { class: 'muted' }, t('set.lockHint')))),
    h('details', { class: 'sec' }, h('summary', null, icon('text'), t('set.comfort')), h('div', null, h('label', { class: 'row', for: 'bigtext' }, h('input', { type: 'checkbox', id: 'bigtext', checked: getTextSize() === 'large' || null, onchange: (e) => { setTextSize(e.target.checked ? 'large' : 'normal'); applyTheme(); } }), t('set.bigText')), h('label', { class: 'row', for: 'hicon' }, h('input', { type: 'checkbox', id: 'hicon', checked: getContrast() || null, onchange: (e) => { setContrast(e.target.checked); applyTheme(); } }), t('set.contrast')))),
    h('button', { class: 'tile', type: 'button', onclick: () => go('/templates') }, icon('stamp'), h('b', null, t('home.templates')), h('span', null, t('home.templatesHint'))),
    h('button', { class: 'tile', type: 'button', onclick: () => go('/about') }, icon('info'), h('b', null, t('nav.about')), h('span', null, t('about.hint')))));
}
