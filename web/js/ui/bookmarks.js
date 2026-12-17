// Bookmark editor: see, rename, move, indent, delete and add bookmarks (the file's contents list), then save a new copy.
import { h, toast, baseName } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur } from '../doc.js';
import { openSheet } from './sheet.js';
import { run } from './viewer.js';
import { outlineOf } from '../pdf/outline.js';
import { setOutline } from '../pdf/outlinewrite.js';
export async function bookmarksSheet(startPage = 1) {
  let rows = (await outlineOf(cur.pdf).catch(() => [])).map((o) => ({ title: o.title, page: o.page || 1, level: o.level > 0 ? 1 : 0 })).slice(0, 200); const total = cur.pdf.numPages, list = h('div', { class: 'bm-list' });
  const paint = () => { while (list.firstChild) list.firstChild.remove(); rows.forEach((r, i) => list.append(h('div', { class: `bm-row${r.level ? ' sub' : ''}` },
    h('input', { type: 'text', value: r.title, maxlength: 120, dir: 'auto', 'aria-label': t('bm.title', { n: i + 1 }), oninput: (e) => { r.title = e.target.value; } }),
    h('input', { type: 'number', value: String(r.page), min: 1, max: total, inputmode: 'numeric', dir: 'ltr', 'aria-label': t('bm.page', { n: i + 1 }), onchange: (e) => { r.page = Math.min(total, Math.max(1, +e.target.value || 1)); e.target.value = String(r.page); } }),
    h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('bm.indent', { n: i + 1 }), 'aria-pressed': String(!!r.level), onclick: () => { r.level = r.level ? 0 : 1; paint(); } }, icon('plus')),
    h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('bm.del', { n: i + 1 }), onclick: () => { rows.splice(i, 1); paint(); } }, icon('trash')))));
    if (!rows.length) list.append(h('p', { class: 'note' }, t('bm.none'))); };
  paint();
  openSheet((close) => [h('h2', null, t('bm.heading')), h('p', { class: 'muted' }, t('bm.hint')), list,
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { if (rows.length >= 200) { toast(t('err.tooBig')); return; } rows.push({ title: t('bm.new', { n: startPage }), page: startPage, level: 0 }); paint(); list.querySelector('.bm-row:last-child input')?.focus(); } }, icon('plus'), t('bm.add')),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { close(); run(t('v.making'), async () => ({ bytes: await setOutline(cur.bytes, rows), name: `${baseName(cur.name)}-bookmarks.pdf`, mime: 'application/pdf' }), true); } }, icon('save'), t('bm.save')),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')))], { label: t('bm.heading') });
}
