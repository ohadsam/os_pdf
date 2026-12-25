// Applies the person's additions (text, signature/images, template items) to a PDF with pdf-lib and returns the bytes of a NEW file.
// Items use fractions of the page so they survive zoom: {page, x, y (top-left, 0..1), w (0..1 of page width), kind:'text'|'image', text, size (pt), color, bold, align, w (text box width, 0 = fit), data (PNG/JPEG bytes)}.
import { loadPdfLib, loadFontkit, fontBytes } from './vendor.js';
import { layoutText } from './textlayout.js';
const rgbOf = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) : [0, 0, 0]);
/** The two barbs of an arrow head, as box fractions (computed in page units so the head is not squashed by the box shape). */
function arrowHead(a, c, pw, ph) { const dx = (c[0] - a[0]) * pw, dy = (c[1] - a[1]) * ph, l = Math.hypot(dx, dy) || 1, k = Math.min(14, l * 0.5), out = []; for (const sg of [1, -1]) { const g = (Math.PI / 6) * sg, rx = (dx / l) * Math.cos(g) - (dy / l) * Math.sin(g), ry = (dx / l) * Math.sin(g) + (dy / l) * Math.cos(g); out.push([c[0] - (rx * k) / (pw || 1), c[1] - (ry * k) / (ph || 1)]); } return out; }
/** @param {Uint8Array} bytes @param {Array} items @returns {Promise<Uint8Array>} */
export async function applyItems(bytes, items) {
  const { PDFDocument, rgb, degrees } = await loadPdfLib();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false, throwOnInvalidObject: false });
  doc.registerFontkit(await loadFontkit());
  const fonts = {}, fontOf = async (bold, italic, family = 'sans') => (fonts[`${family}${bold ? 'b' : 'r'}${italic ? 'i' : ''}`] ||= await doc.embedFont(await fontBytes(bold, italic, family), { subset: true })), sets = new Map();
  const pages = doc.getPages(), cache = new Map();
  for (const it of items) {
    const pg = pages[it.page - 1]; if (!pg) continue;
    const rot = ((pg.getRotation().angle % 360) + 360) % 360, { width: W0, height: H0 } = pg.getSize(), sw = rot % 180 ? H0 : W0, sh = rot % 180 ? W0 : H0; // size as the person sees it
    // visual (top-left) point -> unrotated PDF coordinates
    const map = (vx, vy) => (rot === 0 ? [vx, H0 - vy] : rot === 90 ? [vy, vx] : rot === 180 ? [W0 - vx, vy] : [W0 - vy, H0 - vx]);
    const vx = it.x * sw, vy = it.y * sh, rotate = degrees(rot); // a /Rotate n page shows its content turned n deg clockwise, so we turn our upright items n deg counter-clockwise
    if (it.kind === 'text') {
      const size = it.size, [r, g, b] = rgbOf(it.color), font = await fontOf(it.bold, it.italic, it.font), has = sets.get(font) || sets.set(font, new Set(font.getCharacterSet())).get(font);
      const lay = layoutText(it, (s) => font.widthOfTextAtSize([...s].map((c) => (has.has(c.codePointAt(0)) ? c : '?')).join(''), size), sw);
      const lh = lay.lineH; // patch behind the text (a replaced original line, or a highlight), underline and strike-through: thin rectangles turned like the text
      const box = (ax, ay, aw, ah, col) => { const [x, y] = map(vx + ax, vy + ay + ah); pg.drawRectangle({ x, y, width: aw, height: ah, color: col, borderWidth: 0, rotate }); };
      if (it.bg && /^#[0-9a-f]{6}$/i.test(it.bg)) { const [br, bgc, bb] = rgbOf(it.bg); box(0, 0, it.w > 0 ? it.w * sw : lay.width, Math.max(lay.lines.length * lh + size * 0.1, (it.minH || 0) * sh), rgb(br, bgc, bb)); }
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
      else if (it.mark === 'redact') { // a cover-up: rectangle, rounded rectangle or ellipse, in the chosen colour
        const fill = { color, opacity: 1, borderWidth: 0 };
        if (it.shape === 'ell') { const [x1, y1] = map(vx, vy), [x2, y2] = map(vx + pw, vy + ph); pg.drawEllipse({ x: (x1 + x2) / 2, y: (y1 + y2) / 2, xScale: Math.abs(x2 - x1) / 2, yScale: Math.abs(y2 - y1) / 2, ...fill }); }
        else if (it.shape === 'round') { const rr = Math.min(pw, ph) * 0.18; rect(rr, 0, pw - 2 * rr, ph, fill); rect(0, rr, pw, ph - 2 * rr, fill); for (const [cx, cy] of [[rr, rr], [pw - rr, rr], [rr, ph - rr], [pw - rr, ph - rr]]) { const [qx, qy] = map(vx + cx, vy + cy), [ex] = map(vx + cx + rr, vy + cy), [, ey] = map(vx + cx, vy + cy + rr); pg.drawEllipse({ x: qx, y: qy, xScale: Math.abs(ex - qx), yScale: Math.abs(ey - qy), ...fill }); } }
        else rect(0, 0, pw, ph, fill);
      }
      else if (it.mark === 'ul') rect(0, ph - 1.4, pw, 1.4, { color, borderWidth: 0 });
      else if (it.mark === 'st') rect(0, ph / 2 - 0.7, pw, 1.4, { color, borderWidth: 0 });
      else if (['pen', 'rpen', 'rect', 'ell', 'arrow'].includes(it.mark)) { // strokes made of short straight pieces; points are fractions of the mark's own box
        const th = it.mark === 'rpen' ? Math.min(40, Math.max(4, (+it.sw || 12) * 1.05)) : Math.min(12, Math.max(0.5, +it.sw || 1.8)), seg = (p, q) => { const [x1, y1] = map(vx + p[0] * pw, vy + p[1] * ph), [x2, y2] = map(vx + q[0] * pw, vy + q[1] * ph); pg.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: th, color, lineCap: 1 }); }, path = (pts) => { for (let k = 1; k < pts.length; k++) seg(pts[k - 1], pts[k]); };
        if ((it.mark === 'pen' || it.mark === 'rpen') && Array.isArray(it.pts)) path(it.pts);
        else if (it.mark === 'rect') path([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]);
        else if (it.mark === 'ell') path(Array.from({ length: 49 }, (_, k) => [0.5 + 0.5 * Math.cos((k / 48) * 2 * Math.PI), 0.5 + 0.5 * Math.sin((k / 48) * 2 * Math.PI)]));
        else if (it.mark === 'arrow' && Array.isArray(it.pts) && it.pts.length > 1) { const [a0, c0] = [it.pts[0], it.pts[it.pts.length - 1]], hd = arrowHead(a0, c0, pw, ph); path([a0, c0]); path([hd[0], c0, hd[1]]); }
      }
    } else if (it.kind === 'field') { // a real form field (text box or tick box) that any PDF reader can fill
      const form = doc.getForm(), w = Math.max(10, it.w * sw), h = Math.max(10, w / Math.max(0.3, it.ar || 4)), [ax, ay] = map(vx, vy), [bx, by] = map(vx + w, vy + h), box = { x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay) };
      let name = String(it.name || 'field').replace(/[^\w\u0590-\u05ff -]/g, '').slice(0, 40) || 'field', n = 1; const taken = new Set(form.getFields().map((f) => f.getName())); while (taken.has(name)) name = `${String(it.name || 'field').slice(0, 36)}-${++n}`;
      if (it.fkind === 'check') { const c = form.createCheckBox(name); c.addToPage(pg, { ...box, width: Math.min(box.width, box.height), height: Math.min(box.width, box.height), borderWidth: 1 }); } else { const f = form.createTextField(name); f.addToPage(pg, { ...box, borderWidth: 1, textColor: rgb(0, 0, 0) }); }
    } else if (it.kind === 'image' && it.data) {
      let img = cache.get(it.data); if (!img) { img = it.mime === 'image/jpeg' ? await doc.embedJpg(it.data) : await doc.embedPng(it.data); cache.set(it.data, img); }
      const w = it.w * sw, h = (w * img.height) / img.width, [x, y] = map(vx, vy + h);
      pg.drawImage(img, { x, y, width: w, height: h, rotate });
    }
  }
  doc.setProducer('pdfOS');
  return doc.save();
}
