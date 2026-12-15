// Renders parseMd() blocks as DOM for the on-screen preview (text nodes only, no raw-HTML sinks). Mirrors what the PDF will contain.
import { h } from '../util.js';
import { t } from '../i18n.js';
const runEl = (r) => {
  let n = document.createTextNode(r.text); for (const [flag, tag] of [['code', 'code'], ['bold', 'strong'], ['italic', 'em'], ['strike', 's'], ['underline', 'u']]) if (r[flag]) { const e = document.createElement(tag); e.append(n); n = e; }
  if (r.color || r.hl || r.size) { const e = document.createElement('span'); if (r.color) e.style.color = `#${r.color}`; if (r.hl) { e.style.backgroundColor = `#${r.hl}`; if (!r.color) e.style.color = '#111'; } if (r.size) e.style.fontSize = `${r.size / 11}em`; e.append(n); n = e; } // CSSOM only (CSP forbids style attributes)
  return n;
};
const TEXT_ALIGN = { center: 'center', justify: 'justify', end: 'end' };
export function renderMd(blocks) {
  const root = h('div', { class: 'md' }); let list = null;
  for (const b of blocks) {
    if (b.list) { if (!list) { list = h('div', { class: 'md-list' }); root.append(list); } } else list = null;
    if (b.type === 'p') {
      const e = h(b.level ? `h${Math.min(6, b.level + 1)}` : b.code ? 'pre' : 'p', { dir: 'auto', class: `${b.quote ? 'md-q' : ''}${b.bullet ? ' md-b' : ''}` }); e.append(...b.runs.map(runEl)); if (b.indent) e.style.marginInlineStart = `${b.indent}px`; if (TEXT_ALIGN[b.align]) e.style.textAlign = TEXT_ALIGN[b.align]; (b.list ? list : root).append(e);
    } else if (b.type === 'img') { const im = h('img', { class: 'md-img', alt: b.alt || '', src: URL.createObjectURL(new Blob([b.data], { type: b.mime })) }); const free = () => URL.revokeObjectURL(im.src); im.addEventListener('load', free, { once: true }); im.addEventListener('error', free, { once: true }); root.append(im); }
    else if (b.type === 'hr') root.append(h('hr'));
    else if (b.type === 'pb') root.append(h('hr', { class: 'md-pb', 'aria-label': t('w.pagebreak') }));
    else if (b.type === 'table') { const t = h('table', { class: 'md-table' }); b.rows.forEach((row, ri) => { const tr = h('tr'); row.forEach((c) => { const cell = h(ri ? 'td' : 'th', { dir: 'auto' }); c[0]?.runs.forEach((r) => cell.append(runEl(r))); tr.append(cell); }); t.append(tr); }); root.append(h('div', { class: 'md-scroll' }, t)); }
  }
  return root;
}
