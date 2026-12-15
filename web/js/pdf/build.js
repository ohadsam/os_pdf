// Writes PDFs with pdf-lib: images -> PDF, blocks (docx/doc/txt) -> PDF, tables (csv/xls/xlsx) -> PDF, and flattened copies. Text uses an embedded Hebrew+Latin font.
import { loadPdfLib, loadFontkit, fontBytes } from './vendor.js';
import { tokenize, wrap, paginate } from './layout.js';
import { visualTokens, toVisual, isRtlText } from './bidi.js';
import { layoutText } from './textlayout.js';
export const A4 = { w: 595.28, h: 841.89 };
async function newDoc(italic = false) {
  const { PDFDocument } = await loadPdfLib(); const doc = await PDFDocument.create(); doc.registerFontkit(await loadFontkit());
  const regular = await doc.embedFont(await fontBytes(false), { subset: true }), bold = await doc.embedFont(await fontBytes(true), { subset: true });
  doc.setProducer('pdfOS'); doc.setCreator('pdfOS');
  const fonts = { regular, bold }; if (italic) { fonts.italic = await doc.embedFont(await fontBytes(false, true), { subset: true }); fonts.boldItalic = await doc.embedFont(await fontBytes(true, true), { subset: true }); }
  return { doc, fonts };
}
const hex = (c) => (/^[0-9a-f]{6}$/i.test(c || '') ? [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) : [0, 0, 0]);
/** Images (Blob/bytes of PNG/JPEG, or {bytes,type}) -> one PDF page per image, fitted to A4 (keeping orientation). */
export async function imagesToPdf(images, { fit = true } = {}) {
  const { PDFDocument } = await loadPdfLib(); const doc = await PDFDocument.create(); doc.setProducer('pdfOS');
  for (const im of images) {
    const bytes = im.bytes, img = im.type === 'image/png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    const land = img.width > img.height, pg = im.page, W = pg ? pg[0] : fit ? (land ? A4.h : A4.w) : img.width, H = pg ? pg[1] : fit ? (land ? A4.w : A4.h) : img.height, m = fit && !pg ? 18 : 0;
    const s = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height, pg ? 99 : fit ? 4 : 1), w = img.width * s, h = img.height * s;
    doc.addPage([W, H]).drawImage(img, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h });
  }
  return doc.save();
}
/** Pages made of already-rendered images (flattened copy): [{bytes(jpeg), w, h}] in points. */
export async function flattenToPdf(pages) {
  const { PDFDocument } = await loadPdfLib(); const doc = await PDFDocument.create(); doc.setProducer('pdfOS (safe copy)');
  for (const p of pages) { const img = await doc.embedJpg(p.bytes); doc.addPage([p.w, p.h]).drawImage(img, { x: 0, y: 0, width: p.w, height: p.h }); }
  return doc.save();
}
/** Blocks -> PDF. Text only draws what the font has; unknown glyphs are replaced by '?'. */
const usesItalic = (blocks) => blocks.some((b) => (b.type === 'p' && b.runs?.some((r) => r.italic)) || (b.type === 'table' && b.rows?.some((r) => r.some((c) => c.some((p) => p.runs?.some((x) => x.italic))))));
export async function blocksToPdf(blocks, { margin = 56 } = {}) {
  const { PDFDocument } = await loadPdfLib(); const { doc, fonts } = await newDoc(usesItalic(blocks)); void PDFDocument;
  const fontOf = (t) => (t.bold ? (t.italic && fonts.boldItalic) || fonts.bold : (t.italic && fonts.italic) || fonts.regular), usable = A4.w - 2 * margin;
  const measure = (text, tok) => safeWidth(fontOf(tok), text, tok.size || 11);
  const items = [];
  const addPara = (b, width, x0, push) => {
    const size = b.size || 11, lh = size * 1.35, indent = (b.bullet ? 16 : 0) + (b.indent || 0);
    const runs = b.bullet ? [{ text: '• ', size, bold: false }, ...b.runs] : b.runs;
    const lines = wrap(tokenize(runs.map((r) => ({ ...r, size: r.size || size }))), width - indent, measure);
    lines.forEach((ln, i) => push({ kind: 'line', ln, rtl: b.rtl, align: b.align, last: i === lines.length - 1, x0: x0 + (b.rtl ? 0 : indent), width: width - indent, h: lh + (i === lines.length - 1 ? b.space ?? 4 : 0), ascent: lh * 0.8, breakBefore: i === 0 && b.breakBefore }));
  };
  const addImage = async (b, width, push) => {
    const img = b.mime === 'image/png' ? await doc.embedPng(b.data) : await doc.embedJpg(b.data);
    const s = Math.min(1, width / (b.w || img.width), 600 / (b.h || img.height)), w = (b.w || img.width) * s, h = (b.h || img.height) * s;
    push({ kind: 'img', img, w, h: h + 6, ascent: h, x0: 0, width });
  };
  for (const b of blocks) {
    if (b.type === 'p') addPara(b, usable, 0, (x) => items.push(x));
    else if (b.type === 'img') await addImage(b, usable, (x) => items.push(x));
    else if (b.type === 'hr') items.push({ kind: 'rule', h: 14, ascent: 6, x0: 0 });
    else if (b.type === 'gap') items.push({ kind: 'gap', h: 6, ascent: 0 });
    else if (b.type === 'pb') items.push({ kind: 'gap', h: 0, ascent: 0, breakBefore: true });
    else if (b.type === 'table') {
      const cols = Math.max(1, ...b.rows.map((r) => r.length)), cw = usable / cols, rtl = b.rows.some((r) => r.some((c) => c.some((p) => p.rtl)));
      for (const row of b.rows) {
        const cellItems = []; for (const cell of row) { const arr = []; for (const p of cell) { if (p.type === 'p') addPara({ ...p, size: Math.min(p.size || 11, 12) }, cw - 8, 0, (x) => arr.push(x)); else await addImage(p, cw - 8, (x) => arr.push(x)); } cellItems.push(arr); }
        const rh = Math.max(16, ...cellItems.map((a) => a.reduce((s, x) => s + x.h, 0) + 6));
        items.push({ kind: 'row', cells: cellItems, cw, rh, rtl, h: rh, ascent: 0, x0: 0 });
      }
      items.push({ kind: 'gap', h: 6, ascent: 0 });
    }
  }
  const pages = paginate(items, A4.h, margin, margin);
  for (const pg of (pages.length ? pages : [[]])) {
    const page = doc.addPage([A4.w, A4.h]);
    for (const it of pg) drawItem(page, it, margin, fonts, usable);
  }
  return doc.save();
}
function drawItem(page, it, margin, fonts, usable) {
  if (it.kind === 'line') drawLine(page, it, margin + it.x0, A4.h - it.y, fonts);
  else if (it.kind === 'rule') page.drawLine({ start: { x: margin, y: A4.h - it.y }, end: { x: margin + usable, y: A4.h - it.y }, thickness: 0.7, color: gray(0.6) });
  else if (it.kind === 'img') page.drawImage(it.img, { x: margin, y: A4.h - it.y, width: it.w, height: it.ascent });
  else if (it.kind === 'row') {
    const { cells, cw, rh, rtl } = it, top = A4.h - (it.y - 0);
    void usable; // y of a row item = its top + 0 (ascent 0)
    cells.forEach((arr, ci) => {
      const x = rtl ? margin + usable - (ci + 1) * cw : margin + ci * cw;
      page.drawRectangle({ x, y: top - rh, width: cw, height: rh, borderColor: gray(0.6), borderWidth: 0.5 });
      let yy = it.y + 3; for (const sub of arr) { if (sub.kind === 'line') drawLine(page, { ...sub, width: cw - 8 }, x + 4, A4.h - (yy + sub.ascent), fonts); else page.drawImage(sub.img, { x: x + 4, y: A4.h - yy - sub.ascent, width: sub.w, height: sub.ascent }); yy += sub.h; }
    });
  }
}
let gray = (g) => ({ type: 'RGB', red: g, green: g, blue: g });
function drawLine(page, it, x0, y, fonts) {
  const { ln, rtl, align, last, width } = it, toks = visualTokens(ln.toks, rtl), total = ln.width;
  let gap = 0, start = rtl ? x0 + width - total : x0;
  if (align === 'center') start = x0 + (width - total) / 2; else if (align === 'end') start = rtl ? x0 : x0 + width - total; else if (align === 'start') start = rtl ? x0 + width - total : x0;
  if (align === 'justify' && !last) { const sp = toks.filter((t) => /^\s+$/.test(t.text)).length; if (sp) gap = (width - total) / sp; start = x0; }
  let x = start;
  for (const t of toks) {
    const f = (t.bold ? (t.italic && fonts.boldItalic) || fonts.bold : (t.italic && fonts.italic) || fonts.regular), size = t.size || 11, s = safeText(f, t.text), w = t.w + (gap && /^\s+$/.test(t.text) ? gap : 0);
    const fill = t.hl ? hex(t.hl) : t.code ? [0.93, 0.93, 0.93] : null;
    if (fill) page.drawRectangle({ x, y: y - size * 0.22, width: w, height: size * 1.2, color: { type: 'RGB', red: fill[0], green: fill[1], blue: fill[2] } });
    const [r, g, b] = hex(t.color), col = { type: 'RGB', red: r, green: g, blue: b };
    if (/\S/.test(s)) page.drawText(s, { x, y, size, font: f, color: col });
    if (t.underline) page.drawLine({ start: { x, y: y - size * 0.12 }, end: { x: x + w, y: y - size * 0.12 }, thickness: Math.max(0.6, size / 18), color: col });
    if (t.strike) page.drawLine({ start: { x, y: y + size * 0.3 }, end: { x: x + w, y: y + size * 0.3 }, thickness: Math.max(0.6, size / 18), color: col });
    x += w;
  }
}
const safeText = (font, s) => { const has = font.getCharacterSet ? new Set(font.getCharacterSet()) : null; return [...s].map((c) => (!has || has.has(c.codePointAt(0)) || c === ' ' ? c : '?')).join(''); };
const safeWidth = (font, s, size) => font.widthOfTextAtSize(safeText(font, s), size);
/** Sheets ([{name, rows}]) -> PDF tables: one table per sheet, column widths from content, landscape when wide, header row repeated per page. */
export async function sheetsToPdf(sheets) {
  const { doc, fonts } = await newDoc(); const size = 9, pad = 4, lh = size * 1.3;
  for (const sh of sheets) {
    const rows = sh.rows, cols = Math.max(...rows.map((r) => r.length)), rtl = rows.some((r) => r.some((c) => isRtlText(c)));
    const w = (s) => safeWidth(fonts.regular, s, size);
    let widths = Array.from({ length: cols }, (_, c) => Math.min(220, Math.max(24, ...rows.slice(0, 400).map((r) => w(String(r[c] ?? '').split('\n')[0]) + 2 * pad))));
    const land = widths.reduce((a, b) => a + b, 0) > A4.w - 60, W = land ? A4.h : A4.w, H = land ? A4.w : A4.h, avail = W - 48;
    const sum = widths.reduce((a, b) => a + b, 0); if (sum > avail) widths = widths.map((x) => x * (avail / sum));
    const lay = rows.map((r) => widths.map((cw, c) => wrap(tokenize([{ text: String(r[c] ?? ''), size }]), cw - 2 * pad, (t) => w(t))));
    const heights = lay.map((cells) => Math.max(1, ...cells.map((l) => l.length)) * lh + 2 * pad);
    let page = null, y = 0; const startPage = (cont) => { page = doc.addPage([W, H]); page.drawText(safeText(fonts.bold, rtl ? toVisual(sh.name, true) : sh.name) + (cont ? ' …' : ''), { x: 24, y: H - 28, size: 11, font: fonts.bold }); y = H - 40; };
    startPage(false);
    const drawRow = (r) => {
      let x = rtl ? W - 24 : 24;
      widths.forEach((cw, c) => {
        const cx = rtl ? x - cw : x;
        page.drawRectangle({ x: cx, y: y - heights[r], width: cw, height: heights[r], borderColor: gray(0.65), borderWidth: 0.4, color: r === 0 ? gray(0.94) : undefined });
        lay[r][c].forEach((ln, i) => { const txt = safeText(fonts.regular, visualTokens(ln.toks, rtl && isRtlText(ln.toks.map((t) => t.text).join(''))).map((t) => t.text).join('')); page.drawText(txt, { x: rtl ? cx + cw - pad - w(txt) : cx + pad, y: y - pad - size - i * lh, size, font: r === 0 ? fonts.bold : fonts.regular }); });
        x += rtl ? -cw : cw;
      });
      y -= heights[r];
    };
    rows.forEach((_, ri) => { if (y - heights[ri] < 28) { startPage(true); if (ri > 0) drawRow(0); } drawRow(ri); });
  }
  return doc.save();
}

/** Slides (from pptx/ppt readers: {w,h,slides:[{bg,shapes}]}) -> one PDF page per slide, shapes where they were. Text shrinks (down to 40%) to stay inside its box; Hebrew is ordered and right-aligned. */
export async function slidesToPdf(pres) {
  const { doc, fonts } = await newDoc(), W = pres.w, H = pres.h, plain = (c) => (c || '').replace('#', '');
  for (const sl of pres.slides) {
    const page = doc.addPage([W, H]), bgc = hex(plain(sl.bg)), dark = !!sl.bg && 0.3 * bgc[0] + 0.59 * bgc[1] + 0.11 * bgc[2] < 0.45;
    if (sl.bg) page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: { type: 'RGB', red: bgc[0], green: bgc[1], blue: bgc[2] } });
    for (const sh of sl.shapes.slice(0, 300)) {
      if (sh.type === 'img') { try { const img = sh.mime === 'image/png' ? await doc.embedPng(sh.data) : await doc.embedJpg(sh.data); page.drawImage(img, { x: sh.x, y: H - sh.y - sh.h, width: sh.w, height: sh.h }); } catch { /* unreadable picture: skip */ } continue; }
      const gap = 0.25, build = (k) => sh.paras.map((p) => { const ind = (p.level || 0) * 18 + (p.bullet ? 14 : 0), size = Math.max(5, p.size * k), f = p.bold ? fonts.bold : fonts.regular; return { p, size, ind, lay: layoutText({ text: (p.bullet && p.text ? '• ' : '') + p.text, size, bold: p.bold, align: p.align, w: 1 }, (s) => safeWidth(f, s, size), Math.max(10, sh.w - ind)), f }; });
      const heightOf = (ls) => ls.reduce((s, l) => s + l.lay.height + l.size * gap, 0);
      let k = 1, ls = build(k); while (heightOf(ls) > sh.h * 1.02 && k > 0.4) { k *= 0.92; ls = build(k); }
      let y = sh.anchor === 'ctr' ? sh.y + (sh.h - heightOf(ls)) / 2 : sh.anchor === 'b' ? sh.y + sh.h - heightOf(ls) : sh.y;
      for (const { p, size, ind, lay, f } of ls) {
        const [r, g, b] = p.color ? hex(plain(p.color)) : dark ? [1, 1, 1] : [0, 0, 0];
        lay.lines.forEach((ln, i) => { const s = safeText(f, ln.text); if (s.trim()) page.drawText(s, { x: sh.x + ind + ln.x, y: H - (y + size * 0.97 + i * lay.lineH), size, font: f, color: { type: 'RGB', red: r, green: g, blue: b } }); });
        y += lay.height + size * gap;
      }
    }
  }
  if (!pres.slides.length) doc.addPage([W, H]);
  return doc.save();
}
