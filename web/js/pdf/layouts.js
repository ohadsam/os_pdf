// Pure page layouts for the "make something" tools: grids of cells on an A4 page (photo collage, passport photos, address labels). Sizes in PDF points (1 mm = 2.8346 pt).
export const MM = 72 / 25.4, A4 = { w: 595.28, h: 841.89 };
/** @returns {{x:number,y:number,w:number,h:number}[]} cells, row by row from the top-left, y measured from the TOP of the page */
export function gridCells({ cols, rows, cellW = 0, cellH = 0, margin = 28, gap = 8, page = A4 }) {
  const w = cellW || (page.w - 2 * margin - (cols - 1) * gap) / cols, h = cellH || (page.h - 2 * margin - (rows - 1) * gap) / rows;
  const totalW = cols * w + (cols - 1) * gap, x0 = (page.w - totalW) / 2, totalH = rows * h + (rows - 1) * gap, y0 = cellH ? (page.h - totalH) / 2 : margin, out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: x0 + c * (w + gap), y: y0 + r * (h + gap), w, h });
  return out;
}
/** Ready-made sheets. kind 'photos' = different pictures per cell, 'repeat' = one picture repeated, 'labels' = text labels. */
export const SHEETS = {
  g2: { kind: 'photos', cols: 1, rows: 2 }, g4: { kind: 'photos', cols: 2, rows: 2 }, g6: { kind: 'photos', cols: 2, rows: 3 }, g9: { kind: 'photos', cols: 3, rows: 3 },
  passport: { kind: 'repeat', cols: 4, rows: 3, cellW: 35 * MM, cellH: 45 * MM, gap: 6, margin: 0 },
  l24: { kind: 'labels', cols: 3, rows: 8, margin: 0, gap: 0, cellW: 70 * MM, cellH: 37 * MM }, l21: { kind: 'labels', cols: 3, rows: 7, margin: 0, gap: 0, cellW: 63.5 * MM, cellH: 38.1 * MM }, l14: { kind: 'labels', cols: 2, rows: 7, margin: 0, gap: 0, cellW: 99.1 * MM, cellH: 38.1 * MM },
};
export const cellsOf = (id) => gridCells(SHEETS[id]);
/** @param {number} count how many labels/pictures @param {string} id sheet @returns {number} pages needed */
export const pagesFor = (count, id) => Math.max(1, Math.ceil(count / (SHEETS[id].cols * SHEETS[id].rows)));
/** The rectangle (inside a cell) that a picture of w x h occupies: 'contain' keeps it whole, 'cover' fills the cell (cropped by the cell). */
export function fitIn(cell, w, h, mode = 'contain') { const k = (mode === 'cover' ? Math.max : Math.min)(cell.w / w, cell.h / h); return { w: w * k, h: h * k, x: cell.x + (cell.w - w * k) / 2, y: cell.y + (cell.h - h * k) / 2 }; }
