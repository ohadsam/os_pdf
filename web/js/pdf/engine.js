// Reads PDFs through pdf.js with the safest options: no script/XFA/eval, bounded size, parsing in a worker, no network (CSP). Must not write PDFs.
import { loadPdfjs } from './vendor.js';
export const MAX_BYTES = 120 * 1024 * 1024, MAX_PAGES = 2000, MAX_PIXELS = 16e6;
const SAFE = { isEvalSupported: false, enableXfa: false, disableAutoFetch: true, disableStream: true, useSystemFonts: false, stopAtErrors: false, verbosity: 0, maxImageSize: MAX_PIXELS, cMapPacked: true };
export const isPdf = (b) => b.length > 8 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF
/** Opens bytes. `askPassword(retry)` -> Promise<string|null>. Throws Error('not-pdf' | 'too-big' | 'password' | 'broken'). */
export async function openPdf(bytes, askPassword) {
  if (bytes.length > MAX_BYTES) throw new Error('too-big');
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  if (!head.includes('%PDF')) throw new Error('not-pdf');
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: bytes.slice(), standardFontDataUrl: new URL('../../vendor/pdfjs/standard_fonts/', import.meta.url).href, ...SAFE });
  task.onPassword = async (cb, reason) => { const pw = askPassword ? await askPassword(reason === 2) : null; if (pw == null) { task.destroy(); return; } cb(pw); };
  let doc;
  try { doc = await task.promise; } catch (e) { throw new Error(e?.name === 'PasswordException' ? 'password' : 'broken'); }
  if (doc.numPages > MAX_PAGES) { doc.destroy(); throw new Error('too-big'); }
  return doc;
}
/** Renders a page into a canvas at the requested CSS width; returns the viewport (points -> px). */
export async function renderPage(doc, n, canvas, cssWidth, dpr = Math.min(devicePixelRatio || 1, 2)) {
  const page = await doc.getPage(n), v1 = page.getViewport({ scale: 1 });
  let scale = (cssWidth / v1.width) * dpr; const px = v1.width * v1.height * scale * scale; if (px > MAX_PIXELS) scale *= Math.sqrt(MAX_PIXELS / px);
  const vp = page.getViewport({ scale });
  canvas.setAttribute('dir', 'ltr'); canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height); // a canvas inherits the page direction (RTL) and pdf.js glyph placement then drifts
  const task = page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport: vp, background: '#ffffff', annotationMode: 1 });
  await task.promise; page.cleanup();
  return { w: v1.width, h: v1.height, rotate: page.rotate };
}
/** Page sizes in points (after rotation), for layout before rendering. */
export async function pageSizes(doc) {
  const out = []; for (let i = 1; i <= doc.numPages; i++) { const p = await doc.getPage(i), v = p.getViewport({ scale: 1 }); out.push({ w: v.width, h: v.height }); p.cleanup(); }
  return out;
}
/** Text items with positions (y from the page top) for field detection and search. */
export async function textItems(doc, pages = [...Array(doc.numPages).keys()].map((i) => i + 1)) {
  const out = [];
  for (const n of pages) {
    const p = await doc.getPage(n), v = p.getViewport({ scale: 1 }), tc = await p.getTextContent();
    for (const it of tc.items) if (it.str && it.str.trim()) out.push({ str: it.str, x: it.transform[4], y: v.height - it.transform[5], w: it.width, h: it.height, page: n });
    p.cleanup();
  }
  return out;
}
/** Form (AcroForm) text widgets: [{name, alt, x,y,w,h, page}] with y from the page top. */
export async function widgets(doc) {
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const p = await doc.getPage(n), v = p.getViewport({ scale: 1 });
    for (const a of await p.getAnnotations()) if (a.subtype === 'Widget' && (a.fieldType === 'Tx' || a.fieldType === 'Sig') && a.rect && !a.readOnly) { const [x1, y1, x2, y2] = a.rect; out.push({ name: a.fieldName || '', alt: a.alternativeText || '', type: a.fieldType, page: n, x: Math.min(x1, x2), y: v.height - Math.max(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) }); }
    p.cleanup();
  }
  return out;
}
/** Every page as a JPEG/PNG blob (for "PDF to images" and the safe flattened copy). */
export async function pagesToBlobs(doc, { width = 1240, type = 'image/jpeg', quality = 0.88, onProgress, only = null } = {}) {
  const out = [], c = document.createElement('canvas'), list = only || Array.from({ length: doc.numPages }, (_, k) => k + 1);
  for (const i of list) {
    const info = await renderPage(doc, i, c, width, 1);
    out.push({ blob: await new Promise((r) => c.toBlob(r, type, quality)), w: info.w, h: info.h }); onProgress?.(out.length, list.length);
  }
  c.width = c.height = 1; return out;
}
const textCache = new WeakMap();
/** The text of page n as one string (line ends kept), cached per document: reading aloud, comparing and OCR-free search all reuse it. */
export async function pageText(doc, n) {
  let m = textCache.get(doc); if (!m) textCache.set(doc, (m = new Map())); if (m.has(n)) return m.get(n);
  const p = await doc.getPage(n), c = await p.getTextContent(); p.cleanup();
  const s = c.items.map((i) => i.str + (i.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ').trim(); m.set(n, s); return s;
}
