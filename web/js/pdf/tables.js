// Table from a page: words with boxes (from the PDF's own text, or OCR of a scan) -> rows and columns -> CSV that opens in Excel (UTF-8 with a BOM so Hebrew shows right). Pure.
import { isRtlText } from './bidi.js';
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
/** @param {{text:string,x0:number,y0:number,x1:number,y1:number}[]} words @returns {string[][]|null} rows of cells, or null when the page has no table-like part */
export function wordsToTable(words) {
  const ws = words.filter((w) => w.text && w.text.trim() && w.x1 >= w.x0); if (ws.length < 4) return null;
  const mh = median(ws.map((w) => w.y1 - w.y0)) || 10, rows = [];
  for (const w of [...ws].sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1))) { const cy = (w.y0 + w.y1) / 2, r = rows.find((q) => Math.abs(q.cy - cy) < mh * 0.55); if (r) { r.w.push(w); r.cy = (r.cy * (r.w.length - 1) + cy) / r.w.length; } else rows.push({ cy, w: [w] }); }
  const cellsOf = (r) => { const s = r.w.sort((a, b) => a.x0 - b.x0), out = []; let cur = null; for (const w of s) { if (cur && w.x0 - cur.x1 <= mh * 1.1) { cur.text += ` ${w.text}`; cur.x1 = w.x1; } else { cur = { text: w.text, x0: w.x0, x1: w.x1 }; out.push(cur); } } return out; };
  const grid = rows.map(cellsOf), multi = grid.filter((r) => r.length >= 2); if (multi.length < 2) return null;
  const anchors = []; for (const x of multi.flatMap((r) => r.map((c) => c.x0)).sort((a, b) => a - b)) { const a = anchors[anchors.length - 1]; if (a !== undefined && x - a < mh * 2.2) continue; anchors.push(x); }
  const col = (c) => { let k = 0, best = Infinity; anchors.forEach((a, i) => { const d = Math.abs(a - c.x0); if (d < best) { best = d; k = i; } }); return k; };
  const rtl = isRtlText(ws.map((w) => w.text).join(' ')), out = [];
  for (const r of grid) { if (r.length < 2) { if (out.length && r.length === 1 && !multi.includes(r)) continue; if (r.length < 2) continue; } const row = Array(anchors.length).fill(''); for (const c of r) { const k = col(c); row[k] = row[k] ? `${row[k]} ${c.text}` : c.text; } out.push(rtl ? row.reverse() : row); }
  return out.length >= 2 ? out : null;
}
const q = (s) => (/[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
/** Excel-safe CSV text: leading = + - @ are defused so a cell can never run as a formula. */
export const toCsv = (rows) => `﻿${rows.map((r) => r.map((c) => q(/^[=+\-@\t\r]/.test(c) && !/^[+-]?[\d.,]+$/.test(c) ? `'${c}` : c)).join(',')).join('\r\n')}\r\n`;
