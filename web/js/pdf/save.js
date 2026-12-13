// Applies the person's additions (text, signature/images, template items) to a PDF with pdf-lib and returns the bytes of a NEW file.
// Items use fractions of the page so they survive zoom: {page, x, y (top-left, 0..1), w (0..1 of page width), kind:'text'|'image', text, size (pt), color, bold, align, w (text box width, 0 = fit), data (PNG/JPEG bytes)}.
import { loadPdfLib, loadFontkit, fontBytes } from './vendor.js';
import { layoutText } from './textlayout.js';
const rgbOf = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) : [0, 0, 0]);
/** @param {Uint8Array} bytes @param {Array} items @returns {Promise<Uint8Array>} */
export async function applyItems(bytes, items) {
  const { PDFDocument, rgb, degrees } = await loadPdfLib();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false, throwOnInvalidObject: false });
  doc.registerFontkit(await loadFontkit());
  const fonts = {}, fontOf = async (bold) => (fonts[bold ? 'b' : 'r'] ||= await doc.embedFont(await fontBytes(bold), { subset: true })), sets = new Map();
  const pages = doc.getPages(), cache = new Map();
  for (const it of items) {
    const pg = pages[it.page - 1]; if (!pg) continue;
    const rot = ((pg.getRotation().angle % 360) + 360) % 360, { width: W0, height: H0 } = pg.getSize(), sw = rot % 180 ? H0 : W0, sh = rot % 180 ? W0 : H0; // size as the person sees it
    // visual (top-left) point -> unrotated PDF coordinates
    const map = (vx, vy) => (rot === 0 ? [vx, H0 - vy] : rot === 90 ? [vy, vx] : rot === 180 ? [W0 - vx, vy] : [W0 - vy, H0 - vx]);
    const vx = it.x * sw, vy = it.y * sh, rotate = degrees(rot); // a /Rotate n page shows its content turned n deg clockwise, so we turn our upright items n deg counter-clockwise
    if (it.kind === 'text') {
      const size = it.size, [r, g, b] = rgbOf(it.color), font = await fontOf(it.bold), has = sets.get(font) || sets.set(font, new Set(font.getCharacterSet())).get(font);
      const lay = layoutText(it, (s) => font.widthOfTextAtSize([...s].map((c) => (has.has(c.codePointAt(0)) ? c : '?')).join(''), size), sw);
      lay.lines.forEach((ln, i) => {
        const safe = [...ln.text].map((c) => (has.has(c.codePointAt(0)) ? c : '?')).join(''), [x, y] = map(vx + ln.x, vy + size * 0.97 + i * lay.lineH);
        if (safe.trim()) pg.drawText(safe, { x, y, size, font, color: rgb(r, g, b), rotate });
      });
    } else if (it.kind === 'image' && it.data) {
      let img = cache.get(it.data); if (!img) { img = it.mime === 'image/jpeg' ? await doc.embedJpg(it.data) : await doc.embedPng(it.data); cache.set(it.data, img); }
      const w = it.w * sw, h = (w * img.height) / img.width, [x, y] = map(vx, vy + h);
      pg.drawImage(img, { x, y, width: w, height: h, rotate });
    }
  }
  doc.setProducer('pdfOS');
  return doc.save();
}
