// Builds a print-ready PDF from the open file: chosen pages, paper size/orientation, several pages per sheet, colour / grayscale / black-and-white, quality (dpi), margins, borders.
// Colour + high quality keeps the original vector pages; everything else renders each page to a picture at the chosen dpi (so grayscale / B&W are exact on any printer).
import { loadPdfLib } from './vendor.js';
import { renderPage, pageSizes } from './engine.js';
import { planPrint, QUALITY, DEFAULTS } from './printplan.js';
function applyMode(canvas, mode) {
  if (mode === 'color') return; const ctx = canvas.getContext('2d', { willReadFrequently: true }), img = ctx.getImageData(0, 0, canvas.width, canvas.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2], v = mode === 'bw' ? (y < 168 ? 0 : 255) : y; d[i] = d[i + 1] = d[i + 2] = v; }
  ctx.putImageData(img, 0, 0);
}
const toBytes = (canvas, type, q) => new Promise((res, rej) => canvas.toBlob(async (b) => (b ? res(new Uint8Array(await b.arrayBuffer())) : rej(new Error('broken'))), type, q));
/** @param {object} doc pdf.js document @param {Uint8Array} bytes original bytes @param {object} o options (see DEFAULTS) @returns {Promise<{bytes:Uint8Array, sheets:number}>} Error('range') when the page list is unreadable */
export async function buildPrintPdf(doc, bytes, o, onProgress) {
  const opts = { ...DEFAULTS, ...o }, sizes = await pageSizes(doc), plan = planPrint(opts, sizes); if (!plan) throw new Error('range');
  const { PDFDocument, rgb } = await loadPdfLib(), out = await PDFDocument.create(), q = QUALITY[opts.quality] || QUALITY.normal;
  const vector = opts.color === 'color' && opts.quality === 'high'; let src = null;
  if (vector) { try { src = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false }); } catch { src = null; } }
  const canvas = document.createElement('canvas'), embeds = new Map(); let done = 0; const total = plan.sheets.reduce((s, x) => s + x.cells.length, 0);
  for (const sh of plan.sheets) {
    const page = out.addPage([plan.sheet.w, plan.sheet.h]);
    for (const c of sh.cells) {
      const y = plan.sheet.h - c.y - c.h; // top-left -> PDF origin
      const sp = src && src.getPage(c.page - 1), canVector = sp && sp.getRotation().angle === 0; // a rotated page is rendered instead (embedding would lose its rotation)
      if (canVector) { let e = embeds.get(c.page); if (!e) { e = await out.embedPage(sp); embeds.set(c.page, e); } page.drawPage(e, { x: c.x, y, width: c.w, height: c.h }); }
      else {
        await renderPage(doc, c.page, canvas, Math.max(200, Math.round((c.w * q.dpi) / 72)), 1); applyMode(canvas, opts.color);
        const png = opts.color === 'bw', img = png ? await out.embedPng(await toBytes(canvas, 'image/png')) : await out.embedJpg(await toBytes(canvas, 'image/jpeg', q.jpeg));
        page.drawImage(img, { x: c.x, y, width: c.w, height: c.h });
      }
      if (opts.border && sh.cells.length > 1) page.drawRectangle({ x: c.x, y, width: c.w, height: c.h, borderColor: rgb(0.55, 0.55, 0.55), borderWidth: 0.5 });
      onProgress?.(++done, total);
    }
  }
  canvas.width = canvas.height = 1; out.setProducer('pdfOS');
  return { bytes: await out.save(), sheets: plan.sheets.length, landscape: plan.sheet.landscape };
}
