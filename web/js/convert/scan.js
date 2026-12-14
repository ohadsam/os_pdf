// Scan to PDF: turns phone photos of paper into clean pages. The maths is pure (levels + Otsu threshold on a gray histogram); the canvas part only moves pixels.
export const MODES = ['photo', 'document', 'bw'];
export const MAX_PIXELS_IN = 100e6;
/** Width and height from the file header (PNG IHDR / JPEG SOF) without decoding - so a "decompression bomb" is refused before the browser allocates memory. null = unreadable. */
export function imageSize(b) {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { w: ((b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19]) >>> 0, h: ((b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]) >>> 0 };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) { let o = 2; while (o + 9 < b.length) { if (b[o] !== 0xff) { o++; continue; } const m = b[o + 1]; if (m === 0xff) { o++; continue; } if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: (b[o + 5] << 8) | b[o + 6], w: (b[o + 7] << 8) | b[o + 8] }; o += 2 + ((b[o + 2] << 8) | b[o + 3]); } }
  return null;
}
export function checkImage(b) { const s = imageSize(b); if (!s || !s.w || !s.h || s.w * s.h > MAX_PIXELS_IN) throw new Error('too-big'); return s; }
/** 256-bin histogram of luma from RGBA data. */
export function histogram(d) { const h = new Uint32Array(256); for (let i = 0; i < d.length; i += 4) h[Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])]++; return h; }
/** Black and white points: the 1st and 99th percentile of brightness (stretches a grey, shadowed page to full range). */
export function levels(hist) { const total = hist.reduce((a, b) => a + b, 0) || 1; let acc = 0, lo = 0, hi = 255; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc / total >= 0.01) { lo = i; break; } } acc = 0; for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc / total >= 0.01) { hi = i; break; } } return hi - lo < 24 ? { lo: 0, hi: 255 } : { lo, hi }; }
/** Otsu's threshold (best split between ink and paper). */
export function otsu(hist) { const total = hist.reduce((a, b) => a + b, 0); let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i]; let wB = 0, sB = 0, best = 0, th = 128; for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = total - wB; if (!wF) break; sB += i * hist[i]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; th = i; } } return th; }
/** In place: 'photo' keeps colours, 'document' = gray + stretched levels (white paper), 'bw' = ink on white. @param {Uint8ClampedArray} d RGBA */
export function enhance(d, mode) {
  if (mode === 'photo') return d;
  const hist = histogram(d), { lo, hi } = levels(hist), th = mode === 'bw' ? otsu(hist) : 0, span = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) {
    const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; let v = Math.min(255, Math.max(0, ((y - lo) / span) * 255)); if (mode === 'bw') v = y < Math.max(th * 0.92, lo + 8) ? 0 : 255;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  return d;
}
/** Picture bytes -> enhanced JPEG bytes (max 2200 px on the long side). Browser only. */
export async function enhanceImage(bytes, mime, mode) {
  checkImage(bytes);
  const bmp = await createImageBitmap(new Blob([bytes], { type: mime })), k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  if (mode !== 'photo') { const im = ctx.getImageData(0, 0, c.width, c.height); enhance(im.data, mode); ctx.putImageData(im, 0, 0); }
  const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('broken'))), 'image/jpeg', mode === 'bw' ? 0.8 : 0.85)); c.width = c.height = 1; return new Uint8Array(await blob.arrayBuffer());
}
