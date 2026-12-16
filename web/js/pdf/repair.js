// Tries to rescue a damaged PDF: first let pdf-lib read it leniently and write it out again (fixes broken cross-reference tables and stray objects),
// then (caller) falls back to rebuilding the readable pages as pictures. Never runs anything inside the file.
import { loadPdfLib } from './vendor.js';
/** @returns {Promise<{bytes:Uint8Array, pages:number}|null>} a cleaned copy, or null when pdf-lib cannot read it at all */
export async function repairPdf(bytes) {
  try {
    const { PDFDocument } = await loadPdfLib(), doc = await PDFDocument.load(bytes, { ignoreEncryption: true, throwOnInvalidObject: false, updateMetadata: false }), pages = doc.getPageCount();
    if (!pages) return null; doc.setProducer('pdfOS'); return { bytes: await doc.save({ useObjectStreams: false }), pages };
  } catch { return null; }
}
/** A damaged file that lost its ending (trailer, cross-reference table): find the catalog object by scanning and write a new ending, so a reader can rebuild the rest. Returns new bytes or null. */
export function withTrailer(bytes) {
  const s = new TextDecoder('latin1').decode(bytes); let root = null, max = 0, m; const re = /(\d{1,7})\s+(\d{1,5})\s+obj\b/g;
  while ((m = re.exec(s))) { max = Math.max(max, +m[1]); const end = s.indexOf('endobj', m.index), body = s.slice(m.index, end < 0 ? m.index + 600 : Math.min(end, m.index + 4000)); if (/\/Type\s*\/Catalog\b/.test(body)) root = `${m[1]} ${m[2]}`; }
  if (!root) return null;
  const tail = new TextEncoder().encode(`\ntrailer\n<< /Size ${max + 1} /Root ${root} R >>\nstartxref\n0\n%%EOF\n`), out = new Uint8Array(bytes.length + tail.length); out.set(bytes); out.set(tail, bytes.length); return out;
}
