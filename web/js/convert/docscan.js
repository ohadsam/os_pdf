// Document scanner maths: find the sheet of paper in a photo, straighten it (perspective), remove shadows and colour cast, sharpen, and give it the "scanner look".
// Pure: works on RGBA arrays ({data, w, h}); no DOM, so it runs in a Worker, in node tests and in the page. Nothing here sends anything anywhere.
import { otsu } from './scan.js';
export const SCAN_MODES = ['auto', 'color', 'document', 'bw', 'photo'];
const clamp = (v, a = 0, b = 255) => (v < a ? a : v > b ? b : v);

/** Area-average downscale so the long side is at most `max` (never enlarges). */
export function downscale(d, w, h, max) {
  const k = Math.min(1, max / Math.max(w, h)); if (k >= 1) return { data: d, w, h };
  const nw = Math.max(1, Math.round(w * k)), nh = Math.max(1, Math.round(h * k)), out = new Uint8ClampedArray(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const y0 = Math.floor((y * h) / nh), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / nh));
    for (let x = 0; x < nw; x++) {
      const x0 = Math.floor((x * w) / nw), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / nw)); let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0, i = (yy * w + x0) * 4; xx < x1; xx++, i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
      const o = (y * nw + x) * 4; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255;
    }
  }
  return { data: out, w: nw, h: nh };
}
export function grayOf(d, n) { const g = new Uint8Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (299 * d[j] + 587 * d[j + 1] + 114 * d[j + 2] + 500) / 1000; return g; }

/** Box blur (edge-aware running sums), separable. src: any numeric array of w*h. Returns Float32Array. */
export function blur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), P = new Float64Array(Math.max(w, h) + 1);
  for (let y = 0; y < h; y++) { P[0] = 0; for (let x = 0; x < w; x++) P[x + 1] = P[x] + src[y * w + x]; for (let x = 0; x < w; x++) { const a = Math.max(0, x - r), b = Math.min(w, x + r + 1); tmp[y * w + x] = (P[b] - P[a]) / (b - a); } }
  for (let x = 0; x < w; x++) { P[0] = 0; for (let y = 0; y < h; y++) P[y + 1] = P[y] + tmp[y * w + x]; for (let y = 0; y < h; y++) { const a = Math.max(0, y - r), b = Math.min(h, y + r + 1); out[y * w + x] = (P[b] - P[a]) / (b - a); } }
  return out;
}
/** Separable max filter (grows bright areas: removes thin dark text so only the paper's light remains). */
export function maxFilter(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = Math.max(m, src[y * w + k]); tmp[y * w + x] = m; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = Math.max(m, tmp[k * w + x]); out[y * w + x] = m; }
  return out;
}

// ---------- finding the page ----------
const area2 = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; };
function hull(pts) {
  const p = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y), cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop(); return lo.concat(up);
}
/** Keeps the `n` most important corners of a polygon (drops the vertex whose triangle with its neighbours is smallest). */
function simplify(poly, n) {
  const p = poly.slice();
  while (p.length > n) { let bi = 0, ba = Infinity; for (let i = 0; i < p.length; i++) { const a = area2([p[(i + p.length - 1) % p.length], p[i], p[(i + 1) % p.length]]); if (a < ba) { ba = a; bi = i; } } p.splice(bi, 1); }
  return p;
}
/** The four corners of the biggest-area quadrilateral among the polygon's vertices. */
function bestQuad(poly) {
  const n = poly.length; let best = null, ba = -1;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) { const q = [poly[a], poly[b], poly[c], poly[d]], ar = area2(q); if (ar > ba) { ba = ar; best = q; } }
  return best;
}
/** Sort 4 points clockwise starting at the top-left: [tl, tr, br, bl]. */
export function orderCorners(q) {
  const cx = q.reduce((s, p) => s + p.x, 0) / 4, cy = q.reduce((s, p) => s + p.y, 0) / 4, s = q.slice().sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  let k = 0; for (let i = 1; i < 4; i++) if (s[i].x + s[i].y < s[k].x + s[k].y) k = i;
  return [s[k], s[(k + 1) % 4], s[(k + 2) % 4], s[(k + 3) % 4]];
}
/** Biggest connected area of `mask` (4-neighbours). Returns {area, pts} where pts = row/column extremes (enough for a convex hull). */
function biggestBlob(mask, w, h) {
  const seen = new Uint8Array(w * h), stack = new Int32Array(w * h); let best = null;
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || seen[s]) continue; let sp = 0, area = 0; stack[sp++] = s; seen[s] = 1; const minX = new Int32Array(h).fill(w), maxX = new Int32Array(h).fill(-1), minY = new Int32Array(w).fill(h), maxY = new Int32Array(w).fill(-1);
    while (sp) {
      const i = stack[--sp], x = i % w, y = (i - x) / w; area++; if (x < minX[y]) minX[y] = x; if (x > maxX[y]) maxX[y] = x; if (y < minY[x]) minY[x] = y; if (y > maxY[x]) maxY[x] = y;
      if (x > 0 && mask[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; stack[sp++] = i - 1; } if (x < w - 1 && mask[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; stack[sp++] = i + 1; }
      if (y > 0 && mask[i - w] && !seen[i - w]) { seen[i - w] = 1; stack[sp++] = i - w; } if (y < h - 1 && mask[i + w] && !seen[i + w]) { seen[i + w] = 1; stack[sp++] = i + w; }
    }
    if (!best || area > best.area) { const pts = []; for (let y = 0; y < h; y++) if (maxX[y] >= 0) { pts.push({ x: minX[y], y }, { x: maxX[y] + 1, y }); } for (let x = 0; x < w; x++) if (maxY[x] >= 0) { pts.push({ x, y: minY[x] }, { x, y: maxY[x] + 1 }); } best = { area, pts }; }
  }
  return best;
}
export const FULL = () => [{ x: 0.03, y: 0.03 }, { x: 0.97, y: 0.03 }, { x: 0.97, y: 0.97 }, { x: 0.03, y: 0.97 }];
/**
 * Finds the sheet of paper. Works on a small copy (<= 360 px): blur away the text, split paper from table with Otsu, take the biggest blob, fit the best four-corner shape.
 * Returns {found, corners:[tl,tr,br,bl] as 0..1 fractions of the width/height, score 0..1}. When nothing convincing is found, `corners` is the whole picture (a small margin in).
 */
export function detectQuad(d, w, h) {
  const s = downscale(d, w, h, 360), sw = s.w, sh = s.h, g = grayOf(s.data, sw * sh), r = Math.max(2, Math.round(Math.min(sw, sh) / 45));
  const b = blur(blur(g, sw, sh, r), sw, sh, r), hist = new Uint32Array(256); for (let i = 0; i < b.length; i++) hist[Math.min(255, b[i] | 0)]++;
  const th = otsu(hist), frame = sw * sh; let best = null;
  for (const invert of [false, true]) {
    const mask = new Uint8Array(frame); for (let i = 0; i < frame; i++) mask[i] = (b[i] > th) !== invert ? 1 : 0;
    const blob = biggestBlob(mask, sw, sh); if (!blob || blob.area < frame * 0.12 || blob.area > frame * 0.95) continue;
    const poly = simplify(hull(blob.pts), 12); if (poly.length < 4) continue; const q = bestQuad(poly), qa = area2(q);
    if (!q || qa < frame * 0.12 || blob.area / qa < 0.72) continue; // a page is (nearly) four-sided: reject blobs that are far from a quadrilateral
    const score = (qa / frame) * Math.min(1, blob.area / qa); if (!best || score > best.score) best = { q: orderCorners(q), score };
  }
  if (!best) return { found: false, corners: FULL(), score: 0 };
  return { found: true, corners: best.q.map((p) => ({ x: clamp(p.x / sw, 0, 1), y: clamp(p.y / sh, 0, 1) })), score: best.score };
}

// ---------- straightening ----------
/** Output size for a quad given in pixels: the average of opposite sides; snaps to A4 / Letter when it is close (so a page looks like a page). Long side <= max. */
export function outputSize(c, max = 2600) {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y); let ow = (dist(c[0], c[1]) + dist(c[3], c[2])) / 2, oh = (dist(c[0], c[3]) + dist(c[1], c[2])) / 2;
  const long = Math.max(ow, oh), short = Math.min(ow, oh), ratio = long / Math.max(1, short);
  for (const std of [1.4142, 1.2941]) if (Math.abs(ratio - std) / std < 0.07) { if (ow >= oh) oh = ow / std; else ow = oh / std; break; }
  const k = Math.min(1, max / Math.max(ow, oh)); return { w: Math.max(8, Math.round(ow * k)), h: Math.max(8, Math.round(oh * k)) };
}
/** Solves for the 3x3 projective transform that maps the 4 points `from` onto `to` (8 equations, Gaussian elimination). Returns 9 numbers. */
export function homography(from, to) {
  const A = [], bb = [];
  for (let i = 0; i < 4; i++) { const { x, y } = from[i], { x: u, y: v } = to[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); bb.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); bb.push(v); }
  const n = 8; for (let i = 0; i < n; i++) A[i].push(bb[i]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; if (Math.abs(A[p][c]) < 1e-12) return null; [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; }
  }
  return [...A.map((row, i) => row[n] / row[i]), 1];
}
/** Perspective-correct the quad `c` (pixel coordinates [tl,tr,br,bl] in the source) into an ow x oh picture, bilinear. */
export function warp(d, w, h, c, ow, oh) {
  const H = homography([{ x: 0, y: 0 }, { x: ow, y: 0 }, { x: ow, y: oh }, { x: 0, y: oh }], c), out = new Uint8ClampedArray(ow * oh * 4); if (!H) throw new Error('broken');
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
    const px = x + 0.5, py = y + 0.5, z = H[6] * px + H[7] * py + 1, sx = (H[0] * px + H[1] * py + H[2]) / z - 0.5, sy = (H[3] * px + H[4] * py + H[5]) / z - 0.5;
    const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0, o = (y * ow + x) * 4;
    const xa = clamp(x0, 0, w - 1), xb = clamp(x0 + 1, 0, w - 1), ya = clamp(y0, 0, h - 1), yb = clamp(y0 + 1, 0, h - 1), i00 = (ya * w + xa) * 4, i10 = (ya * w + xb) * 4, i01 = (yb * w + xa) * 4, i11 = (yb * w + xb) * 4;
    for (let k = 0; k < 3; k++) out[o + k] = (d[i00 + k] * (1 - fx) + d[i10 + k] * fx) * (1 - fy) + (d[i01 + k] * (1 - fx) + d[i11 + k] * fx) * fy;
    out[o + 3] = 255;
  }
  return { data: out, w: ow, h: oh };
}
/** Rotate by quarter turns (0..3, clockwise). */
export function rotate(img, turns) {
  const q = ((turns % 4) + 4) % 4; if (!q) return img; const { data: d, w, h } = img, nw = q === 2 ? w : h, nh = q === 2 ? h : w, out = new Uint8ClampedArray(nw * nh * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const nx = q === 1 ? h - 1 - y : q === 2 ? w - 1 - x : y, ny = q === 1 ? x : q === 2 ? h - 1 - y : w - 1 - x, i = (y * w + x) * 4, o = (ny * nw + nx) * 4; out[o] = d[i]; out[o + 1] = d[i + 1]; out[o + 2] = d[i + 2]; out[o + 3] = 255; }
  return { data: out, w: nw, h: nh };
}

// ---------- the scanner look ----------
/**
 * Removes uneven light (shadows, a lamp's glow, a colour cast): estimates the paper's own brightness at every spot (small copy -> max filter to forget the ink -> blur) and divides it out.
 * `perChannel` also evens out the colour (white balance); otherwise the brightness only. In place.
 */
export function flatten(d, w, h, perChannel, strength = 1) {
  const mix = Math.min(1, Math.max(0, +strength)); // 0 = leave the light as it is, 1 = fully even
  const s = downscale(d, w, h, 420), sw = s.w, sh = s.h, n = sw * sh, r1 = Math.max(2, Math.round(Math.max(sw, sh) / 110)), r2 = Math.max(3, Math.round(Math.max(sw, sh) / 40));
  const chans = perChannel ? [0, 1, 2] : [-1], bg = chans.map((c) => { const src = new Float32Array(n); for (let i = 0; i < n; i++) src[i] = c < 0 ? (299 * s.data[i * 4] + 587 * s.data[i * 4 + 1] + 114 * s.data[i * 4 + 2]) / 1000 : s.data[i * 4 + c]; return blur(blur(maxFilter(src, sw, sh, r1), sw, sh, r2), sw, sh, r2); });
  const fxs = new Float32Array(w), x0s = new Int32Array(w); for (let x = 0; x < w; x++) { const f = Math.min(sw - 1, Math.max(0, ((x + 0.5) * sw) / w - 0.5)); x0s[x] = Math.min(sw - 2 < 0 ? 0 : sw - 2, Math.floor(f)); fxs[x] = f - x0s[x]; }
  for (let y = 0; y < h; y++) {
    const fy0 = Math.min(sh - 1, Math.max(0, ((y + 0.5) * sh) / h - 0.5)), y0 = Math.min(sh - 2 < 0 ? 0 : sh - 2, Math.floor(fy0)), fy = fy0 - y0, y1 = Math.min(sh - 1, y0 + 1);
    for (let x = 0; x < w; x++) {
      const x0 = x0s[x], x1 = Math.min(sw - 1, x0 + 1), fx = fxs[x], o = (y * w + x) * 4;
      for (let k = 0; k < bg.length; k++) {
        const B = bg[k], v = (B[y0 * sw + x0] * (1 - fx) + B[y0 * sw + x1] * fx) * (1 - fy) + (B[y1 * sw + x0] * (1 - fx) + B[y1 * sw + x1] * fx) * fy, gain = 1 + (255 / (0.97 * Math.max(70, v)) - 1) * mix;
        if (perChannel) d[o + k] = d[o + k] * gain; else { d[o] = d[o] * gain; d[o + 1] = d[o + 1] * gain; d[o + 2] = d[o + 2] * gain; }
      }
    }
  }
  return d;
}
/** Unsharp mask on brightness (edges get crisper, flat areas stay clean). In place. */
export function sharpen(d, w, h, amount = 0.8) {
  const n = w * h, y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = (299 * d[i * 4] + 587 * d[i * 4 + 1] + 114 * d[i * 4 + 2]) / 1000;
  const b = blur(y, w, h, 1); for (let i = 0; i < n; i++) { const k = amount * (y[i] - b[i]); d[i * 4] += k; d[i * 4 + 1] += k; d[i * 4 + 2] += k; }
  return d;
}
const lumaHist = (d) => { const hs = new Uint32Array(256); for (let i = 0; i < d.length; i += 4) hs[clamp(Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]), 0, 255)]++; return hs; };
const percentile = (hs, p) => { const total = hs.reduce((a, b) => a + b, 0); let acc = 0; for (let i = 0; i < 256; i++) { acc += hs[i]; if (acc >= total * p) return i; } return 255; };
/** How much of the (non-white) content is coloured: > a few percent means the page has colour worth keeping. */
export function colorShare(d) {
  let ink = 0, col = 0; for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); if (mx < 215) { ink++; if (mx - mn > 55 && mx > 60) col++; } }
  return ink ? col / ink : 0;
}
/** Scanner finish, in place on an RGBA picture. mode: auto | color | document | bw | photo (= untouched). Returns the mode actually used. */
export function finish(img, mode = 'auto', { shadows = true, sharp = 1 } = {}) {
  const { data: d, w, h } = img; if (mode === 'photo') return 'photo';
  let m = mode; if (m === 'auto') { const probe = downscale(d, w, h, 300); m = colorShare(probe.data) > 0.05 ? 'color' : 'document'; }
  if (shadows) flatten(d, w, h, m === 'color', shadows === true ? 1 : shadows); if (sharp > 0) sharpen(d, w, h, (m === 'bw' ? 0.5 : 0.9) * sharp);
  const hs = lumaHist(d), lo = Math.min(percentile(hs, 0.004), 150);
  if (m === 'bw' || m === 'document') for (let i = 0; i < d.length; i += 4) { const v = clamp(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); d[i] = d[i + 1] = d[i + 2] = v; }
  if (m === 'bw') {
    const hh = lumaHist(d); if (percentile(hh, 0.01) > 205) { for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255; return m; } // a blank page stays blank (no speckles)
    const th = otsu(hh) * 0.94; for (let i = 0; i < d.length; i += 4) { const v = clamp(((d[i] - (th - 14)) / 28) * 255); d[i] = d[i + 1] = d[i + 2] = v; }
    return m;
  }
  const span = Math.max(40, 255 - lo); for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) { const t = clamp((d[i + k] - lo) / span, 0, 1), s = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t); d[i + k] = (0.5 * t + 0.5 * s) * 255; }
  if (m === 'color') for (let i = 0; i < d.length; i += 4) { const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; for (let k = 0; k < 3; k++) d[i + k] = clamp(y + (d[i + k] - y) * 1.15); } // a little more colour, like a flatbed scanner
  return m;
}

// ---------- page size, manual adjustments, quality advice ----------
/** Paper sizes in PDF points (portrait). 'auto' keeps the shape of the scan. */
export const PAGE_SIZES = { auto: null, a4: [595, 842], a5: [420, 595], letter: [612, 792], legal: [612, 1008] };
export const ORIENTS = ['auto', 'portrait', 'landscape'], FITS = ['fit', 'fill'];
/** Puts a picture on a page of the chosen size: `fit` keeps all of it (white margin), `fill` fills the page and trims the edges. Returns {data,w,h,page:[pointsW, pointsH]}. */
export function layoutPixels(img, size = 'auto', orient = 'auto', fit = 'fit') {
  const base = PAGE_SIZES[size]; let pw, ph;
  if (!base) { const long = 842; if (img.w >= img.h) { pw = long; ph = Math.round((long * img.h) / img.w); } else { ph = long; pw = Math.round((long * img.w) / img.h); } return { ...img, page: [pw, ph] }; }
  const land = orient === 'landscape' || (orient === 'auto' && img.w > img.h); [pw, ph] = land ? [base[1], base[0]] : base;
  const ratio = pw / ph, long = Math.max(img.w, img.h), cw = ratio >= 1 ? long : Math.round(long * ratio), ch = ratio >= 1 ? Math.round(long / ratio) : long, out = new Uint8ClampedArray(cw * ch * 4).fill(255);
  const k = fit === 'fill' ? Math.max(cw / img.w, ch / img.h) : Math.min((cw * 0.96) / img.w, (ch * 0.96) / img.h), nw = Math.round(img.w * k), nh = Math.round(img.h * k);
  const sc = Math.abs(k - 1) < 0.002 ? img : downOrUp(img, nw, nh), ox = Math.round((cw - nw) / 2), oy = Math.round((ch - nh) / 2);
  for (let y = 0; y < ch; y++) { const sy = y - oy; if (sy < 0 || sy >= sc.h) continue; for (let x = 0; x < cw; x++) { const sx = x - ox; if (sx < 0 || sx >= sc.w) continue; const i = (sy * sc.w + sx) * 4, o = (y * cw + x) * 4; out[o] = sc.data[i]; out[o + 1] = sc.data[i + 1]; out[o + 2] = sc.data[i + 2]; } }
  return { data: out, w: cw, h: ch, page: [pw, ph] };
}
/** Bilinear resize to nw x nh (used by the page layout; downscale uses area average first). */
function downOrUp(img, nw, nh) {
  let s = img; if (nw < img.w * 0.75) s = downscale(img.data, img.w, img.h, Math.max(nw, nh));
  const out = new Uint8ClampedArray(nw * nh * 4);
  for (let y = 0; y < nh; y++) { const sy = Math.min(s.h - 1, Math.max(0, ((y + 0.5) * s.h) / nh - 0.5)), y0 = Math.floor(sy), y1 = Math.min(s.h - 1, y0 + 1), fy = sy - y0;
    for (let x = 0; x < nw; x++) { const sx = Math.min(s.w - 1, Math.max(0, ((x + 0.5) * s.w) / nw - 0.5)), x0 = Math.floor(sx), x1 = Math.min(s.w - 1, x0 + 1), fx = sx - x0, o = (y * nw + x) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = (s.data[(y0 * s.w + x0) * 4 + c] * (1 - fx) + s.data[(y0 * s.w + x1) * 4 + c] * fx) * (1 - fy) + (s.data[(y1 * s.w + x0) * 4 + c] * (1 - fx) + s.data[(y1 * s.w + x1) * 4 + c] * fx) * fy;
      out[o + 3] = 255; } }
  return { data: out, w: nw, h: nh };
}
/** Manual touch-ups after the automatic look: bright and contrast in -50..50 (percent-like), in place. */
export function adjust(img, { bright = 0, contrast = 0 } = {}) {
  if (!bright && !contrast) return img; const d = img.data, k = 1 + contrast / 100, add = bright * 2.55;
  for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = clamp((d[i + c] - 128) * k + 128 + add);
  return img;
}
/** What was wrong with the photo, measured on the straightened page BEFORE clean-up. All numbers are cheap (small copy). */
export function assess(img, corners, found) {
  const s = downscale(img.data, img.w, img.h, 900), n = s.w * s.h, g = grayOf(s.data, n); let lap = 0, cnt = 0;
  for (let y = 1; y < s.h - 1; y++) for (let x = 1; x < s.w - 1; x++) { const i = y * s.w + x, v = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - s.w] - g[i + s.w]; lap += v * v; cnt++; }
  const hs = lumaHist(s.data), t = downscale(img.data, img.w, img.h, 120), tg = grayOf(t.data, t.w * t.h), bg = blur(maxFilter(tg, t.w, t.h, 4), t.w, t.h, 3), hb = new Uint32Array(256); for (const v of bg) hb[clamp(Math.round(v), 0, 255)]++;
  const p95 = percentile(hb, 0.95), p5 = percentile(hb, 0.05), c = corners, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), side = (a, b) => Math.abs(a - b) / Math.max(a, b, 1e-6);
  return { found: !!found, sharp: Math.sqrt(lap / Math.max(1, cnt)), light: percentile(hs, 0.9), shadow: p95 ? (p95 - p5) / p95 : 0, tilt: Math.max(side(dist(c[0], c[1]), dist(c[3], c[2])), side(dist(c[0], c[3]), dist(c[1], c[2]))), cut: found && c.some((p) => p.x < 0.012 || p.x > 0.988 || p.y < 0.012 || p.y > 0.988) };
}
/** One A4-like page carrying two pictures, one above the other (both sides of an ID card or a document). */
export function stackTwo(a, b) {
  const pw = 595, ph = 842, W = 1600, H = Math.round((W * ph) / pw), out = new Uint8ClampedArray(W * H * 4).fill(255), slotH = Math.round(H * 0.44), gap = Math.round(H * 0.04);
  [a, b].forEach((img, k) => { const s = Math.min((W * 0.86) / img.w, slotH / img.h), nw = Math.round(img.w * s), nh = Math.round(img.h * s), r = downOrUp(img, nw, nh), ox = Math.round((W - nw) / 2), oy = Math.round(H * 0.04 + k * (slotH + gap) + (slotH - nh) / 2);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { const i = (y * nw + x) * 4, o = ((oy + y) * W + ox + x) * 4; out[o] = r.data[i]; out[o + 1] = r.data[i + 1]; out[o + 2] = r.data[i + 2]; } });
  return { data: out, w: W, h: H, page: [pw, ph] };
}
/** Quick looks for the scanner: settings that suit a kind of paper. */
export const PRESETS = { receipt: { mode: 'bw', adj: { bright: 5, contrast: 15, sharp: 1.4, shadows: true } }, hand: { mode: 'document', adj: { bright: 0, contrast: 15, sharp: 1.2, shadows: true } }, book: { mode: 'color', adj: { bright: 0, contrast: 5, sharp: 1.2, shadows: true } }, board: { mode: 'color', adj: { bright: 12, contrast: 28, sharp: 1.3, shadows: true } } };
export const FIXABLE = ['blur', 'dark', 'shadow'];
/** Advice keys for a measurement (see i18n `sc.tip.*`) and an overall level: good | fair | poor. */
export function advice(q, px = 2000) {
  if (!q) return { level: 'good', tips: [] };
  const tips = []; if (!q.found) tips.push('nopage'); if (q.cut) tips.push('cut'); if (q.sharp < SHARP_MIN) tips.push('blur'); if (q.light < 120) tips.push('dark'); if (q.shadow > 0.3) tips.push('shadow'); if (q.tilt > 0.18) tips.push('angle'); if (px < 1100) tips.push('small');
  const hard = tips.filter((k) => ['nopage', 'cut', 'blur', 'small'].includes(k)).length; return { level: tips.length === 0 ? 'good' : hard >= 2 || tips.includes('blur') && tips.length > 2 ? 'poor' : 'fair', tips };
}
export const SHARP_MIN = 14;
/** Moves each corner a little towards the centre (fraction of the distance). */
export function trim(c, k) { const cx = c.reduce((s, p) => s + p.x, 0) / 4, cy = c.reduce((s, p) => s + p.y, 0) / 4; return c.map((p) => ({ x: p.x + (cx - p.x) * k * 2, y: p.y + (cy - p.y) * k * 2 })); }
/** The whole job on pixels: crop to `corners` (0..1 fractions), straighten, rotate by quarter turns, clean up, adjust, lay out on the page size. Returns {data,w,h,mode,page,quality}. */
export function scanPixels(src, { corners, mode = 'auto', turns = 0, max = 2600, found, shadows = true, sharp = 1, bright = 0, contrast = 0, size = 'auto', orient = 'auto', fit = 'fit' } = {}) {
  let q = corners, ok = found; if (!q) { const f = detectQuad(src.data, src.w, src.h); ok = f.found; q = f.found ? trim(f.corners, 0.012) : f.corners; } // detected edges get a hair of margin so no table shows at the border
  const c = q.map((p) => ({ x: p.x * src.w, y: p.y * src.h })), { w, h } = outputSize(c, max);
  let img = warp(src.data, src.w, src.h, c, w, h); if (turns) img = rotate(img, turns);
  const quality = assess(img, q, ok ?? true), used = finish(img, mode, { shadows, sharp }); adjust(img, { bright, contrast });
  const laid = layoutPixels(img, size, orient, fit); return { ...laid, mode: used, quality, srcLong: Math.max(...[1, 2].map((i) => Math.hypot(c[i].x - c[i - 1].x, c[i].y - c[i - 1].y))) };
}
