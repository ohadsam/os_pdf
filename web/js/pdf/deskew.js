// Straightening a crooked scan: finds the small turn (-6..6 degrees) that makes the text lines most horizontal. Pure: works on a grey picture.
/** @param {Uint8Array} gray w*h @returns {{angle:number, gain:number}} angle in degrees to turn the picture by (clockwise positive), gain = how much sharper the lines get (1 = no change) */
export function skewAngle(gray, w, h, maxDeg = 6) {
  const k = Math.min(1, 700 / Math.max(w, h)), pts = []; let sum = 0; for (let i = 0; i < gray.length; i++) sum += gray[i]; const thr = Math.min(200, (sum / gray.length) * 0.75);
  for (let y = 0; y < h; y += Math.max(1, Math.round(1 / k))) for (let x = 0; x < w; x += Math.max(1, Math.round(1 / k))) if (gray[y * w + x] < thr) pts.push([(x - w / 2) * k, (y - h / 2) * k]);
  if (pts.length < 200) return { angle: 0, gain: 1 };
  const rows = Math.ceil(Math.hypot(w, h) * k) + 4, score = (deg) => { const a = (deg * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a), hist = new Float64Array(rows); for (const [x, y] of pts) { const yy = Math.round(-x * s + y * c + rows / 2); if (yy >= 0 && yy < rows) hist[yy]++; } let q = 0; for (let i = 0; i < rows; i++) q += hist[i] * hist[i]; return q; };
  const base = score(0); let best = 0, bs = base; for (let d = -maxDeg; d <= maxDeg; d += 0.5) { const q = score(d); if (q > bs) { bs = q; best = d; } }
  for (let d = best - 0.5; d <= best + 0.5; d += 0.1) { const q = score(d); if (q > bs) { bs = q; best = d; } }
  return { angle: Math.round(best * 10) / 10, gain: bs / Math.max(1, base) };
}
