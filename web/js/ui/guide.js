// In-app guide: short illustrated steps (pictures come from the e2e journey: art/guide/<lang>-<id>.jpg when present). Each step can jump to its screen.
import { h, setChildren } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { go } from '../router.js';
import { art } from './art.js';
export const GUIDE = [['open', '/'], ['read', '/'], ['edit', '/'], ['sign', '/templates'], ['convert', '/convert'], ['send', '/'], ['templates', '/templates'], ['style', '/'], ['nav', '/'], ['pages', '/'], ['mark', '/'], ['scan', '/scan'], ['pics', '/'], ['polish', '/'], ['forms', '/'], ['signsend', '/'], ['listen', '/'], ['ocr', '/'], ['compare', '/'], ['print', '/'], ['search', '/search'], ['update', '/settings']];
/** Steps that have a screenshot from the journey test; the others show a brand picture. */
const PICS = new Set(['convert', 'edit', 'forms', 'mark', 'nav', 'open', 'pages', 'print', 'read', 'scan', 'search', 'send', 'sign', 'style', 'templates', 'update']), FALLBACK = { pics: 'converting', polish: 'scanned-no-text', signsend: 'success-sent', listen: 'empty-home', ocr: 'scanned-no-text', compare: 'converting' };
export function guidePage(main) {
  const lang = getLanguage();
  setChildren(main, h('section', { class: 'page' }, h('h1', null, t('g.title')), h('p', { class: 'lead' }, t('g.lead')),
    h('ol', { class: 'list' }, ...GUIDE.map(([id, to], i) => h('li', { class: 'card' }, h('h2', null, `${i + 1}. ${t(`g.${id}.t`)}`), h('p', null, t(`g.${id}.x`)),
      PICS.has(id) ? h('img', { class: 'guide-img', src: `art/guide/${lang}-${id}.jpg`, alt: '', loading: 'lazy' }) : art(FALLBACK[id] || 'empty-home', 'art-sm'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => go(to) }, t('g.go')))))));
}
