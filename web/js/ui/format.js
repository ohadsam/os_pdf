// Formatting panel for a selected text item: size, bold, alignment (auto follows Hebrew/English), colour. Live (no dialog): the page stays visible while you change things.
import { h } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
export const COLORS = [['#111111', 'black'], ['#1b3fa0', 'blue'], ['#b00020', 'red'], ['#0a7a3b', 'green'], ['#6b21a8', 'purple'], ['#555555', 'gray'], ['#c2570c', 'orange'], ['#0f766e', 'teal'], ['#be185d', 'pink'], ['#7c5a00', 'brown']];
const HLS = [['#ffe45c', 'yellow'], ['#b9f6ca', 'green'], ['#bde0ff', 'blue'], ['#ffc9de', 'pink'], ['#ffffff', 'white']];
const ALIGN_ICON = { auto: 'alignA', left: 'alignL', center: 'alignC', right: 'alignR' };
/** @param {object} it the text item  @param {(patch:object)=>void} change applies a patch (the editor snapshots for undo and redraws)  @param {()=>void} done */
export function formatPanel(it, change, done) {
  const size = h('output', { class: 'fmt-size', 'aria-live': 'polite' }, `${it.size}`), set = (patch) => { change(patch); size.textContent = `${it.size}`; sync(); };
  const step = (d) => set({ size: Math.min(96, Math.max(6, it.size + d)) });
  const btns = [];
  const toggle = (key, on, label, ic, patch) => { const b = h('button', { class: 'tb', type: 'button', 'aria-label': label, 'aria-pressed': String(on()), onclick: () => set(patch()) }, icon(ic), h('span', null, label)); btns.push(() => b.setAttribute('aria-pressed', String(on()))); return b; };
  const sync = () => btns.forEach((f) => f());
  const aligns = ['auto', 'left', 'center', 'right'].map((a) => toggle(`a-${a}`, () => (it.align || 'auto') === a, t(`al.${a}`), ALIGN_ICON[a], () => ({ align: a })));
  const sw = COLORS.map(([c, n]) => { const b = h('button', { class: 'swatch', type: 'button', 'aria-label': t(`c.${n}`), 'aria-pressed': String(it.color === c), onclick: () => set({ color: c }) }); b.style.background = c; /* CSSOM, not a style attribute (CSP) */ btns.push(() => b.setAttribute('aria-pressed', String(it.color === c))); return b; });
  return h('div', { class: 'itbar fmt', role: 'toolbar', 'aria-label': t('e.format') },
    h('div', { class: 'fmt-row' }, h('button', { class: 'tb', type: 'button', 'aria-label': t('e.smaller'), onclick: () => step(-1) }, icon('minus'), h('span', null, t('e.smaller'))), h('span', { class: 'fmt-val', dir: 'ltr' }, size, ' pt'), h('button', { class: 'tb', type: 'button', 'aria-label': t('e.bigger'), onclick: () => step(1) }, icon('plus'), h('span', null, t('e.bigger'))),
      toggle('bold', () => !!it.bold, t('e.bold'), 'bold', () => ({ bold: !it.bold })), toggle('italic', () => !!it.italic, t('e.italic'), 'italic', () => ({ italic: !it.italic })), toggle('underline', () => !!it.underline, t('w.underline'), 'underline', () => ({ underline: !it.underline })), toggle('strike', () => !!it.strike, t('w.strike'), 'strike', () => ({ strike: !it.strike }))),
    h('div', { class: 'fmt-row', role: 'group', 'aria-label': t('e.font') }, ...[['sans', 'e.fSans'], ['serif', 'e.fSerif'], ['mono', 'e.fMono']].map(([f, k]) => toggle(`f-${f}`, () => (it.font || 'sans') === f, t(k), 'text', () => ({ font: f === 'sans' ? undefined : f })))),
    h('div', { class: 'fmt-row' }, ...aligns), h('div', { class: 'fmt-row' }, ...sw, it.w > 0 && h('button', { class: 'tb', type: 'button', onclick: () => set({ w: 0 }) }, h('span', null, t('e.fitWidth')))),
    h('div', { class: 'fmt-row', role: 'group', 'aria-label': t('w.highlight') }, ...HLS.map(([c, n]) => { const b = h('button', { class: 'swatch', type: 'button', 'aria-label': `${t('w.highlight')}: ${t(`c.${n}`)}`, 'aria-pressed': String(it.bg === c), onclick: () => set({ bg: c }) }); b.style.background = c; btns.push(() => b.setAttribute('aria-pressed', String(it.bg === c))); return b; }), h('button', { class: 'tb', type: 'button', onclick: () => set({ bg: undefined }) }, h('span', null, t('w.noHighlight')))),
    h('button', { class: 'btn btn-primary', type: 'button', onclick: done }, icon('check'), t('e.done')));
}
