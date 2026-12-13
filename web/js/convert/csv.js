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
