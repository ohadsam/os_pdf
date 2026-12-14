// True redaction: the pages that carry black-out boxes are replaced by a picture of the page (boxes burned in), so the hidden text no longer exists in the file.
import { loadPdfLib } from './vendor.js';
import { openPdf, renderPage, pageSizes } from './engine.js';
/** @param {Uint8Array} bytes PDF that already has the black boxes drawn @param {Set<number>} pages 1-based @returns {Promise<Uint8Array>} */
export async function flattenPages(bytes, pages, onProgress) {
  const { PDFDocument } = await loadPdfLib(), doc = await openPdf(bytes), sizes = await pageSizes(doc), out = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false }), canvas = document.createElement('canvas'); let done = 0;
  try {
    for (const n of [...pages].sort((a, b) => a - b)) {
      const s = sizes[n - 1]; if (!s) continue; await renderPage(doc, n, canvas, Math.round((s.w * 200) / 72), 1);
      const blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('broken'))), 'image/jpeg', 0.9)), img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      out.removePage(n - 1); const pg = out.insertPage(n - 1, [s.w, s.h]); pg.drawImage(img, { x: 0, y: 0, width: s.w, height: s.h }); onProgress?.(++done, pages.size);
    }
  } finally { canvas.width = canvas.height = 1; doc.destroy(); }
  out.setProducer('pdfOS'); return out.save();
}
