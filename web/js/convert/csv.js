// Pure: CSV/TSV text -> rows of cells. Handles quotes, escaped quotes, CRLF, ; , and tab delimiters, a BOM. No DOM.
export function detectDelimiter(text) {
  const head = text.split(/\r?\n/).slice(0, 5).join('\n'); let best = ',', n = -1;
  for (const d of [',', ';', '\t', '|']) { const c = head.split(d).length; if (c > n) { n = c; best = d; } }
  return best;
}
export function parseCsv(text, delim = detectDelimiter(text), maxCells = 500000) {
  text = text.replace(/^﻿/, ''); const rows = []; let row = [], cell = '', q = false, cells = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"' && !cell) q = true;
    else if (c === delim) { row.push(cell); cell = ''; if (++cells > maxCells) throw new Error('too-big'); }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; rows.push(row); row = []; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length > 1 || r[0] !== '');
}

const NUM = /^\s*[-+]?\d{1,3}(?:,\d{3})*(?:\.\d+)?\s*$|^\s*[-+]?\d+(?:\.\d+)?\s*$/;
const toNum = (v) => Number(String(v).replace(/,/g, ''));
/** Adds a "Total" row under a table: a column that is (almost) all numbers is summed; the first column gets the label when it is not numeric. Pure. */
export function addTotals(rows, label = 'Total') {
  if (!Array.isArray(rows) || rows.length < 3) return rows; const body = rows.slice(1), width = Math.max(...rows.map((r) => r.length)), total = new Array(width).fill(''); let any = false;
  for (let c = 0; c < width; c++) { const cells = body.map((r) => String(r[c] ?? '')).filter((v) => v.trim()); if (cells.length >= 2 && cells.every((v) => NUM.test(v)) ) { const sum = cells.reduce((a, v) => a + toNum(v), 0); total[c] = Number.isInteger(sum) ? String(sum) : sum.toFixed(2); any = true; } }
  if (!any) return rows; if (!total[0]) total[0] = label; return [...rows, total];
}
