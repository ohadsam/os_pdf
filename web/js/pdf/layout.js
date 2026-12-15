// Pure text layout for conversions: wrap styled paragraphs into lines/pages using a measure function. No DOM, no pdf-lib.
// A "block" is { type:'p', runs:[{text,bold,italic,size}], align:'start'|'center'|'end'|'justify', rtl, bullet, space } or { type:'img', ... } or { type:'table', rows }.
/** Split runs into words keeping style; returns [{text,run}] tokens (spaces are their own tokens). */
export function tokenize(runs) {
  const out = [];
  for (const r of runs) for (const part of String(r.text).split(/(\s+)/)) if (part) out.push({ text: part, bold: !!r.bold, italic: !!r.italic, size: r.size, color: r.color, ...(r.underline ? { underline: true } : {}), ...(r.strike ? { strike: true } : {}), ...(r.hl ? { hl: r.hl } : {}), ...(r.code ? { code: true } : {}) });
  return out;
}
/** Greedy line breaking. measure(text, tok) -> width in points. Returns lines: [{toks, width}]. Very long words are split. */
export function wrap(tokens, maxWidth, measure) {
  const lines = []; let cur = [], w = 0;
  const flush = () => { while (cur.length && /^\s+$/.test(cur[cur.length - 1].text)) { w -= cur.pop().w; } lines.push({ toks: cur, width: Math.max(0, w) }); cur = []; w = 0; };
  for (let tok of tokens) {
    if (tok.text === '\n') { flush(); continue; }
    let tw = measure(tok.text, tok); const space = /^\s+$/.test(tok.text);
    if (space && !cur.length) continue;
    while (!space && tw > maxWidth) { // split an over-long word
      let n = tok.text.length; while (n > 1 && measure(tok.text.slice(0, n), tok) > maxWidth) n--;
      if (cur.length) flush();
      cur.push({ ...tok, text: tok.text.slice(0, n), w: measure(tok.text.slice(0, n), tok) }); w = cur[0].w; flush();
      tok = { ...tok, text: tok.text.slice(n) }; tw = measure(tok.text, tok); if (!tok.text) break;
    }
    if (!tok.text) continue;
    if (w + tw > maxWidth && cur.length && !space) flush();
    cur.push({ ...tok, w: tw }); w += tw;
  }
  if (cur.length || !lines.length) flush();
  return lines;
}
/** Place lines on pages of height H with top/bottom margins; returns [[{line, y}]] where y is the baseline distance from the page top. */
export function paginate(items, pageH, top, bottom) {
  const pages = [[]]; let y = top;
  for (const it of items) {
    if (it.breakBefore && pages[pages.length - 1].length) { pages.push([]); y = top; }
    if (y + it.h > pageH - bottom && pages[pages.length - 1].length) { pages.push([]); y = top; }
    pages[pages.length - 1].push({ ...it, y: y + it.ascent }); y += it.h;
  }
  return pages;
}
