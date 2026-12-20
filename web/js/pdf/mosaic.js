// Photo mosaic maths: the colour of each cell of the background picture, and which small picture goes in which cell. Pure: works on RGBA pixels and plain colour lists; no DOM.
/** Average colour [r,g,b] of a whole RGBA picture. */
export function avgColor(d, w, h) { let r = 0, g = 0, b = 0; const n = w * h; for (let i = 0; i < n; i++) { r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; } return [r / n, g / n, b / n]; }
/** Average colour of each cell when the picture is cut into cols x rows cells. @returns {number[][]} row by row */
export function cellColors(d, w, h, cols, rows) {
  const out = []; for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    const x0 = Math.floor((cx * w) / cols), x1 = Math.max(x0 + 1, Math.floor(((cx + 1) * w) / cols)), y0 = Math.floor((cy * h) / rows), y1 = Math.max(y0 + 1, Math.floor(((cy + 1) * h) / rows)); let r = 0, g = 0, b = 0, n = 0;
    for (let y = y0; y < y1 && y < h; y++) for (let x = x0; x < x1 && x < w; x++) { const i = (y * w + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } out.push(n ? [r / n, g / n, b / n] : [128, 128, 128]);
  } return out;
}
const dist = (a, b) => { const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2]; return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db); }; // a little closer to how the eye sees colour than plain RGB
/** Chooses a tile for every cell: the nearest colour, but a tile that was used a lot costs more (variety 0..10), and a tile never sits next to itself. @returns {number[]} tile index per cell */
export function assignTiles(cells, tiles, cols, variety = 4) {
  if (!tiles.length) return cells.map(() => -1); const uses = new Array(tiles.length).fill(0), out = new Array(cells.length).fill(-1), pen = variety * 6;
  for (let i = 0; i < cells.length; i++) {
    const left = i % cols ? out[i - 1] : -1, up = i >= cols ? out[i - cols] : -1; let best = -1, bs = Infinity;
    for (let k = 0; k < tiles.length; k++) { if (tiles.length > 2 && (k === left || k === up)) continue; const s = dist(cells[i], tiles[k]) + pen * uses[k]; if (s < bs) { bs = s; best = k; } }
    if (best < 0) best = 0; out[i] = best; uses[best]++;
  } return out;
}
/** Rows for a given number of columns so the cells are square. */
export const rowsFor = (cols, w, h) => Math.max(1, Math.round((cols * h) / w));
