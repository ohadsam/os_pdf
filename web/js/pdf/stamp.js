// Page numbers, header/footer text and a diagonal watermark, drawn onto every page (or a range) of a NEW copy. Hebrew and English text use the same layout as the editor.
import { loadPdfLib, loadFontkit, fontBytes } from './vendor.js';
import { layoutText } from './textlayout.js';
export const POSITIONS = ['bl', 'bc', 'br', 'tl', 'tc', 'tr'];
export const NUMBER_FORMATS = ['n', 'n/N', 'page', 'bates'];
export const STAMP_WORDS = ['draft', 'confidential', 'copy', 'paid', 'approved'];
/** The number text: n, "n / N", or "Page n of N" (he: "עמוד n מתוך N"). Pure. */
export const numberText = (fmt, n, total, lang = 'en', prefix = '') => (fmt === 'bates' ? `${String(prefix).replace(/[^\w.-]/g, '').slice(0, 12)}${String(n).padStart(6, '0')}` : fmt === 'n/N' ? `${n} / ${total}` : fmt === 'page' ? (lang === 'he' ? `עמוד ${n} מתוך ${total}` : `Page ${n} of ${total}`) : String(n));
/** @param {Uint8Array} bytes @param {{numbers?:{pos:string,fmt:string,start?:number}, header?:string, footer?:string, watermark?:string, lang?:string}} o */
export async function stampPdf(bytes, o) {
  const { PDFDocument, rgb, degrees } = await loadPdfLib(), doc = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false, throwOnInvalidObject: false });
  doc.registerFontkit(await loadFontkit()); const font = await doc.embedFont(await fontBytes(false), { subset: true }), has = new Set(font.getCharacterSet()), pages = doc.getPages(), total = pages.length;
  const safe = (s) => [...s].map((c) => (has.has(c.codePointAt(0)) ? c : '?')).join('');
  const put = (pg, text, size, pos, color = rgb(0.2, 0.2, 0.2)) => { // draws one line at a corner/centre of the page as the person sees it (rotation-aware)
    const rot = ((pg.getRotation().angle % 360) + 360) % 360, { width: W0, height: H0 } = pg.getSize(), sw = rot % 180 ? H0 : W0, sh = rot % 180 ? W0 : H0, m = 28;
    const lay = layoutText({ text, size, align: 'left', w: 0 }, (s) => font.widthOfTextAtSize(safe(s), size), sw), ln = lay.lines[0]; if (!ln || !ln.text.trim()) return;
    const vx = pos[1] === 'l' ? m : pos[1] === 'r' ? sw - m - lay.width : (sw - lay.width) / 2, vy = pos[0] === 't' ? m : sh - m - size * 0.2;
    const map = (x, y) => (rot === 0 ? [x, H0 - y] : rot === 90 ? [y, x] : rot === 180 ? [W0 - x, y] : [W0 - y, H0 - x]); const [x, y] = map(vx, vy);
    pg.drawText(safe(ln.text), { x, y, size, font, color, rotate: degrees(rot) });
  };
  pages.forEach((pg, i) => {
    if (o.header) put(pg, o.header, 10, o.numbers && o.numbers.pos === 'tc' ? 'tl' : 'tc'); if (o.footer) put(pg, o.footer, 10, o.numbers && o.numbers.pos === 'bc' ? 'bl' : 'bc');
    if (o.numbers) put(pg, numberText(o.numbers.fmt, i + (o.numbers.start || 1), total + (o.numbers.start || 1) - 1, o.lang, o.numbers.prefix), 11, POSITIONS.includes(o.numbers.pos) ? o.numbers.pos : 'bc');
    if (o.watermark) { const { width: W, height: H } = pg.getSize(), size = Math.min(W, H) / 6, lay = layoutText({ text: o.watermark, size, align: 'left', w: 0 }, (s) => font.widthOfTextAtSize(safe(s), size), W), ln = lay.lines[0]; if (ln?.text.trim()) { const a = Math.atan2(H, W) * 0.9; pg.drawText(safe(ln.text), { x: W / 2 - (lay.width / 2) * Math.cos(a), y: H / 2 - (lay.width / 2) * Math.sin(a) - size / 3, size, font, color: rgb(0.6, 0.6, 0.6), opacity: 0.28, rotate: degrees((a * 180) / Math.PI) }); } }
  });
  doc.setProducer('pdfOS'); return doc.save();
}
