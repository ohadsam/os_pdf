// Toolbar drop-down menus: a button that opens a small panel of tools (one open at a time; Esc, a tap outside or choosing a tool closes it; focus returns to the button). UI only.
import { h } from '../util.js';
import { icon } from '../icons.js';
let openOne = null;
const closeAll = () => { if (openOne) { openOne(); openOne = null; } };
document.addEventListener('pointerdown', (e) => { if (openOne && !e.target.closest?.('.dd')) closeAll(); }, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openOne) { e.stopPropagation(); closeAll(); } }, true);
/** Keeps the panel inside the screen (it is anchored to its button, which can sit near either edge). */
const fit = (panel) => { panel.style.translate = ''; const r = panel.getBoundingClientRect(), vw = document.documentElement.clientWidth; const dx = r.right > vw - 8 ? vw - 8 - r.right : r.left < 8 ? 8 - r.left : 0; if (dx) panel.style.translate = `${dx}px 0`; };
/** @param {string} label @param {string} ic icon name @param {Node[]} tools buttons shown in the panel (clicking one closes the panel) @returns {HTMLElement} */
export function dropdown(label, ic, tools) {
  const panel = h('div', { class: 'dd-panel', role: 'group', 'aria-label': label, hidden: true }, ...tools), btn = h('button', { class: 'tb sm dd-btn', type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-label': label, title: label }, icon(ic), h('span', { class: 'dd-l' }, label), icon('more'));
  const close = () => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); }, wrap = h('div', { class: 'dd' }, btn, panel);
  btn.addEventListener('click', () => { const was = !panel.hidden; closeAll(); if (was) return; panel.hidden = false; btn.setAttribute('aria-expanded', 'true'); fit(panel); openOne = close; panel.querySelector('button')?.focus(); });
  panel.addEventListener('click', (e) => { if (e.target.closest('button')) { close(); openOne = null; } });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); openOne = null; btn.focus(); } });
  return wrap;
}

const FOLD = 'pdfos.tbfold';
/** Adds an expand / collapse button to a toolbar with many tools: collapsed, only the tools marked .keep (the first one, and any .on primary) and the button stay. The choice is remembered. */
export function foldable(bar, label, keepLast = false) {
  const kids = [...bar.children]; kids[0]?.classList.add('keep'); kids.forEach((k) => { if (k.classList.contains('on')) k.classList.add('keep'); }); if (keepLast) kids[kids.length - 1]?.classList.add('keep');
  let folded = false; try { folded = localStorage.getItem(FOLD) === '1'; } catch { /* private mode */ }
  const b = h('button', { class: 'tb sm tb-fold keep', type: 'button', onclick: () => set(!folded) });
  const set = (v) => { folded = v; bar.classList.toggle('folded', v); b.setAttribute('aria-expanded', String(!v)); b.setAttribute('aria-label', label[v ? 1 : 0]); b.title = label[v ? 1 : 0]; while (b.firstChild) b.firstChild.remove(); b.append(icon(v ? 'expand' : 'minus')); try { localStorage.setItem(FOLD, v ? '1' : '0'); } catch { /* ignore */ } };
  bar.children[0] ? bar.children[0].after(b) : bar.append(b); set(folded); return bar;
}
