// "What goes here?" sheet: shows the saved templates that fit this blank first, then the plain ways to fill it (type, sign, picture). Resolves to a choice or null.
import { h } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { getTemplates, matchesFor } from '../templates.js';
import { openSheet } from './sheet.js';
import { go } from '../router.js';
const tplButton = (x, pick) => h('li', null, h('button', { class: 'item', type: 'button', onclick: () => pick({ type: 'template', tpl: x }) }, x.data ? h('img', { class: 'thumb', src: x.data, alt: '' }) : icon(x.kind === 'date' ? 'calendar' : 'text'),
  h('span', { class: 'grow' }, h('b', null, x.name), x.value && h('div', { class: 'muted' }, x.value.slice(0, 60)))));
/** @param {{kind?:string,label?:string}} o kind = detected kind of the blank ('other' when unknown) @returns {Promise<{type:'template',tpl:object}|{type:'text'|'sign'|'image'}|null>} */
export function placeSheet({ kind = 'other', label = '' } = {}) {
  return new Promise((res) => {
    let done = false; const fin = (v, close) => { if (!done) { done = true; close(); res(v); } };
    const all = getTemplates(), best = matchesFor(kind), rest = all.filter((x) => !best.includes(x)), title = label || (kind === 'other' ? t('p.here') : t(`f.${kind}`));
    const s = openSheet((close) => {
      const pick = (v) => fin(v, close), big = (ic, text, v) => h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => pick(v) }, icon(ic), text);
      return [h('h2', null, title), best.length > 0 && h('div', null, h('p', { class: 'muted' }, t('p.suggested')), h('ul', { class: 'list' }, ...best.map((x) => tplButton(x, pick)))),
        h('p', { class: 'muted' }, t(best.length ? 'p.or' : 'p.noTpl')), h('div', { class: 'actions' }, big('text', t('e.text'), { type: 'text' }), big('sign', t('e.sign'), { type: 'sign' }), big('edit', t('hw.btn'), { type: 'hand' }), big('finger', t('fp.btn'), { type: 'print' }), big('image', t('e.image'), { type: 'image' })),
        rest.length > 0 && h('details', { class: 'sec' }, h('summary', null, t('p.more'), h('span', { class: 'muted' }, ` (${rest.length})`)), h('ul', { class: 'list' }, ...rest.map((x) => tplButton(x, pick)))),
        h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { fin(null, close); go('/templates'); } }, icon('settings'), t('tpl.manage')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => pick(null) }, t('cancel')))];
    }, { label: title });
    new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); if (!done) { done = true; res(null); } } }).observe(document.body, { childList: true, subtree: true });
  });
}
