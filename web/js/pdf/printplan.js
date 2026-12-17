// Pure printing maths: paper sizes, page ranges, n-up grids, fitting a page into a cell. No DOM, no pdf-lib. Coordinates: points, origin top-left.
export const PAPERS = { a4: [595.28, 841.89], a5: [419.53, 595.28], letter: [612, 792], legal: [612, 1008] };
export const MARGINS = { none: 0, small: 18, normal: 36 };
export const QUALITY = { draft: { dpi: 100, jpeg: 0.5 }, normal: { dpi: 150, jpeg: 0.75 }, high: { dpi: 300, jpeg: 0.9 } };
export const PER_SHEET = [1, 2, 4, 6, 9];
export const DEFAULTS = { paper: 'a4', orient: 'auto', per: 1, color: 'color', quality: 'normal', margin: 'small', scale: 'fit', range: '', border: false };
const GRID = { 1: [1, 1], 2: [2, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3] }; // [long side count, short side count]
/** "1-3, 5" -> [1,2,3,5] (sorted, unique, inside 1..n). Empty/"all" -> every page. Anything unreadable or empty -> null. */
export function parseRange(s, n) {
  const str = String(s ?? '').trim(); if (!str || /^(all|הכל)$/i.test(str)) return Array.from({ length: n }, (_, i) => i + 1);
  const set = new Set();
  for (const part of str.split(/[,;\s]+/).filter(Boolean)) {
    const m = /^(\d{1,5})(?:-(\d{1,5}))?$/.exec(part); if (!m) return null;
    let a = +m[1], b = m[2] ? +m[2] : a; if (a > b) [a, b] = [b, a];
    for (let i = Math.max(1, a); i <= Math.min(n, b); i++) set.add(i);
  }
  return set.size ? [...set].sort((x, y) => x - y) : null;
}
/** Sheet size after choosing paper + orientation ('auto': the first page's shape for 1-up, landscape for 2-up, portrait otherwise). */
export function sheetSize(opts, first) {
  const [pw, ph] = PAPERS[opts.paper] || PAPERS.a4; const landscape = opts.orient === 'landscape' || (opts.orient !== 'portrait' && (opts.per === 2 || (opts.per === 1 && first && first.w > first.h)));
  return landscape ? { w: ph, h: pw, landscape: true } : { w: pw, h: ph, landscape: false };
}
/** Fits a page of size s into a cell; 'actual' never enlarges (and shrinks only when it would not fit). Returns {x,y,w,h} centred in the cell. */
export function fitRect(s, cell, scale = 'fit') {
  const k = Math.min(cell.w / s.w, cell.h / s.h), f = scale === 'actual' ? Math.min(1, k) : k, w = s.w * f, h = s.h * f;
  return { x: cell.x + (cell.w - w) / 2, y: cell.y + (cell.h - h) / 2, w, h };
}
/** The whole job: which source pages go where on which sheets. @param {object} o options @param {{w:number,h:number}[]} sizes every page of the file @returns {{sheet:{w:number,h:number,landscape:boolean}, sheets:{cells:{page:number,x:number,y:number,w:number,h:number}[]}[]}|null} */
/** Booklet order for n pages (padded with blanks to a multiple of 4): the 2-up sheets, front and back, in printing order. Entries are 1-based indexes into the page list, or null for a blank. */
export function bookletOrder(n) {
  const N = Math.ceil(Math.max(1, n) / 4) * 4, at = (i) => (i <= n ? i : null), out = [];
  for (let s = 0; s < N / 4; s++) out.push(at(N - 2 * s), at(2 * s + 1), at(2 * s + 2), at(N - 2 * s - 1));
  return out;
}
export function planPrint(o, sizes) {
  const opts = { ...DEFAULTS, ...o }, pages = parseRange(opts.range, sizes.length); if (!pages) return null;
  const book = opts.booklet === true, per = book ? 2 : PER_SHEET.includes(+opts.per) ? +opts.per : 1, sheet = sheetSize({ ...opts, per, orient: book ? 'landscape' : opts.orient }, sizes[pages[0] - 1]);
  const [lng, sht] = GRID[per], cols = sheet.landscape ? lng : sht, rows = sheet.landscape ? sht : lng;
  const m = MARGINS[opts.margin] ?? MARGINS.small, gap = per > 1 ? 8 : 0, cw = (sheet.w - 2 * m - gap * (cols - 1)) / cols, ch = (sheet.h - 2 * m - gap * (rows - 1)) / rows;
  const sheets = [];
  (book ? bookletOrder(pages.length).map((k) => (k ? pages[k - 1] : null)) : pages).forEach((p, i) => {
    const slot = i % per; if (!slot) sheets.push({ cells: [] });
    const c = slot % cols, r = Math.floor(slot / cols), cell = { x: m + c * (cw + gap), y: m + r * (ch + gap), w: cw, h: ch };
    if (p) sheets[sheets.length - 1].cells.push({ page: p, ...fitRect(sizes[p - 1], cell, per === 1 ? opts.scale : 'fit') });
  });
  return { sheet, sheets };
}
