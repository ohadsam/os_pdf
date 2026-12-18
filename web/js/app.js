// Entry point: shell (top bar, bottom nav), hash router, theme, language, automatic update check, What's New after an update, "open with" files.
import { h, setChildren, $ } from './util.js';
import { t, applyLang, setLanguage, getLanguage } from './i18n.js';
import { getTbPos, getTbStyle, getAccent, getTheme, setTheme, getTextSize, getContrast, getSeenVersion, getTourSeen } from './store.js';
import { tourSheet } from './ui/tour.js';
import { icon } from './icons.js';
import { route, go } from './router.js';
import { registerWorker, checkForUpdate, shouldAutoCheck } from './update.js';
import { cur, readIncoming } from './doc.js';
import { homePage, dropFiles } from './ui/home.js';
import { viewerPage, unmountViewer } from './ui/viewer.js';
import { editorPage, unmountEditor } from './ui/editor.js';
import { convertPage } from './ui/convert.js';
import { templatesPage } from './ui/templates.js';
import { settingsPage } from './ui/settings.js';
import { aboutPage } from './ui/about.js';
import { guidePage } from './ui/guide.js';
import { searchPage } from './ui/search.js';
import { composePage } from './ui/compose.js';
import { organizePage, unmountOrganize } from './ui/organize.js';
import { scanPage, unmountScan } from './ui/scan.js';
import { comparePage, unmountCompare } from './ui/compare.js';
import { maybeShowWhatsNew } from './ui/whatsnew.js';
import { watchErrors } from './ui/report.js';
watchErrors();
let update = null;
const applyTheme = () => { const v = getTheme(); if (v === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = v; const d = document.documentElement.dataset; if (getTextSize() === 'large') d.text = 'large'; else delete d.text; if (getContrast()) d.contrast = 'high'; else delete d.contrast; d.tbpos = getTbPos(); d.tbstyle = getTbStyle(); if (getAccent() === 'red') delete d.accent; else d.accent = getAccent(); };
const TITLES = { '/compare': 'cmp.title', '/scan': 'sc.title', '/organize': 'o.title', '/view': 'v.title', '/edit': 'e.title', '/convert': 'c.title', '/templates': 'tpl.title', '/settings': 'set.title', '/about': 'nav.about', '/guide': 'g.title', '/search': 's.title', '/write': 'w.title' };
function shell(r) {
  const nav = (href, key, ic, on) => h('a', { class: `nav-link${on ? ' on' : ''}`, href, 'aria-current': on ? 'page' : null }, icon(ic), h('span', null, t(key)));
  const th = getTheme(), inner = r === '/view' || r === '/edit' || r === '/organize' || r === '/scan' || r === '/compare';
  setChildren($('#topbar'), inner ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('back'), onclick: () => go(r === '/edit' || r === '/organize' || r === '/compare' ? '/view' : '/') }, icon('back', 'flip-rtl')) : null,
    inner || TITLES[r] ? h('span', { class: 'top-title' }, inner && r !== '/scan' && r !== '/compare' ? cur.name : t(TITLES[r])) : h('a', { class: 'brand', href: '#/', 'aria-label': 'pdfOS' }, h('img', { src: 'icon.svg', width: 32, height: 32, alt: '' }), h('b', null, 'pdf', h('span', null, 'OS'))),
    h('div', { class: 'top-actions' }, h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('hp.title'), onclick: async () => (await import('./ui/help.js')).helpSheet(r) }, icon('info')), h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('s.title'), onclick: () => go('/search') }, icon('search')), h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${t('set.theme')}: ${t(`theme.${th}`)}`, onclick: () => { setTheme(['auto', 'light', 'dark', 'warm'][(['auto', 'light', 'dark', 'warm'].indexOf(th) + 1) % 4]); applyTheme(); shell(r); } }, icon(th === 'dark' || th === 'warm' ? 'moon' : 'sun')),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', lang: getLanguage() === 'he' ? 'en' : 'he', onclick: () => { setLanguage(getLanguage() === 'he' ? 'en' : 'he'); render(); } }, icon('globe'), h('span', { class: 'l-full' }, t('top.lang')), h('span', { class: 'l-short', 'aria-hidden': 'true' }, getLanguage() === 'he' ? 'EN' : 'עב'))));
  const nb = $('#bottomnav'); nb.classList.toggle('hidden', inner);
  setChildren(nb, nav('#/', 'nav.home', 'home', r === '/'), nav('#/scan', 'nav.scan', 'scan', false), nav('#/convert', 'nav.convert', 'fConv', r === '/convert'), nav('#/templates', 'nav.templates', 'fTpl', r === '/templates'), nav('#/settings', 'nav.settings', 'settings', r === '/settings' || r === '/about' || r === '/guide'));
}
let prev = '';
function render() {
  applyLang(); applyTheme(); const r = route(), main = $('#app');
  if (prev === '/view' && r !== '/view') unmountViewer(); if (prev === '/edit' && r !== '/edit') unmountEditor(); if (prev === '/organize' && r !== '/organize') unmountOrganize(); if (prev === '/scan' && r !== '/scan') unmountScan(); if (prev === '/compare' && r !== '/compare') unmountCompare(); prev = r;
  main.classList.remove('wide'); shell(r); scrollTo(0, 0);
  const ctx = { applyTheme, rerender: render };
  if (r === '/view') viewerPage(main); else if (r === '/edit') editorPage(main); else if (r === '/organize') organizePage(main); else if (r === '/scan') scanPage(main); else if (r === '/compare') comparePage(main); else if (r === '/convert') convertPage(main); else if (r === '/templates') templatesPage(main);
  else if (r === '/settings') settingsPage(main, ctx); else if (r === '/about') aboutPage(main); else if (r === '/guide') guidePage(main); else if (r === '/search') searchPage(main); else if (r === '/write') composePage(main); else homePage(main, update);
  document.title = 'pdfOS'; main.focus({ preventScroll: true });
}
addEventListener('keydown', (e) => { if ((e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); go('/search'); } });
/** Desktop shortcuts: Ctrl/Cmd+O open, +P print, +F search, plus / minus zoom (only when not typing). */
function shortcuts(e) {
  const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable, mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), act = (n) => document.querySelector(`[data-act="${n}"]`);
  if (mod && k === 'o') { e.preventDefault(); if (route() !== '/') { go('/'); return; } document.querySelector('.hero .btn-primary')?.click(); }
  else if (mod && k === 'p' && act('print')) { e.preventDefault(); act('print').click(); }
  else if (mod && k === 'f') { e.preventDefault(); go('/search'); }
  else if (!typing && !mod && (k === '+' || k === '=') && act('zoomIn')) act('zoomIn').click();
  else if (!typing && !mod && k === '-' && act('zoomOut')) act('zoomOut').click();
}
document.addEventListener('keydown', shortcuts);
async function checkIncoming() {
  const files = await readIncoming(); if (!files.length) return;
  const pics = files.filter((f) => /^image\//.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name));
  if (files.scan && pics.length) { const { importFiles } = await import('./ui/scan.js'); if (await importFiles('polish', pics)) { go('/scan'); return; } } // "Scan with pdfOS": straighten and clean as a document
  await dropFiles(files);
}
async function boot() {
  applyLang(); applyTheme(); registerWorker(); render();
  addEventListener('hashchange', render); addEventListener('pdfos-incoming', checkIncoming); checkIncoming();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkIncoming(); });
  const firstRun = getSeenVersion() === null; maybeShowWhatsNew().catch(() => {}); if (firstRun && !getTourSeen()) tourSheet();
  if (shouldAutoCheck()) { const info = await checkForUpdate(); if (info.state === 'newer') { update = info; if (route() === '/') render(); } }
}
boot();
