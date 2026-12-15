// What's New sheet: the bullets of this version (from changelog.json), earlier versions collapsed. Shown once after an update, never on the first run; always reachable from About.
import { h } from '../util.js';
import { art } from './art.js';
import { t, getLanguage } from '../i18n.js';
import { openSheet } from './sheet.js';
import { sheetHead } from './updateUi.js';
import { getSeenVersion, setSeenVersion } from '../store.js';
import { isNewer, runningVersion } from '../update.js';
export async function loadChangelog() { try { const r = await fetch('changelog.json'); const a = await r.json(); return Array.isArray(a) ? a.filter((e) => e && typeof e.v === 'string' && Array.isArray(e.en) && Array.isArray(e.he)) : []; } catch { return []; } }
export async function whatsNewSheet(list) {
  list ||= await loadChangelog(); const lang = getLanguage(), v = runningVersion(), cur = list.find((e) => e.v === v) || list[0]; if (!cur) return;
  const bullets = (e) => h('ul', { class: 'bul' }, ...e[lang].map((l) => h('li', null, l))), older = list.filter((e) => e !== cur);
  openSheet((close) => [sheetHead(t('wn.title', { v: cur.v }), t('wn.sub'), 'sparkle', close), art('success-sent', 'art-sm'), h('div', { class: 'notes', tabindex: '0', role: 'region', 'aria-label': t('upd.whatsNew') }, h('ul', { class: 'bul checks' }, ...cur[lang].map((l) => h('li', null, l)))),
    older.length > 0 && h('details', { class: 'sec' }, h('summary', null, t('wn.earlier')), h('div', null, ...older.map((e) => h('div', null, h('h3', null, e.v), bullets(e))))),
    h('button', { class: 'btn btn-primary', type: 'button', autofocus: true, onclick: close }, t('wn.ok'))], { label: t('wn.title', { v: cur.v }) });
}
/** After boot: on the first run just remember the version; after an update show the sheet once. */
export async function maybeShowWhatsNew() {
  const v = runningVersion(), seen = getSeenVersion();
  if (!seen) { setSeenVersion(v); return; }
  if (isNewer(v, seen)) { setSeenVersion(v); await whatsNewSheet(); }
}
