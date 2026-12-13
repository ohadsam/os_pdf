// HTML <-> PDF helpers. Reading: the page is parsed with DOMParser into an INERT document (scripts never run, nothing is fetched), then only text structure, tables and inline
// data: pictures are kept - every other tag/attribute/URL is dropped. Writing: a standalone, script-free, locked-down HTML file. Pure apart from DOMParser.
import { isRtlText } from '../pdf/bidi.js';
const SKIP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT', 'TEMPLATE', 'HEAD', 'SVG', 'CANVAS', 'VIDEO', 'AUDIO', 'FORM', 'INPUT', 'SELECT', 'BUTTON', 'TEXTAREA']);
const HEAD = { H1: 20, H2: 17, H3: 14.5, H4: 13, H5: 12, H6: 12 }, BLOCK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'NAV', 'FIGURE', 'FIGCAPTION', 'BLOCKQUOTE', 'PRE', 'ADDRESS', 'UL', 'OL', 'LI', 'TABLE', 'TR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HR', 'DL', 'DT', 'DD']);
const DATA_IMG = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/, MAX_NODES = 60000, MAX_IMG = 4e6;
const b64 = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
/** @param {string} src HTML text @returns {object[]} blocks for blocksToPdf (paragraphs, bullets, tables, pictures) */
export function htmlToBlocks(src, parser = new DOMParser()) {
  // styles are never used, and parsing them under our strict CSP raises violations in some browsers: remove them before parsing
  const clean = String(src).slice(0, 8e6).replace(/<style\b[\s\S]*?<\/style\s*>/gi, '').replace(/\sstyle\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  const doc = parser.parseFromString(clean, 'text/html'), blocks = []; let nodes = 0;
  const paraOf = (runs, extra = {}) => { const text = runs.map((r) => r.text).join(''); return { type: 'p', runs, align: 'start', rtl: isRtlText(text.trim()), size: extra.size || 11, space: 4, ...extra }; };
  // inline content of an element -> runs; <br> becomes a newline inside one run
  const inline = (el, st, out, pre) => {
    for (const n of el.childNodes) {
      if (++nodes > MAX_NODES) return;
      if (n.nodeType === 3) { let s = n.nodeValue; if (!pre) s = s.replace(/[\s ]+/g, ' '); if (s) out.push({ text: s, bold: st.bold, italic: st.italic, size: st.size }); }
      else if (n.nodeType === 1 && !SKIP.has(n.tagName.toUpperCase())) {
        const tag = n.tagName.toUpperCase(); if (tag === 'BR') { out.push({ text: '\n', size: st.size }); continue; }
        if (BLOCK.has(tag)) continue; // nested blocks are visited by walk()
        inline(n, { ...st, bold: st.bold || tag === 'B' || tag === 'STRONG' || tag === 'TH', italic: st.italic || tag === 'I' || tag === 'EM' }, out, pre);
      }
    }
  };
  const flush = (el, extra = {}, st = {}, pre = false) => {
    const runs = []; inline(el, { size: extra.size, bold: !!extra.bold, italic: false, ...st }, runs, pre);
    if (!pre) { if (runs.length) { runs[0].text = runs[0].text.replace(/^\s+/, ''); runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/\s+$/, ''); } }
    const clean = runs.filter((r) => r.text); if (clean.some((r) => r.text.trim())) return paraOf(clean, extra); return null;
  };
  const image = (n) => { const m = DATA_IMG.exec((n.getAttribute('src') || '').trim()); if (!m || m[2].length > MAX_IMG * 1.4) return null; try { return { type: 'img', mime: `image/${m[1]}`, data: b64(m[2]) }; } catch { return null; } };
  const walk = (el, ctx) => {
    for (const n of el.children) {
      if (++nodes > MAX_NODES) return; const tag = n.tagName.toUpperCase(); if (SKIP.has(tag)) continue;
      if (tag === 'IMG') { const b = image(n); if (b) blocks.push(b); continue; }
      if (tag === 'TABLE') { const rows = []; for (const tr of n.querySelectorAll('tr')) { const cells = []; for (const c of tr.children) { if (!/^(TD|TH)$/i.test(c.tagName)) continue; const p = flush(c, { size: 10, bold: /^TH$/i.test(c.tagName) }); cells.push(p ? [p] : []); } if (cells.length) rows.push(cells); } if (rows.length) blocks.push({ type: 'table', rows }); continue; }
      if (HEAD[tag]) { const p = flush(n, { size: HEAD[tag], bold: true, space: 8 }); if (p) blocks.push(p); continue; }
      if (tag === 'UL' || tag === 'OL') { let i = 0; for (const li of n.children) { if (li.tagName.toUpperCase() !== 'LI') continue; i++; const p = flush(li, { bullet: tag === 'UL' }); if (p) { if (tag === 'OL') { p.runs.unshift({ text: `${i}. `, size: 11 }); p.bullet = false; } blocks.push(p); } walk(li, ctx); } continue; }
      if (tag === 'PRE') { const p = flush(n, {}, {}, true); if (p) blocks.push(p); continue; }
      if (tag === 'HR') { continue; }
      if (BLOCK.has(tag)) { const hasBlockKid = [...n.children].some((k) => BLOCK.has(k.tagName.toUpperCase()) || /^(IMG|TABLE)$/i.test(k.tagName)); if (!hasBlockKid) { const p = flush(n, {}, { bold: tag === 'DT' }); if (p) blocks.push(p); } else { const loose = flushLoose(n); if (loose) blocks.push(loose); walk(n, ctx); } continue; }
      // unknown inline-level element directly under a block: its text goes with the parent
    }
  };
  const flushLoose = (el) => { const runs = []; for (const n of el.childNodes) { if (n.nodeType === 3 && n.nodeValue.trim()) runs.push({ text: n.nodeValue.replace(/\s+/g, ' ').trim(), size: 11 }); } return runs.length ? paraOf(runs) : null; };
  const body = doc.body; if (!body) return blocks; const lead = flushLoose(body); if (lead) blocks.push(lead);
  if (![...body.children].some((k) => BLOCK.has(k.tagName.toUpperCase()) || /^(IMG|TABLE)$/i.test(k.tagName))) { const p = flush(body); if (p && !lead) blocks.push(p); } else walk(body, {});
  return blocks;
}
const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** pages = [[{text, rtl}]] (groupParagraphs) -> a complete standalone HTML document: no script, no remote content, locked down by its own CSP. */
export function buildHtml(pages, title = 'document', lang = 'he') {
  const dir = pages.flat().filter((p) => p.rtl).length >= pages.flat().filter((p) => !p.rtl).length ? 'rtl' : 'ltr';
  const body = pages.map((paras, i) => `<section aria-label="${i + 1}">\n${paras.map((p) => `<p dir="${p.rtl ? 'rtl' : 'ltr'}">${esc(p.text)}</p>`).join('\n')}\n</section>`).join('\n<hr>\n');
  return `<!doctype html>\n<html lang="${esc(lang)}" dir="${dir}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">\n<title>${esc(title)}</title>\n<style>body{font-family:system-ui,Arial,"Noto Sans Hebrew",sans-serif;line-height:1.6;max-width:46rem;margin:1.5rem auto;padding:0 1rem;color:#1d1b1a}p{margin:.6em 0}hr{border:0;border-top:1px solid #ccc;margin:1.5rem 0}</style>\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
}
