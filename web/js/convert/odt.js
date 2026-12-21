// Pure: .odt (OpenDocument text, content.xml already unzipped) -> paragraphs. Headings, paragraphs, lists (bullet), tables (cells joined by a tab), spaces, tabs, line breaks.
import { parseXml, kids, kid } from './xml.js';
const inline = (el) => { let s = ''; for (const k of el.kids) { if (typeof k === 'string') s += k; else if (k.name === 's') s += ' '.repeat(Math.min(50, +k.attrs.c || 1)); else if (k.name === 'tab') s += '\t'; else if (k.name === 'line-break') s += '\n'; else if (k.name === 'note' || k.name === 'annotation') continue; else s += inline(k); } return s; };
export function odtToParagraphs(xml) {
  const root = parseXml(xml), body = kid(kid(root, 'body'), 'text'); if (!body) throw new Error('broken');
  const out = [], add = (s) => { for (const l of String(s).split('\n')) out.push(l.replace(/\s+$/, '')); out.push(''); };
  const walk = (el, bullet) => { for (const k of kids(el)) {
    if (k.name === 'h' || k.name === 'p') { const s = inline(k); if (s.trim()) add(`${bullet ? '• ' : ''}${s}`); }
    else if (k.name === 'list' || k.name === 'list-item' || k.name === 'list-header') walk(k, true);
    else if (k.name === 'table') { for (const r of kids(k).filter((x) => x.name === 'table-row' || x.name === 'table-header-rows' || x.name === 'table-rows').flatMap((x) => (x.name === 'table-row' ? [x] : kids(x, 'table-row')))) out.push(kids(r, 'table-cell').map((c) => inline(c).replace(/\s+/g, ' ').trim()).join('\t')); out.push(''); }
    else if (k.name === 'section') walk(k, bullet); } };
  walk(body, false); while (out.length && !out[out.length - 1]) out.pop(); if (!out.length) throw new Error('broken');
  // keep one blank line between paragraphs, but never leading blanks
  return out.filter((l, i) => l || (i && out[i - 1]));
}
