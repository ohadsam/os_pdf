// True redaction: the pages that carry black-out boxes are replaced by a picture of the page (boxes burned in), so the hidden text no longer exists in the file.
import { loadPdfLib } from './vendor.js';
import { openPdf, renderPage, pageSizes } from './engine.js';
/** @param {Uint8Array} bytes PDF that already has the black boxes drawn @param {Set<number>} pages 1-based @returns {Promise<Uint8Array>} */
export async function flattenPages(bytes, pages, onProgress) {
  const { PDFDocument } = await loadPdfLib(), doc = await openPdf(bytes), sizes = await pageSizes(doc), src = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false }), out = await PDFDocument.create(), canvas = document.createElement('canvas'); let done = 0;
  try {
    // a NEW document: removing a page from the old one would still leave its content stream (and the hidden text) in the saved file; Info, outline and attachments of the source are not carried over either
    const keep = sizes.map((_, i) => i).filter((i) => !pages.has(i + 1)), copied = new Map(), got = keep.length ? await out.copyPages(src, keep) : []; keep.forEach((i, k) => copied.set(i, got[k]));
    for (let i = 0; i < sizes.length; i++) {
      if (copied.has(i)) { out.addPage(copied.get(i)); continue; }
      const s = sizes[i]; await renderPage(doc, i + 1, canvas, Math.round((s.w * 200) / 72), 1);
      const blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('broken'))), 'image/jpeg', 0.9)), img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      out.addPage([s.w, s.h]).drawImage(img, { x: 0, y: 0, width: s.w, height: s.h }); onProgress?.(++done, pages.size);
    }
  } finally { canvas.width = canvas.height = 1; doc.destroy(); }
  out.setProducer('pdfOS'); return out.save();
}
