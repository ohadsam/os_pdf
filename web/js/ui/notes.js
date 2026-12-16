// Sticky notes for the editor: a coloured note is a text item with a coloured background (so it is saved into the PDF like any text),
// plus the "All notes" list (jump to a note, read them aloud). Notes live in the editing session; once saved they are ordinary text on the page.
import { h } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { openSheet } from './sheet.js';
import { canSpeak, speakText } from '../speak.js';
export const NOTE_COLORS = [['#fff3a0', 'yellow'], ['#c8f0c8', 'green'], ['#ffd1e0', 'pink'], ['#cfe6ff', 'blue']];
/** Asks which colour the note should have; resolves to a hex colour or null. */
export function noteColorSheet() {
  return new Promise((res) => {
    let done = false; const fin = (v, close) => { if (!done) { done = true; close(); res(v); } };
    const s = openSheet((close) => [h('h2', null, t('nt.title')), h('p', { class: 'muted' }, t('nt.hint')),
      h('div', { class: 'seg', role: 'group', 'aria-label': t('nt.color') }, ...NOTE_COLORS.map(([c, n]) => { const b = h('button', { class: 'swatch', type: 'button', 'aria-label': `${t('nt.color')}: ${t(`nt.c.${n}`)}`, onclick: () => fin(c, close) }); b.style.background = c; b.style.border = '2px solid #888'; return b; })),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => fin(null, close) }, t('cancel')))], { label: t('nt.title') });
    new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); if (!done) { done = true; res(null); } } }).observe(document.body, { childList: true, subtree: true });
  });
}
/** Notes sorted by page, then position. */
export const notesOf = (items) => items.filter((i) => i.kind === 'text' && i.note).sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
/** The "All notes" sheet. goto(item) jumps to a note. */
export function notesSheet(items, goto) {
  const list = notesOf(items); let rd = null;
  openSheet((close) => {
    const play = canSpeak() && list.length ? h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { if (rd) { rd.stop(); rd = null; return; } rd = speakText(list.map((n, i) => `${t('nt.num', { n: i + 1 })}. ${n.text}`).join('\n'), { onEnd: () => { rd = null; } }); } }, icon('sound'), t('nt.read')) : null;
    return [h('h2', null, t('nt.all', { n: list.length })), !list.length ? h('p', { class: 'note' }, t('nt.none')) : h('ul', { class: 'list' }, ...list.map((n) => h('li', null, h('button', { class: 'item', type: 'button', onclick: () => { rd?.stop(); close(); goto(n); } },
      h('span', { class: 'dot' }, icon('note')), h('span', { class: 'grow' }, h('b', null, t('nt.page', { n: n.page })), h('div', { class: 'muted', dir: 'auto' }, n.text.slice(0, 80))))))),
    h('div', { class: 'actions' }, play, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { rd?.stop(); close(); } }, t('close')))];
  }, { label: t('nt.title') });
}
