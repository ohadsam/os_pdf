// Browser-side image helpers: downscale a picked picture to a small PNG/JPEG data URL that fits a template, crop transparent margins of a drawing.
import { MAX_IMG_CHARS } from '../templates.js';
import { checkImage } from '../convert/scan.js';
import { inkAlpha } from '../pdf/inkclean.js';
export async function fileToDataUrl(file, maxDim = 700) {
  if (!/^image\/(png|jpeg)$/.test(file.type) && !/\.(png|jpe?g)$/i.test(file.name)) throw new Error('type');
  checkImage(new Uint8Array(await file.slice(0, 4194304).arrayBuffer())); // refuse a decompression bomb before decoding
  const bmp = await createImageBitmap(file), png = /png$/i.test(file.type) || /\.png$/i.test(file.name);
  for (let dim = maxDim; dim >= 200; dim = Math.floor(dim * 0.7)) {
    const k = Math.min(1, dim / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    const g = c.getContext('2d'); if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.85); if (url.length <= MAX_IMG_CHARS) { bmp.close?.(); return url; }
  }
  bmp.close?.(); throw new Error('big');
}
/** Crop a canvas to its inked area (+ margin) and return a PNG data URL, or null when empty. */
export function cropInk(canvas, margin = 8) {
  const g = canvas.getContext('2d'), { width: w, height: hgt } = canvas, d = g.getImageData(0, 0, w, hgt).data; let x0 = w, y0 = hgt, x1 = -1, y1 = -1;
  for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - margin); y0 = Math.max(0, y0 - margin); x1 = Math.min(w - 1, x1 + margin); y1 = Math.min(hgt - 1, y1 + margin);
  const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1; out.getContext('2d').drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  const k = Math.min(1, 600 / out.width); if (k < 1) { const s = document.createElement('canvas'); s.width = Math.round(out.width * k); s.height = Math.round(out.height * k); s.getContext('2d').drawImage(out, 0, 0, s.width, s.height); return s.toDataURL('image/png'); }
  return out.toDataURL('image/png');
}

/** A photo of a signature on paper -> transparent PNG data URL with only the ink, or null when no ink was found. */
export async function signatureFromPhoto(file) {
  checkImage(new Uint8Array(await file.slice(0, 4194304).arrayBuffer()));
  const bmp = await createImageBitmap(file), k = Math.min(1, 1100 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  const img = g.getImageData(0, 0, c.width, c.height), share = inkAlpha(img.data, c.width * c.height); if (share < 0.0004 || share > 0.4) return null; g.putImageData(img, 0, 0); return cropInk(c);
}
