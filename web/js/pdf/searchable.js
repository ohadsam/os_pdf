// PDF tools that rewrite a file into a new copy with pdf-lib: searchable scans (picture + invisible text), remove personal details, trim margins. Pure of the DOM.
import { loadPdfLib, loadFontkit, fontBytes } from './vendor.js';
import { toVisual } from './bidi.js';
const MM = 72 / 25.4;
/**
 * pages: [{bytes, type:'image/jpeg'|'image/png', w, h (pixels), page:[pointsW, pointsH], words:[{text,x0,y0,x1,y1}]}].
 * Each page shows the picture; the recognised words are drawn invisibly (opacity 0, the word's own size and place) so search and copy work. Text is kept in logical order.
 */
export async function searchablePdf(pages) {
  const { PDFDocument } = await loadPdfLib(), doc = await PDFDocument.create(); doc.registerFontkit(await loadFontkit()); doc.setProducer('pdfOS');
  const font = await doc.embedFont(await fontBytes(false), { subset: true });
  for (const p of pages) {
    const [W, H] = p.page, img = p.type === 'image/png' ? await doc.embedPng(p.bytes) : await doc.embedJpg(p.bytes), page = doc.addPage([W, H]), sx = W / p.w, sy = H / p.h;
    page.drawImage(img, { x: 0, y: 0, width: W, height: H });
    for (const w of p.words) {
      const size = Math.max(4, Math.min(72, (w.y1 - w.y0) * sy * 0.85)); let text = w.text; try { font.widthOfTextAtSize(text, size); } catch { text = text.replace(/[^ -~֐-׿]/g, ''); if (!text) continue; }
      page.drawText(toVisual(text), { x: w.x0 * sx, y: H - w.y1 * sy + (w.y1 - w.y0) * sy * 0.15, size, font, opacity: 0 });
    }
  }
  return doc.save();
}
/** A copy without author, title, subject, keywords, software and dates (also the XMP block). */
export async function stripMeta(bytes) {
  const { PDFDocument, PDFName } = await loadPdfLib(), doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: false }), epoch = new Date(0);
  doc.setTitle(''); doc.setAuthor(''); doc.setSubject(''); doc.setKeywords([]); doc.setCreator(''); doc.setProducer(''); doc.setCreationDate(epoch); doc.setModificationDate(epoch);
  doc.catalog.delete(PDFName.of('Metadata')); return doc.save({ updateFieldAppearances: false });
}
/** Margins in millimetres as seen on screen ({left,right,top,bottom}) -> a copy with every page's visible box shrunk. Throws 'bad-crop' when nothing would be left. */
export async function cropPages(bytes, mm) {
  const { PDFDocument } = await loadPdfLib(), doc = await PDFDocument.load(bytes, { updateMetadata: false }), d = { left: mm.left * MM, right: mm.right * MM, top: mm.top * MM, bottom: mm.bottom * MM };
  for (const page of doc.getPages()) {
    const r = ((page.getRotation().angle % 360) + 360) % 360, u = r === 90 ? { l: d.top, t: d.right, r: d.bottom, b: d.left } : r === 180 ? { l: d.right, r: d.left, t: d.bottom, b: d.top } : r === 270 ? { l: d.bottom, t: d.left, r: d.top, b: d.right } : { l: d.left, r: d.right, t: d.top, b: d.bottom };
    const m = page.getMediaBox(), x = m.x + u.l, y = m.y + u.b, w = m.width - u.l - u.r, h = m.height - u.t - u.b;
    if (!(w > 40 && h > 40)) throw new Error('bad-crop'); page.setCropBox(x, y, w, h);
  }
  return doc.save();
}
