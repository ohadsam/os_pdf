// Finds blank and duplicate pages. Pure maths on tiny grey pictures of each page (no DOM), plus one runner that renders the pages small.
import { renderPage } from './engine.js';
const SIDE = 96, INK = 200;
/** @param {Uint8ClampedArray|number[]} rgba pixels of a page picture @returns {{ink:number, hash:string}} share of dark pixels and a 64-bit difference hash */
export function signature(rgba, w, h) {
  const gray = new Float32Array(w * h); let dark = 0;
  for (let i = 0; i < w * h; i++) { const g = 0.3 * rgba[i * 4] + 0.59 * rgba[i * 4 + 1] + 0.11 * rgba[i * 4 + 2]; gray[i] = g; if (g < INK) dark++; }
  const cell = (cx, cy) => { let s = 0, n = 0; for (let y = Math.floor((cy * h) / 8); y < Math.floor(((cy + 1) * h) / 8); y++) for (let x = Math.floor((cx * w) / 9); x < Math.floor(((cx + 1) * w) / 9); x++) { s += gray[y * w + x]; n++; } return n ? s / n : 255; };
  let hash = ''; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) hash += cell(x, y) > cell(x + 1, y) ? '1' : '0';
  return { ink: dark / (w * h), hash };
}
const ham = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };
/** Pages (0-based) that are blank, and later pages that repeat an earlier one. A page with real content is never both. */
export function analyze(sigs, { blankInk = 0.002, dupBits = 2 } = {}) {
  const blank = [], dupes = [];
  sigs.forEach((s, i) => { if (s.ink < blankInk) { blank.push(i); return; } for (let j = 0; j < i; j++) if (sigs[j].ink >= blankInk && ham(s.hash, sigs[j].hash) <= dupBits && Math.abs(s.ink - sigs[j].ink) < 0.02) { dupes.push(i); return; } });
  return { blank, dupes };
}
/** Renders each page small and measures it. @returns {Promise<{ink:number,hash:string}[]>} */
export async function pageSignatures(pdf, onProgress) {
  const out = [];
  for (let n = 1; n <= pdf.numPages; n++) { const c = document.createElement('canvas'); c.setAttribute('dir', 'ltr'); await renderPage(pdf, n, c, SIDE, 1); out.push(signature(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height)); onProgress?.(n, pdf.numPages); }
  return out;
}
