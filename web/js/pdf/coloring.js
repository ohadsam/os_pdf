// Turns a picture into a colouring page: black outlines on white paper. Works on RGBA bytes (pure, unit-tested). Edges are found on every colour channel, so a red/green border shows up even when both have the same brightness.
/** Box blur of one plane, radius r (separable, edge-clamped). */
function blur(src, w, h, r) {
  if (r < 1) return src;
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { const o = y * w; let s = 0; for (let k = -r; k <= r; k++) s += src[o + Math.min(w - 1, Math.max(0, k))]; for (let x = 0; x < w; x++) { tmp[o + x] = s / n; s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let k = -r; k <= r; k++) s += tmp[Math.min(h - 1, Math.max(0, k)) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = s / n; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
  return out;
}
/**
 * @param {Uint8ClampedArray|Uint8Array} rgba pixels (not changed) @param {number} w @param {number} h
 * @param {{detail?:number, thick?:number, smooth?:number}} o detail 0..1 (more = more lines), thick 0..2 (extra pixels of line), smooth = blur radius before looking for edges
 * @returns {Uint8ClampedArray} new RGBA pixels, black on white, opaque
 */
export function coloringPage(rgba, w, h, { detail = 0.5, thick = 1, smooth = 1 } = {}) {
  const planes = [0, 1, 2].map((c) => { const p = new Float32Array(w * h); for (let i = 0; i < w * h; i++) { const a = rgba[i * 4 + 3] / 255; p[i] = rgba[i * 4 + c] * a + 255 * (1 - a); } return blur(p, w, h, smooth); });
  const thr = 150 - 125 * Math.min(1, Math.max(0, detail)), mag = new Float32Array(w * h); // sobel on each channel, the strongest one counts
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; let m = 0;
    for (const p of planes) { const gx = p[i - w + 1] + 2 * p[i + 1] + p[i + w + 1] - p[i - w - 1] - 2 * p[i - 1] - p[i + w - 1], gy = p[i + w - 1] + 2 * p[i + w] + p[i + w + 1] - p[i - w - 1] - 2 * p[i - w] - p[i - w + 1], g = Math.hypot(gx, gy) / 4; if (g > m) m = g; }
    mag[i] = m;
  }
  let line = new Uint8Array(w * h); for (let i = 0; i < line.length; i++) line[i] = mag[i] > thr ? 1 : 0;
  for (let k = 0; k < Math.round(thick); k++) { const next = line.slice(); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (line[i] || line[i - 1] || line[i + 1] || line[i - w] || line[i + w]) next[i] = 1; } line = next; }
  if (thick <= 0.5) { const next = line.slice(); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (line[i] && line[i - 1] + line[i + 1] + line[i - w] + line[i + w] + line[i - w - 1] + line[i - w + 1] + line[i + w - 1] + line[i + w + 1] < 1) next[i] = 0; } line = next; } // lone specks go
  const out = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const v = line[i] ? 0 : 255; out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v; out[i * 4 + 3] = 255; }
  return out;
}
