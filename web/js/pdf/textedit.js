// Editing the ORIGINAL text of a page (pure maths, no DOM): group the text pieces pdf.js reports into tappable lines, pick the colours around a line,
// and describe the replacement as an ordinary text item (the editor draws it over a patch of the page's own background colour).
import { isRtlText } from './bidi.js';
/** @param {{str:string,x:number,y:number,w:number,h:number,page:number}[]} items pieces of ONE page (y = baseline from the top, points)
 *  @returns {{str:string,x:number,y:number,w:number,h:number,base:number,rtl:boolean,page:number}[]} lines, top to bottom; y = top of the line box */
export function groupLines(items) {
  const src = items.filter((i) => i.str && i.str.trim() && i.h > 1 && i.w >= 0).sort((a, b) => a.y - b.y || a.x - b.x), rows = [];
  for (const it of src) { const r = rows.find((q) => Math.abs(q.base - it.y) <= Math.max(1.5, it.h * 0.4)); if (r) r.items.push(it); else rows.push({ base: it.y, items: [it] }); }
  const out = [];
  for (const r of rows) {
    const its = r.items.sort((a, b) => a.x - b.x); let cur = [its[0]];
    const flush = () => {
      const rtl = isRtlText(cur.map((c) => c.str).join('')), ord = rtl ? [...cur].reverse() : cur; let str = ''; // Hebrew reads right to left: the rightmost piece comes first
      ord.forEach((c, i) => { if (i) { const p = ord[i - 1], gap = rtl ? p.x - (c.x + c.w) : c.x - (p.x + p.w); if (gap > c.h * 0.15 && !/\s$/.test(str) && !/^\s/.test(c.str)) str += ' '; } str += c.str; });
      const x = Math.min(...cur.map((c) => c.x)), right = Math.max(...cur.map((c) => c.x + c.w)), h = Math.max(...cur.map((c) => c.h)), base = r.base;
      out.push({ str: str.replace(/\s+/g, ' ').trim(), x, w: right - x, h, base, y: base - h * 0.97, rtl, page: cur[0].page });
    };
    for (let k = 1; k < its.length; k++) { const p = its[k - 1], c = its[k]; if (c.x - (p.x + p.w) > Math.max(p.h, c.h) * 2.5) { flush(); cur = [c]; } else cur.push(c); }
    flush();
  }
  return out.sort((a, b) => a.base - b.base || a.x - b.x);
}
/** Colours of a patch of RGBA pixels: the background is the most common colour (quantised), the text colour the pixel farthest from it. Returns hex strings. */
export function sampleColors(data, w, h) {
  const hex = (r, g, b) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`, count = new Map();
  for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 128) continue; const k = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4), c = count.get(k) || { n: 0, r: 0, g: 0, b: 0 }; c.n++; c.r += data[i]; c.g += data[i + 1]; c.b += data[i + 2]; count.set(k, c); }
  let bg = null; for (const c of count.values()) if (!bg || c.n > bg.n) bg = c; if (!bg) return { bg: '#ffffff', fg: '#111111' };
  const br = bg.r / bg.n, bgc = bg.g / bg.n, bb = bg.b / bg.n; let far = 0, fr = 17, fg = 17, fb = 17;
  for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 128) continue; const d = (data[i] - br) ** 2 + (data[i + 1] - bgc) ** 2 + (data[i + 2] - bb) ** 2; if (d > far) { far = d; fr = data[i]; fg = data[i + 1]; fb = data[i + 2]; } }
  return { bg: hex(br, bgc, bb), fg: far < 40 * 40 ? (br + bgc + bb > 382 ? '#111111' : '#ffffff') : hex(fr, fg, fb) };
}
/** A replacement for one line as an editor text item (fractions of the page). The patch keeps the line's right edge (Hebrew) or left edge (English) and may grow a little. */
export function replacementItem(line, text, page, colors, mkId) {
  const W = page.w, H = page.h, bx = line.x / W, bw = line.w / W, size = Math.max(6, Math.min(96, Math.round(line.h * 10) / 10));
  if (line.n > 1) { const lh = Math.min(2.2, Math.max(1, line.pitch / size)); return { id: mkId(), kind: 'text', page: line.page, text, size, color: colors.fg, bg: colors.bg, bold: false, italic: false, align: line.rtl ? 'right' : 'left', w: Math.min(1 - bx, bw + 0.004), x: bx, y: Math.max(0, line.y / H), orig: true, lh, minH: Math.max(0, (line.bottom - line.y) / H) }; }
  const grow = Math.max(bw * 1.4, bw + 0.08), w = line.rtl ? Math.min(bx + bw - 0.02, grow) : Math.min(0.98 - bx, grow), x = line.rtl ? bx + bw - w : bx;
  return { id: mkId(), kind: 'text', page: line.page, text, size, color: colors.fg, bg: colors.bg, bold: false, italic: false, align: line.rtl ? 'right' : 'left', w: Math.max(0.04, w), x: Math.max(0, x), y: Math.max(0, line.y / H), orig: true };
}
