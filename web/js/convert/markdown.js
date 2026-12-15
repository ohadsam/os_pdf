// Markdown <-> blocks (pure, no DOM). parseMd(src, images) -> blocks for blocksToPdf AND for the on-screen preview (one source of truth).
// Safe by construction: raw HTML is shown as text, links are printed (never opened or fetched), pictures only from `data:` PNG/JPEG or from the draft's own `img:ID` table.
import { isRtlText } from '../pdf/bidi.js';
const STYLE = /^\{(color|hl|size):(#[0-9a-fA-F]{6}|\d{1,2})\|/, H = [22, 18, 15, 13, 12, 11], DATA = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/, MAX_IMG = 6e6;
const LINK = /\[([^\]]{0,2000})\]\(([^)\s]{0,2000})(?:\s+"[^"]{0,500}")?\)/y; // sticky: no copy of the rest of the text per '[' (a line of 2 MB of brackets would freeze the page)
const b64 = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
/** Inline text -> runs [{text,bold,italic,code}]. Supports **b** __b__ *i* _i_ `code` ~~x~~ [text](url) and \escapes. */
export function inline(src, base = {}) {
  const runs = []; let buf = '', st = { ...base }, closeAt = src.indexOf(']'), m;
  const push = () => { if (buf) { runs.push({ text: buf, ...(st.bold ? { bold: true } : {}), ...(st.italic ? { italic: true } : {}), ...(st.code ? { code: true } : {}), ...(st.strike ? { strike: true } : {}), ...(st.underline ? { underline: true } : {}), ...(st.hl ? { hl: st.hl } : {}), ...(st.color ? { color: st.color } : {}), ...(st.size ? { size: st.size } : {}) }); buf = ''; } };
  for (let i = 0; i < src.length; i++) {
    const c = src[i], two = src.slice(i, i + 2);
    if (c === '\\' && i + 1 < src.length && /[\\`*_{}[\]()#+\-.!~>|=]/.test(src[i + 1])) { buf += src[++i]; continue; }
    if (st.code) { if (c === '`') { push(); st = { ...st, code: false }; } else buf += c; continue; }
    if (c === '`' && src.indexOf('`', i + 1) > i) { push(); st = { ...st, code: true }; continue; }
    if (two === '**' || two === '__') { push(); st = { ...st, bold: !st.bold }; i++; continue; }
    if (two === '++' && (st.underline || (src[i + 2] && src[i + 2] !== ' ' && src.indexOf('++', i + 2) > i))) { push(); st = { ...st, underline: !st.underline }; i++; continue; }
    if (two === '==' && (st.hl || (src[i + 2] && src[i + 2] !== ' ' && src.indexOf('==', i + 2) > i))) { push(); st = { ...st, hl: st.hl ? false : 'ffe45c' }; i++; continue; }
    if (c === '{' && (m = STYLE.exec(src.slice(i, i + 24)))) { // {color:#rrggbb|text}  {size:18|text}  {hl:#rrggbb|text}
      let depth = 1, j = i + m[0].length; while (j < src.length && depth) { if (src[j] === '\\') j++; else if (src[j] === '{') depth++; else if (src[j] === '}') depth--; j++; }
      if (!depth) { const inner = src.slice(i + m[0].length, j - 1), v = m[2], next = { ...st }; if (m[1] === 'size') next.size = Math.min(72, Math.max(6, +v)); else if (m[1] === 'hl') next.hl = v.slice(1).toLowerCase(); else next.color = v.slice(1).toLowerCase(); push(); runs.push(...inline(inner, next)); i = j - 1; continue; }
    }
    if (two === '~~') { push(); st = { ...st, strike: !st.strike }; i++; continue; }
    if ((c === '*' || (c === '_' && !/\w/.test(src[i - 1] || ' ') && src[i + 1] !== ' ')) && src[i + 1] !== ' ') { push(); st = { ...st, italic: !st.italic }; continue; }
    if (c === '[' && closeAt >= 0) { if (closeAt < i) closeAt = src.indexOf(']', i); LINK.lastIndex = i; const m = closeAt >= 0 && closeAt - i <= 2000 ? LINK.exec(src) : null; if (m) { buf += m[1] + (/^https?:\/\//i.test(m[2]) && m[1] !== m[2] ? ` (${m[2]})` : ''); i += m[0].length - 1; continue; } }
    buf += c;
  }
  push(); return runs.length ? runs : [];
}
const para = (text, o = {}) => { const runs = inline(text, o.base || {}), plain = runs.map((r) => r.text).join(''); return { type: 'p', runs: runs.map((r) => ({ ...r, size: r.size || o.size || 11 })), align: 'start', rtl: isRtlText(plain.trim()), size: o.size || 11, space: o.space ?? 5, ...o.extra }; };
const imageBlock = (alt, src, images) => {
  let url = src; const m = /^img:([A-Za-z0-9_-]{1,24})$/.exec(src); if (m) url = images?.[m[1]] || '';
  const d = DATA.exec(String(url).trim()); if (!d || d[2].length > MAX_IMG * 1.4) return para(alt ? `[${alt}]` : '');
  try { return { type: 'img', mime: `image/${d[1]}`, data: b64(d[2]), alt }; } catch { return para(alt ? `[${alt}]` : ''); }
};
/** `right`/`left` are what the person sees, so they flip for right-to-left text. */
function setAlign(b, a) { if (!b || b.type !== 'p' || !a) return; b.align = a === 'center' ? 'center' : a === 'justify' ? 'justify' : (a === 'right') === !!b.rtl ? 'start' : 'end'; }
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
/** @param {string} src markdown @param {Record<string,string>} [images] id -> data URL @returns {object[]} */
export function parseMd(src, images = {}) {
  const lines = String(src ?? '').replace(/\r\n?/g, '\n').slice(0, 2e6).split('\n'), out = []; let i = 0, buf = [], bufAlign = null;
  const flush = () => { if (buf.length) { const text = buf.join(' ').trim(); if (text) { out.push(para(text)); setAlign(out[out.length - 1], bufAlign); } buf = []; bufAlign = null; } };
  let applyFrom = -1, applyAlign = null; const settle = () => { if (applyFrom >= 0) for (let k = applyFrom; k < out.length; k++) setAlign(out[k], applyAlign); applyFrom = -1; };
  while (i < lines.length) {
    settle(); let line = lines[i], align = null; const am = /^\{(left|center|right|justify)\}\s?/.exec(line); if (am) { align = am[1]; line = line.slice(am[0].length); if (!line.trim()) { flush(); bufAlign = align; i++; continue; } } // {center} text: one line's alignment
    if (/^\s*\{pagebreak\}\s*$/.test(line)) { flush(); out.push({ type: 'pb' }); i++; continue; }
    if (align) { if (!buf.length) bufAlign = align; applyFrom = out.length; applyAlign = align; } // text collects into a paragraph (bufAlign); other blocks are aligned when the next line starts
    if (/^\s*```/.test(line)) { flush(); i++; while (i < lines.length && !/^\s*```/.test(lines[i])) { out.push({ type: 'p', runs: [{ text: lines[i] || ' ', size: 10, code: true }], align: 'start', rtl: false, size: 10, space: 0, code: true }); i++; } i++; out.push({ type: 'gap' }); continue; }
    if (!line.trim()) { flush(); i++; continue; }
    let m;
    if ((m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line))) { flush(); out.push(para(m[2], { size: H[m[1].length - 1], space: 8, base: { bold: true }, extra: { level: m[1].length } })); i++; continue; }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); out.push({ type: 'hr' }); i++; continue; }
    if ((m = /^\s*!\[([^\]]*)\]\(([^)\s]+)[^)]*\)\s*$/.exec(line))) { flush(); out.push(imageBlock(m[1], m[2], images)); i++; continue; }
    if (/^\s*>/.test(line)) { flush(); const q = []; while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, '')); const t = q.join(' ').trim(); if (t) out.push(para(t, { base: { italic: true }, extra: { quote: true, indent: 14 } })); continue; }
    if ((m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line))) {
      flush(); const level = Math.min(4, Math.floor(m[1].replace(/\t/g, '  ').length / 2)), ordered = /\d/.test(m[2]); let text = m[3], task = '';
      const tk = /^\[( |x|X)\]\s+(.*)$/.exec(text); if (tk) { task = tk[1] === ' ' ? '[ ] ' : '[x] '; text = tk[2]; }
      const p = para(text, { space: 2, extra: { indent: level * 16, list: true } });
      if (ordered) { p.runs.unshift({ text: `${m[2]} `, size: 11 }); p.indent = (p.indent || 0) + 16; } else p.bullet = !task; if (task) p.runs.unshift({ text: task, size: 11 });
      out.push(p); i++; continue;
    }
    if (/\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1])) {
      flush(); const rows = [cells(line)]; i += 2; while (i < lines.length && /\|/.test(lines[i]) && lines[i].trim()) rows.push(cells(lines[i++]));
      out.push({ type: 'table', rows: rows.map((r, ri) => r.map((c) => [para(c, { size: 10, space: 0, base: ri === 0 ? { bold: true } : {} })])) }); continue;
    }
    if (/\s{2,}$|\\$/.test(line)) { buf.push(line.replace(/(\s{2,}|\\)$/, '') + '\n'); } else buf.push(line.trim()); i++;
  }
  flush(); settle(); return out;
}
/** Plain-text paragraphs (from a PDF) -> Markdown: bigger text becomes headings, bullet glyphs become list items. */
export function paragraphsToMd(pages) {
  const hs = pages.flat().map((p) => p.h).filter(Boolean).sort((a, b) => a - b), med = hs.length ? hs[Math.floor(hs.length / 2)] : 10, esc = (s) => s.replace(/([\\`*_{}[\]#|])/g, '\\$1');
  return pages.map((paras) => paras.map((p) => {
    const t = p.text.trim(); if (!t) return '';
    if (p.h > med * 1.5 && t.length < 120) return `# ${esc(t)}`; if (p.h > med * 1.2 && t.length < 120) return `## ${esc(t)}`;
    const b = /^[•◦▪‣·\-–]\s+(.*)$/.exec(t); return b ? `- ${esc(b[1])}` : esc(t);
  }).filter(Boolean).join('\n\n')).filter(Boolean).join('\n\n---\n\n') + '\n';
}

const mdEsc = (x) => x.replace(/[\\`*_{}[\]#+=~|>]/g, '\\$&');
const hexOk = (c) => (/^[0-9a-f]{6}$/i.test(c || '') && c.toLowerCase() !== '000000' ? c.toLowerCase() : '');
/** One run -> Markdown with this writer's markers (spaces stay outside the markers so they still work). */
function runMd(r, base) {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(String(r.text ?? '')); if (!m[2]) return String(r.text ?? '').replace(/\n/g, ' '); let x = mdEsc(m[2]);
  if (r.code) x = `\`${m[2]}\``;
  if (r.bold && !base.bold) x = `**${x}**`; if (r.italic) x = `*${x}*`; if (r.strike) x = `~~${x}~~`; if (r.underline) x = `++${x}++`; if (r.hl) x = `{hl:#${r.hl}|${x}}`;
  const c = hexOk(r.color); if (c) x = `{color:#${c}|${x}}`; if (r.size && Math.abs(r.size - (base.size || 11)) >= 2 && r.size >= 6 && r.size <= 72 && !base.heading) x = `{size:${Math.round(r.size)}|${x}}`;
  return m[1] + x + m[3];
}
/** Blocks from the Word reader (or parseMd) -> Markdown for the writer, so an existing document can be edited with the toolbar. Pictures are left out (counted in `lost`). */
export function blocksToMd(blocks) {
  const out = []; let lost = 0;
  for (const b of blocks) {
    if (b.type === 'img') { lost++; continue; } if (b.type === 'hr') { out.push('---'); continue; } if (b.type === 'pb') { out.push('{pagebreak}'); continue; }
    if (b.type === 'table') { const rows = b.rows.map((r) => r.map((c) => c.map((p) => (p.runs || []).map((x) => mdEsc(String(x.text ?? '').replace(/\n/g, ' '))).join('')).join(' ').replace(/\|/g, '\\|').trim())); if (!rows.length) continue; const w = Math.max(...rows.map((r) => r.length)), pad = (r) => Array.from({ length: w }, (_, i) => r[i] ?? ''); out.push([`| ${pad(rows[0]).join(' | ')} |`, `| ${Array(w).fill('---').join(' | ')} |`, ...rows.slice(1).map((r) => `| ${pad(r).join(' | ')} |`)].join('\n')); continue; }
    if (b.type !== 'p') continue;
    const runs = b.runs || [], plain = runs.map((r) => r.text).join(''); if (b.breakBefore) out.push('{pagebreak}'); if (!plain.trim()) continue;
    const size = b.size || 11, boldAll = runs.every((r) => r.bold || !String(r.text).trim()), head = boldAll && size >= 14 && plain.length < 200 ? (size >= 20 ? 1 : size >= 16 ? 2 : 3) : 0;
    const base = { size, bold: head > 0, heading: head > 0 }, body = runs.map((r) => runMd(r, base)).join('').replace(/\s+$/, '');
    const al = b.align === 'center' ? '{center} ' : b.align === 'justify' ? '{justify} ' : b.align === 'end' ? (b.rtl ? '{left} ' : '{right} ') : '';
    out.push(`${al}${head ? `${'#'.repeat(head)} ` : b.bullet ? '- ' : ''}${body.replace(/^(\d+)([.)]) /, '$1\\$2 ').replace(/^([-*+]) /, '\\$1 ')}`);
  }
  return { md: `${out.join('\n\n')}\n`, lost };
}
