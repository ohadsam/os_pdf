// The home "My shortcuts" box: small buttons for the actions the person picked, a sheet to add / remove / reorder them, and a switch to hide or show the box.
import { h, setChildren } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { FEATURES } from '../searchIndex.js';
import { getQuick, setQuick, quickShown, setQuickShown, moveItem, cleanQuick, QUICK_MAX, QUICK_DEFAULT } from '../quick.js';
import { openSheet } from './sheet.js';
const IDS = FEATURES.map((f) => f.id), byId = (id) => FEATURES.find((f) => f.id === id);
export function quickBlock() {
  const box = h('div', { class: 'quick-wrap' });
  const paint = () => {
    if (!quickShown()) { setChildren(box, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', id: 'q-show', onclick: () => { setQuickShown(true); paint(); } }, icon('sparkle'), t('q.show'))); return; }
    const ids = getQuick(IDS);
    setChildren(box, h('section', { class: 'quick', 'aria-label': t('q.title') },
      h('div', { class: 'quick-head' }, h('h2', null, t('q.title')), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', id: 'q-edit', onclick: () => editSheet(paint) }, icon('settings'), t('q.edit')), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', id: 'q-hide', onclick: () => { setQuickShown(false); paint(); } }, t('q.hide'))),
      ids.length ? h('div', { class: 'qgrid' }, ...ids.map((id) => { const f = byId(id); return h('button', { class: 'qchip', type: 'button', 'data-q': id, onclick: async () => (await import('./search.js')).runFeature({ ...f }) }, icon(f.ic), h('span', null, t(`s.${id}`))); }))
        : h('p', { class: 'muted' }, t('q.empty'))));
  };
  paint(); return box;
}
function editSheet(done) {
  let list = getQuick(IDS), q = '';
  const mine = h('div', { class: 'list' }), more = h('div', { class: 'list' }), count = h('p', { class: 'muted' });
  const save = (l) => { list = cleanQuick(l, IDS); setQuick(list); render(); };
  const render = () => {
    setChildren(count, t('q.count', { n: list.length, max: QUICK_MAX }));
    setChildren(mine, ...list.map((id, i) => h('div', { class: 'item' }, icon(byId(id).ic), h('span', { class: 'grow' }, h('b', null, t(`s.${id}`))),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-label': `${t('q.up')}: ${t(`s.${id}`)}`, disabled: i === 0 || null, onclick: () => save(moveItem(list, i, -1)) }, '↑'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-label': `${t('q.down')}: ${t(`s.${id}`)}`, disabled: i === list.length - 1 || null, onclick: () => save(moveItem(list, i, 1)) }, '↓'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-label': `${t('q.remove')}: ${t(`s.${id}`)}`, onclick: () => save(list.filter((x) => x !== id)) }, '✕'))));
    const ql = q.trim().toLowerCase(), cand = FEATURES.filter((f) => !list.includes(f.id) && (!ql || `${t(`s.${f.id}`)} ${t(`s.${f.id}.h`)} ${f.kw}`.toLowerCase().includes(ql))).slice(0, 40);
    setChildren(more, ...(list.length >= QUICK_MAX ? [h('p', { class: 'muted' }, t('q.max'))] : cand.map((f) => h('button', { class: 'item', type: 'button', 'data-add': f.id, onclick: () => save([...list, f.id]) }, icon(f.ic), h('span', { class: 'grow' }, h('b', null, t(`s.${f.id}`))), h('span', { 'aria-hidden': 'true' }, '+'), h('span', { class: 'sr-only' }, t('q.add'))))));
  };
  const search = h('input', { type: 'search', id: 'q-find', 'aria-label': t('q.find'), placeholder: t('q.find'), oninput: (e) => { q = e.target.value; render(); } });
  render();
  openSheet((close) => [h('h2', null, t('q.title')), h('p', { class: 'muted' }, t('q.hint')), count, mine, h('h3', null, t('q.add')), search, more,
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => save(QUICK_DEFAULT) }, t('q.reset')), h('button', { class: 'btn btn-primary', type: 'button', id: 'q-done', onclick: () => { close(); done(); } }, t('close')))], { label: t('q.title') });
}
