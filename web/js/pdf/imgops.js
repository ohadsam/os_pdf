// Picture editing maths (pure, on RGBA bytes): adjustments, ready-made filters, crop rectangles, sizes. The editor screen only draws; everything testable is here.
const clamp8 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
/** @param {{b?:number,c?:number,s?:number,w?:number,sh?:number}} o b brightness, c contrast, s saturation, w warmth (-100..100), sh sharpen (0..100) @returns {Uint8ClampedArray} a new array */
export function adjustPixels(src, o = {}, width = 0, height = 0) {
  const { b = 0, c = 0, s = 0, w = 0, sh = 0, lb = 0, lw = 100, lg = 0, sd = 0, hl = 0, hu = 0, cv = null } = o, out = new Uint8ClampedArray(src.length);
  const f = (259 * (c + 255)) / (255 * (259 - c)), sat = 1 + s / 100, add = b * 2.55, warm = w * 0.6;
  const lvl = lb > 0 || lw < 100 || lg !== 0, lo = (lb / 100) * 255, span = Math.max(8, (lw / 100) * 255 - lo), ig = 1 / Math.pow(2, lg / 50), lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) lut[v] = lvl ? 255 * Math.pow(Math.min(1, Math.max(0, (v - lo) / span)), ig) : v;
  const cl = cv && !isFlatCurve(cv) ? curveLut(cv) : null; if (cl) for (let v = 0; v < 256; v++) lut[v] = cl[Math.round(lut[v])];
  const tone = sd !== 0 || hl !== 0, ca = Math.cos((hu * Math.PI) / 180), sa = Math.sin((hu * Math.PI) / 180);
  for (let i = 0; i < src.length; i += 4) {
    let r = lut[src[i]], g = lut[src[i + 1]], bl = lut[src[i + 2]];
    if (tone) { const y = (0.299 * r + 0.587 * g + 0.114 * bl) / 255, a = sd * 0.8 * (1 - y) * (1 - y) + hl * 0.8 * y * y; r += a; g += a; bl += a; }
    if (hu) { const y = 0.299 * r + 0.587 * g + 0.114 * bl, I = 0.596 * r - 0.274 * g - 0.322 * bl, Q = 0.211 * r - 0.523 * g + 0.312 * bl, I2 = I * ca - Q * sa, Q2 = I * sa + Q * ca; r = y + 0.956 * I2 + 0.621 * Q2; g = y - 0.272 * I2 - 0.647 * Q2; bl = y - 1.106 * I2 + 1.703 * Q2; }
    r = f * (r + add - 128) + 128; g = f * (g + add - 128) + 128; bl = f * (bl + add - 128) + 128;
    if (s) { const y = 0.299 * r + 0.587 * g + 0.114 * bl; r = y + (r - y) * sat; g = y + (g - y) * sat; bl = y + (bl - y) * sat; }
    out[i] = clamp8(r + warm); out[i + 1] = clamp8(g); out[i + 2] = clamp8(bl - warm); out[i + 3] = src[i + 3];
  }
  if (sh > 0 && width > 2 && height > 2) { // unsharp mask: add back the difference from a 3x3 blur
    const copy = out.slice(), a = (sh / 100) * 1.5;
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) for (let k = 0; k < 3; k++) { const i = (y * width + x) * 4 + k; let sum = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += copy[i + (dy * width + dx) * 4]; out[i] = clamp8(copy[i] + a * (copy[i] - sum / 9)); }
  }
  return out;
}
export const FILTERS = ['none', 'bw', 'sepia', 'doc', 'vintage', 'vivid'];
/** Ready-made looks. 'doc' = clean white paper: levels stretched on brightness, then grey. @returns {Uint8ClampedArray} */
export function applyFilter(src, name) {
  if (!FILTERS.includes(name) || name === 'none') return src;
  const out = new Uint8ClampedArray(src.length);
  if (name === 'vivid') return adjustPixels(src, { c: 18, s: 35 });
  let lo = 0, hi = 255;
  if (name === 'doc') { const hist = new Uint32Array(256); for (let i = 0; i < src.length; i += 4) hist[Math.round(0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2])]++; const n = src.length / 4; let acc = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc / n > 0.02) { lo = v; break; } } acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc / n > 0.08) { hi = v; break; } } if (hi - lo < 30) { lo = 0; hi = 255; } }
  for (let i = 0; i < src.length; i += 4) {
    const r = src[i], g = src[i + 1], b = src[i + 2], y = 0.299 * r + 0.587 * g + 0.114 * b; out[i + 3] = src[i + 3];
    if (name === 'bw') { out[i] = out[i + 1] = out[i + 2] = y; }
    else if (name === 'sepia') { out[i] = clamp8(0.393 * r + 0.769 * g + 0.189 * b); out[i + 1] = clamp8(0.349 * r + 0.686 * g + 0.168 * b); out[i + 2] = clamp8(0.272 * r + 0.534 * g + 0.131 * b); }
    else if (name === 'doc') { const v = clamp8(((y - lo) / Math.max(1, hi - lo)) * 255); out[i] = out[i + 1] = out[i + 2] = v > 215 ? 255 : v; }
    else { const sr = clamp8(0.393 * r + 0.769 * g + 0.189 * b), sg = clamp8(0.349 * r + 0.686 * g + 0.168 * b), sb = clamp8(0.272 * r + 0.534 * g + 0.131 * b); out[i] = clamp8(r * 0.5 + sr * 0.5 + 12); out[i + 1] = clamp8(g * 0.5 + sg * 0.5 + 6); out[i + 2] = clamp8(b * 0.6 + sb * 0.4 - 8); } // vintage: half way to sepia, lifted blacks
  }
  return out;
}
export const ASPECTS = { free: 0, '1:1': 1, '4:3': 4 / 3, '3:4': 3 / 4, '16:9': 16 / 9, passport: 35 / 45 };
/** Largest centred crop of the picture with the aspect ratio (0 = free: the whole picture), as fractions {x,y,w,h}. */
export function cropRect(aspect, w, h) {
  if (!aspect) return { x: 0, y: 0, w: 1, h: 1 };
  let cw = w, ch = w / aspect; if (ch > h) { ch = h; cw = h * aspect; } return { x: (1 - cw / w) / 2, y: (1 - ch / h) / 2, w: cw / w, h: ch / h };
}
/** Keeps a crop rectangle (fractions) inside the picture and at least `min` big. */
export function clampRect(r, min = 0.05) { const w = Math.min(1, Math.max(min, r.w)), h = Math.min(1, Math.max(min, r.h)); return { w, h, x: Math.min(1 - w, Math.max(0, r.x)), y: Math.min(1 - h, Math.max(0, r.y)) }; }
/** Size that fits inside maxSide on its long side (never enlarges). */
export function fitSize(w, h, maxSide) { const k = Math.min(1, maxSide / Math.max(w, h)); return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }; }
export const SIZES = { original: 0, large: 2048, medium: 1280, small: 800 };
/** Next try when a JPEG is still too big: lower the quality first, then the size. @returns {{q:number,k:number}|null} */
export function nextTry(q, k) { if (q > 0.45) return { q: Math.max(0.4, q - 0.12), k }; if (k > 0.3) return { q: 0.6, k: k * 0.8 }; return null; }
/** Automatic levels: the dark and bright ends found in the picture (1% clipped each side) as {lb, lw} for adjustPixels (percent of 255). */
export function autoLevels(src) {
  const hist = new Uint32Array(256); let n = 0; for (let i = 0; i < src.length; i += 4) { hist[Math.round(0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2])]++; n++; }
  if (!n) return { lb: 0, lw: 100 }; let lo = 0, hi = 255, a = 0; for (; lo < 255; lo++) { a += hist[lo]; if (a > n * 0.01) break; } a = 0; for (; hi > 0; hi--) { a += hist[hi]; if (a > n * 0.01) break; }
  if (hi - lo < 32) return { lb: 0, lw: 100 }; return { lb: Math.round((lo / 255) * 100), lw: Math.round((hi / 255) * 100) };
}
export const CURVE_FLAT = [0, 0.25, 0.5, 0.75, 1];
export const isFlatCurve = (p) => !Array.isArray(p) || p.length !== 5 || p.every((v, i) => Math.abs(v - CURVE_FLAT[i]) < 0.005);
/** Tone curve through 5 points (inputs 0, 25, 50, 75, 100 %; outputs given, 0..1) -> 256-entry table. Smooth and never goes backwards (monotone cubic). */
export function curveLut(p) {
  const y = (Array.isArray(p) && p.length === 5 ? p : CURVE_FLAT).map((v) => Math.min(1, Math.max(0, Number(v) || 0))), n = 5, dx = 0.25, dl = [], m = [];
  for (let i = 0; i < n - 1; i++) dl.push((y[i + 1] - y[i]) / dx); m[0] = dl[0]; m[n - 1] = dl[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = dl[i - 1] * dl[i] <= 0 ? 0 : (dl[i - 1] + dl[i]) / 2;
  for (let i = 0; i < n - 1; i++) { if (dl[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; } const a = m[i] / dl[i], b = m[i + 1] / dl[i], s = a * a + b * b; if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * dl[i]; m[i + 1] = k * b * dl[i]; } }
  const lut = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) { const x = v / 255, i = Math.min(n - 2, Math.floor(x / dx)), tt = (x - i * dx) / dx, t2 = tt * tt, t3 = t2 * tt; lut[v] = 255 * (((2 * t3 - 3 * t2 + 1) * y[i]) + ((t3 - 2 * t2 + tt) * dx * m[i]) + ((-2 * t3 + 3 * t2) * y[i + 1]) + ((t3 - t2) * dx * m[i + 1])); }
  return lut;
}
