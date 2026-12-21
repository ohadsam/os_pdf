// Picture retouching on raw RGBA pixels (Uint8ClampedArray, w x h). Pure: no DOM. Masks are Uint8Array(w*h), 0 = leave, 255 = affect.
// blur / mosaic a masked area, fill a masked area from its surroundings (remove a small object), cut out a plain background.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Mask of a rectangle or an ellipse inscribed in it (pixel coordinates, any corner order). */
export function shapeMask(w, h, x0, y0, x1, y1, ellipse = false) {
  const m = new Uint8Array(w * h), ax = clamp(Math.round(Math.min(x0, x1)), 0, w), bx = clamp(Math.round(Math.max(x0, x1)), 0, w), ay = clamp(Math.round(Math.min(y0, y1)), 0, h), by = clamp(Math.round(Math.max(y0, y1)), 0, h);
  const cx = (ax + bx) / 2, cy = (ay + by) / 2, rx = Math.max(0.5, (bx - ax) / 2), ry = Math.max(0.5, (by - ay) / 2);
  for (let y = ay; y < by; y++) for (let x = ax; x < bx; x++) if (!ellipse || ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) m[y * w + x] = 255;
  return m;
}
/** Mask of a round brush dragged along `pts` ([[x,y],...]) with radius r. */
export function brushMask(w, h, pts, r) {
  const m = new Uint8Array(w * h), step = Math.max(1, r / 2), disc = (cx, cy) => { for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) m[y * w + x] = 255; };
  for (let i = 0; i < pts.length; i++) { const [x, y] = pts[i]; disc(x, y); if (i) { const [px, py] = pts[i - 1], n = Math.ceil(Math.hypot(x - px, y - py) / step); for (let k = 1; k < n; k++) disc(px + ((x - px) * k) / n, py + ((y - py) * k) / n); } }
  return m;
}
export const maskCount = (m) => { let n = 0; for (let i = 0; i < m.length; i++) if (m[i]) n++; return n; };
/** Box blur (3 passes ~ gaussian) of all colour channels; alpha kept. */
export function blurCopy(d, w, h, r) {
  let a = Uint8ClampedArray.from(d), b = new Uint8ClampedArray(d.length); r = Math.max(1, Math.round(r));
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) { let s = 0, n = 0; const row = y * w * 4 + c; for (let x = -r; x <= r; x++) { const xx = clamp(x, 0, w - 1); s += a[row + xx * 4]; n++; } for (let x = 0; x < w; x++) { b[row + x * 4] = s / n; s += a[row + clamp(x + r + 1, 0, w - 1) * 4] - a[row + clamp(x - r, 0, w - 1) * 4]; } }
    for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let s = 0, n = 0; const col = x * 4 + c; for (let y = -r; y <= r; y++) { s += b[clamp(y, 0, h - 1) * w * 4 + col]; n++; } for (let y = 0; y < h; y++) { a[y * w * 4 + col] = s / n; s += b[clamp(y + r + 1, 0, h - 1) * w * 4 + col] - b[clamp(y - r, 0, h - 1) * w * 4 + col]; } }
  }
  for (let i = 3; i < a.length; i += 4) a[i] = d[i]; return a;
}
/** Mosaic copy: every block x block cell becomes its average colour. */
export function pixelCopy(d, w, h, block) {
  const o = Uint8ClampedArray.from(d), B = Math.max(2, Math.round(block));
  for (let by = 0; by < h; by += B) for (let bx = 0; bx < w; bx += B) {
    let r = 0, g = 0, b = 0, n = 0; const ye = Math.min(h, by + B), xe = Math.min(w, bx + B);
    for (let y = by; y < ye; y++) for (let x = bx; x < xe; x++) { const i = (y * w + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    r /= n; g /= n; b /= n; for (let y = by; y < ye; y++) for (let x = bx; x < xe; x++) { const i = (y * w + x) * 4; o[i] = r; o[i + 1] = g; o[i + 2] = b; }
  }
  return o;
}
/** Blur or mosaic only where the mask is set. Strength 1..10 scales with the picture size so the effect looks the same on every picture. */
export function hideArea(d, w, h, mask, mode = 'blur', strength = 5) {
  const unit = Math.max(w, h) / 400, fx = mode === 'mosaic' ? pixelCopy(d, w, h, 3 * strength * unit) : blurCopy(d, w, h, 1.5 * strength * unit), out = Uint8ClampedArray.from(d);
  for (let p = 0; p < mask.length; p++) if (mask[p]) { const i = p * 4; out[i] = fx[i]; out[i + 1] = fx[i + 1]; out[i + 2] = fx[i + 2]; }
  return out;
}
/** Fills the masked area from the pixels around it, layer by layer from the outside in, then smooths the patch a little. Meant for small objects (a spot, a wire, a date stamp). */
export function fillFromSurroundings(d, w, h, mask) {
  const out = Uint8ClampedArray.from(d), todo = Uint8Array.from(mask, (v) => (v ? 1 : 0)); let left = 0; for (let i = 0; i < todo.length; i++) if (todo[i]) left++;
  if (!left || left === todo.length) return out;
  const around = (x, y) => { let r = 0, g = 0, b = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if ((dx || dy) && xx >= 0 && yy >= 0 && xx < w && yy < h && !todo[yy * w + xx]) { const i = (yy * w + xx) * 4, k = dx && dy ? 1 : 2; r += out[i] * k; g += out[i + 1] * k; b += out[i + 2] * k; n += k; } } return n ? [r / n, g / n, b / n] : null; };
  while (left > 0) {
    const layer = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (todo[y * w + x]) { const c = around(x, y); if (c) layer.push([x, y, c]); }
    if (!layer.length) break; for (const [x, y, c] of layer) { const i = (y * w + x) * 4; out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = 255; todo[y * w + x] = 0; left--; }
  }
  const was = Uint8Array.from(mask, (v) => (v ? 1 : 0)); // soften: two averaging passes over the patch only
  for (let pass = 0; pass < 2; pass++) { const src = Uint8ClampedArray.from(out); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (was[y * w + x]) for (let c = 0; c < 3; c++) { let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += src[((y + dy) * w + x + dx) * 4 + c]; out[(y * w + x) * 4 + c] = s / 9; } }
  return out;
}
/** Makes a plain background transparent: the colour is read from the picture's edge, then every connected pixel close to it goes (soft edge). Returns {data, share} where share = part removed (0..1). */
export function cutOutBackground(d, w, h, tol = 40) {
  const px = [], edge = (x, y) => { const i = (y * w + x) * 4; px.push([d[i], d[i + 1], d[i + 2]]); };
  for (let x = 0; x < w; x++) { edge(x, 0); edge(x, h - 1); } for (let y = 1; y < h - 1; y++) { edge(0, y); edge(w - 1, y); }
  const med = (k) => px.map((p) => p[k]).sort((a, b) => a - b)[px.length >> 1], bg = [med(0), med(1), med(2)];
  const dist = (i) => Math.hypot(d[i] - bg[0], d[i + 1] - bg[1], d[i + 2] - bg[2]), gone = new Uint8Array(w * h), stack = [];
  const seed = (x, y) => { const p = y * w + x; if (!gone[p] && dist(p * 4) < tol) { gone[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { seed(x, 0); seed(x, h - 1); } for (let y = 0; y < h; y++) { seed(0, y); seed(w - 1, y); }
  while (stack.length) { const p = stack.pop(), x = p % w, y = (p / w) | 0; if (x > 0) seed(x - 1, y); if (x < w - 1) seed(x + 1, y); if (y > 0) seed(x, y - 1); if (y < h - 1) seed(x, y + 1); }
  const out = Uint8ClampedArray.from(d); let n = 0;
  for (let p = 0; p < gone.length; p++) { if (gone[p]) { out[p * 4 + 3] = 0; n++; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x; if (gone[p]) continue; let near = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && gone[yy * w + xx]) near = true; } if (near) { const k = clamp((dist(p * 4) - tol) / (tol * 0.6), 0, 1); out[p * 4 + 3] = Math.round(255 * Math.max(0.25, k)); } }
  return { data: out, share: n / (w * h) };
}
/** Clone stamp: copies the picture from (dx, dy) away onto a brush path, soft at the edge. Returns a new array. Pure. */
export function cloneStamp(d, w, h, pts, r, dx, dy) {
  const out = d.slice(), rr = Math.max(2, r); const done = new Float32Array(w * h);
  for (const [px, py] of pts) {
    const x0 = Math.max(0, Math.floor(px - rr)), x1 = Math.min(w - 1, Math.ceil(px + rr)), y0 = Math.max(0, Math.floor(py - rr)), y1 = Math.min(h - 1, Math.ceil(py + rr));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dist = Math.hypot(x - px, y - py); if (dist > rr) continue; const sx = Math.round(x + dx), sy = Math.round(y + dy); if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      const a = Math.min(1, (1 - dist / rr) * 2.5), k = y * w + x; if (a <= done[k]) continue; const wgt = (a - done[k]) / (1 - done[k] || 1); done[k] = a; const i = k * 4, j = (sy * w + sx) * 4;
      for (let c = 0; c < 3; c++) out[i + c] = out[i + c] + (d[j + c] - out[i + c]) * wgt;
    }
  }
  return out;
}
/** Auto heal: finds, around the brushed spot, the nearby patch whose surroundings look most like the spot's surroundings, copies it in and matches its colour to the edge. Pure; returns a new array. */
export function healSpot(d, w, h, mask) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return d.slice(); const bw = x1 - x0 + 1, bh = y1 - y0 + 1, R = 4;
  const ring = []; for (let y = Math.max(0, y0 - R); y <= Math.min(h - 1, y1 + R); y++) for (let x = Math.max(0, x0 - R); x <= Math.min(w - 1, x1 + R); x++) { const k = y * w + x; if (mask[k]) continue; let near = false; for (let dy = -R; dy <= R && !near; dy += 2) for (let dx = -R; dx <= R; dx += 2) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && mask[yy * w + xx]) { near = true; break; } } if (near) ring.push(k); }
  if (!ring.length) return d.slice(); const step = Math.max(1, Math.floor(ring.length / 400)), sample = ring.filter((_, i) => i % step === 0);
  const m = Math.max(bw, bh); let best = null;
  for (const mult of [1.3, 2, 3]) for (let a = 0; a < 16; a++) {
    const dx = Math.round(Math.cos((a * Math.PI) / 8) * m * mult), dy = Math.round(Math.sin((a * Math.PI) / 8) * m * mult); if (!dx && !dy) continue;
    if (x0 - R + dx < 0 || y0 - R + dy < 0 || x1 + R + dx >= w || y1 + R + dy >= h) continue;
    let bad = false, s = 0; for (const k of sample) { const px = k % w, py = (k - px) / w, sk = (py + dy) * w + px + dx; if (mask[sk]) { bad = true; break; } const i = k * 4, j = sk * 4; s += Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]); }
    if (!bad && (!best || s < best.s)) best = { s, dx, dy };
  }
  if (!best) return d.slice();
  const mean = [0, 0, 0], meanS = [0, 0, 0]; for (const k of sample) { const px = k % w, py = (k - px) / w, j = ((py + best.dy) * w + px + best.dx) * 4; for (let c = 0; c < 3; c++) { mean[c] += d[k * 4 + c]; meanS[c] += d[j + c]; } }
  const adj = mean.map((v, c) => (v - meanS[c]) / sample.length), out = d.slice();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * w + x; if (!mask[k]) continue; const j = ((y + best.dy) * w + x + best.dx) * 4; for (let c = 0; c < 3; c++) out[k * 4 + c] = Math.min(255, Math.max(0, d[j + c] + adj[c])); }
  return out;
}
