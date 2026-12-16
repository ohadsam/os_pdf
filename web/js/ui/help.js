// The "?" button in the top bar: a short, plain help text for the screen the person is on, with a link to the full guide.
import { h } from '../util.js';
import { t } from '../i18n.js';
import { go } from '../router.js';
import { openSheet } from './sheet.js';
const KEYS = { '/': 'home', '/view': 'view', '/edit': 'edit', '/organize': 'organize', '/scan': 'scan', '/compare': 'compare', '/convert': 'convert', '/templates': 'templates', '/settings': 'settings', '/write': 'write', '/search': 'search', '/about': 'about', '/guide': 'guide' };
export const helpKey = (route) => `hp.${KEYS[route] || 'home'}`;
export function helpSheet(route) {
  const k = helpKey(route);
  openSheet((close) => [h('h2', null, t('hp.title')), h('p', { class: 'lead' }, t(k)), h('div', { class: 'actions' }, route !== '/guide' && h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { close(); go('/guide'); } }, t('hp.openGuide')), h('button', { class: 'btn btn-primary', type: 'button', onclick: close }, t('close')))], { label: t('hp.title') });
}
