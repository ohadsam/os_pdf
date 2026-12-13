// Bottom sheet / dialog helper: focus trap, Esc + scrim close, restores focus. openSheet(content, {label}) -> {close}. UI only.
import { h, $ } from '../util.js';
export function openSheet(build, { label = '' } = {}) {
  const host = $('#sheets'), prev = document.activeElement;
  const scrim = h('div', { class: 'scrim', role: 'presentation' }), box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': label, tabindex: '-1' });
  const close = () => { scrim.remove(); document.removeEventListener('keydown', onKey, true); prev?.focus?.(); };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...box.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return; const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
  const kids = build(close, box); box.append(...[kids].flat().filter(Boolean)); scrim.append(box); host.append(scrim);
  document.addEventListener('keydown', onKey, true); (box.querySelector('[autofocus]') || box).focus();
  return { close, box };
}
/** Confirm dialog -> Promise<boolean>. */
export function confirmSheet({ title, text, ok, cancel, danger = false }) {
  return new Promise((res) => { let done = false; const fin = (v, close) => { if (done) return; done = true; close(); res(v); };
    const s = openSheet((close) => [h('h2', null, title), text && h('p', { class: 'muted' }, text), h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => fin(false, close) }, cancel), h('button', { class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, type: 'button', autofocus: true, onclick: () => fin(true, close) }, ok))], { label: title });
    new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); if (!done) { done = true; res(false); } } }).observe(document.body, { childList: true, subtree: true });
  });
}
/** Ask for a line of text -> Promise<string|null>. */
export function promptSheet({ title, label, value = '', type = 'text', ok, cancel }) {
  return new Promise((res) => { let done = false; const fin = (v, close) => { if (done) return; done = true; close(); res(v); };
    const s = openSheet((close) => { const inp = h('input', { type, value, autofocus: true, id: 'prompt-in', autocomplete: 'off' });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') fin(inp.value, close); });
      return [h('h2', null, title), h('label', { class: 'f', for: 'prompt-in' }, label, inp), h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => fin(null, close) }, cancel), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => fin(inp.value, close) }, ok))]; }, { label: title });
    new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); if (!done) { done = true; res(null); } } }).observe(document.body, { childList: true, subtree: true });
  });
}
