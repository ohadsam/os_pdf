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
  const fonts = {}, fontOf = async (bold, italic) => (fonts[`${bold ? 'b' : 'r'}${italic ? 'i' : ''}`] ||= await doc.embedFont(await fontBytes(bold, italic), { subset: true })), sets = new Map();
  const pages = doc.getPages(), cache = new Map();
  for (const it of items) {
    const pg = pages[it.page - 1]; if (!pg) continue;
    const rot = ((pg.getRotation().angle % 360) + 360) % 360, { width: W0, height: H0 } = pg.getSize(), sw = rot % 180 ? H0 : W0, sh = rot % 180 ? W0 : H0; // size as the person sees it
    // visual (top-left) point -> unrotated PDF coordinates
    const map = (vx, vy) => (rot === 0 ? [vx, H0 - vy] : rot === 90 ? [vy, vx] : rot === 180 ? [W0 - vx, vy] : [W0 - vy, H0 - vx]);
    const vx = it.x * sw, vy = it.y * sh, rotate = degrees(rot); // a /Rotate n page shows its content turned n deg clockwise, so we turn our upright items n deg counter-clockwise
    if (it.kind === 'text') {
      const size = it.size, [r, g, b] = rgbOf(it.color), font = await fontOf(it.bold, it.italic), has = sets.get(font) || sets.set(font, new Set(font.getCharacterSet())).get(font);
      const lay = layoutText(it, (s) => font.widthOfTextAtSize([...s].map((c) => (has.has(c.codePointAt(0)) ? c : '?')).join(''), size), sw);
      const lh = lay.lineH; // patch behind the text (a replaced original line, or a highlight), underline and strike-through: thin rectangles turned like the text
      const box = (ax, ay, aw, ah, col) => { const [x, y] = map(vx + ax, vy + ay + ah); pg.drawRectangle({ x, y, width: aw, height: ah, color: col, borderWidth: 0, rotate }); };
      if (it.bg && /^#[0-9a-f]{6}$/i.test(it.bg)) { const [br, bgc, bb] = rgbOf(it.bg); box(0, 0, it.w > 0 ? it.w * sw : lay.width, lay.lines.length * lh + size * 0.1, rgb(br, bgc, bb)); }
      lay.lines.forEach((ln, i) => {
        const safe = [...ln.text].map((c) => (has.has(c.codePointAt(0)) ? c : '?')).join(''), [x, y] = map(vx + ln.x, vy + size * 0.97 + i * lay.lineH);
        if (safe.trim()) pg.drawText(safe, { x, y, size, font, color: rgb(r, g, b), rotate });
        const lw = font.widthOfTextAtSize(safe, size), by = size * 0.97 + i * lay.lineH; // baseline of this line, from the box top
        if (safe.trim() && it.underline) box(ln.x, by + size * 0.12, lw, Math.max(0.6, size / 16), rgb(r, g, b));
        if (safe.trim() && it.strike) box(ln.x, by - size * 0.3, lw, Math.max(0.6, size / 16), rgb(r, g, b));
      });
    } else if (it.kind === 'mark') {
      const [r, g, b] = rgbOf(it.color), color = rgb(r, g, b), pw = it.w * sw, ph = it.h * sh;
      const rect = (ax, ay, aw, ah, opts) => { const [x1, y1] = map(vx + ax, vy + ay), [x2, y2] = map(vx + ax + aw, vy + ay + ah); pg.drawRectangle({ x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1), ...opts }); };
      if (it.mark === 'hl') rect(0, 0, pw, ph, { color, opacity: 0.4, borderWidth: 0 });
      else if (it.mark === 'redact') rect(0, 0, pw, ph, { color: rgb(0, 0, 0), opacity: 1, borderWidth: 0 });
      else if (it.mark === 'ul') rect(0, ph - 1.4, pw, 1.4, { color, borderWidth: 0 });
      else if (it.mark === 'st') rect(0, ph / 2 - 0.7, pw, 1.4, { color, borderWidth: 0 });
      else if (it.mark === 'pen' && Array.isArray(it.pts)) for (let k = 1; k < it.pts.length; k++) { const [a, b2] = [it.pts[k - 1], it.pts[k]], [x1, y1] = map(vx + a[0] * pw, vy + a[1] * ph), [x2, y2] = map(vx + b2[0] * pw, vy + b2[1] * ph); pg.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 1.8, color, lineCap: 1 }); }
    } else if (it.kind === 'image' && it.data) {
      let img = cache.get(it.data); if (!img) { img = it.mime === 'image/jpeg' ? await doc.embedJpg(it.data) : await doc.embedPng(it.data); cache.set(it.data, img); }
      const w = it.w * sw, h = (w * img.height) / img.width, [x, y] = map(vx, vy + h);
      pg.drawImage(img, { x, y, width: w, height: h, rotate });
    }
  }
  doc.setProducer('pdfOS');
  return doc.save();
}
