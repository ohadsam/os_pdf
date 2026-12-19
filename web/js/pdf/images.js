// Pictures inside a PDF: list them, take them out as files, put another picture in the same place. Works with pdf-lib objects; no DOM.
// JPEG pictures come out untouched. Flate pictures in plain grey / RGB are rebuilt as raw samples (the screen turns them into PNG). Anything else (CMYK, indexed, JPEG 2000, masks) is counted as "skipped".
const filterNames = (lib, dict) => { const f = dict.get(lib.PDFName.of('Filter')); if (!f) return []; const arr = f instanceof lib.PDFArray ? f.asArray() : [f]; return arr.map((x) => String(x).replace('/', '')); };
const num = (lib, dict, k) => { const v = dict.lookup?.(lib.PDFName.of(k)); return v instanceof lib.PDFNumber ? v.asNumber() : undefined; };
function unpredict(d, w, bpp, rows, pred) { // PNG predictors (10..15) undone, TIFF predictor 2 unsupported
  if (pred < 10) return d; const stride = w * bpp, out = new Uint8Array(stride * rows);
  for (let r = 0; r < rows; r++) { const f = d[r * (stride + 1)], src = r * (stride + 1) + 1, dst = r * stride;
    for (let i = 0; i < stride; i++) { const x = d[src + i], a = i >= bpp ? out[dst + i - bpp] : 0, b = r ? out[dst - stride + i] : 0, c = r && i >= bpp ? out[dst - stride + i - bpp] : 0; let v = x;
      if (f === 1) v = x + a; else if (f === 2) v = x + b; else if (f === 3) v = x + ((a + b) >> 1); else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); } out[dst + i] = v & 255; } }
  return out;
}
/** @returns {Promise<{items:object[], skipped:number}>} items: {page (1-based), name, w, h, kind:'jpg'|'raw', bytes, cs?:'gray'|'rgb'} */
export async function listImages(lib, bytes, unzlib, { max = 300 } = {}) {
  const doc = await lib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }), items = [], seen = new Set(); let skipped = 0;
  const pages = doc.getPages();
  for (let pi = 0; pi < pages.length && items.length < max; pi++) {
    const res = pages[pi].node.Resources(), xo = res?.lookup(lib.PDFName.of('XObject')); if (!(xo instanceof lib.PDFDict)) continue;
    for (const [key, ref] of xo.entries()) {
      const obj = xo.lookup(key); if (!(obj instanceof lib.PDFRawStream) || String(obj.dict.get(lib.PDFName.of('Subtype'))) !== '/Image') continue;
      const id = ref?.toString?.() || `${pi}${key}`; if (seen.has(id)) continue; seen.add(id);
      const d = obj.dict, w = num(lib, d, 'Width'), hh = num(lib, d, 'Height'), fl = filterNames(lib, d), cs = String(d.lookup(lib.PDFName.of('ColorSpace')) ?? ''), bpc = num(lib, d, 'BitsPerComponent') || 8, name = String(key).replace('/', '');
      if (!w || !hh) { skipped++; continue; }
      if (fl.length === 1 && fl[0] === 'DCTDecode' && !/CMYK/.test(cs)) { items.push({ page: pi + 1, name, w, h: hh, kind: 'jpg', bytes: obj.contents, id }); continue; }
      if (fl.length === 1 && fl[0] === 'FlateDecode' && bpc === 8 && /^\/Device(Gray|RGB)$/.test(cs) && !d.get(lib.PDFName.of('Mask'))) {
        try { const comps = cs === '/DeviceGray' ? 1 : 3, parms = d.lookup(lib.PDFName.of('DecodeParms')), pred = parms instanceof lib.PDFDict ? num(lib, parms, 'Predictor') || 1 : 1, raw = unzlib(obj.contents), data = unpredict(raw, w, comps, hh, pred); if (data.length < w * hh * comps) throw new Error('short'); items.push({ page: pi + 1, name, w, h: hh, kind: 'raw', cs: comps === 1 ? 'gray' : 'rgb', bytes: data.subarray(0, w * hh * comps), id }); } catch { skipped++; }
        continue;
      }
      skipped++;
    }
  }
  return { items, skipped };
}
/** Raw samples -> RGBA for a canvas. */
export function rawToRgba(it) { const o = new Uint8ClampedArray(it.w * it.h * 4); for (let i = 0, p = 0; i < it.w * it.h; i++, p += 4) { if (it.cs === 'gray') { o[p] = o[p + 1] = o[p + 2] = it.bytes[i]; } else { o[p] = it.bytes[i * 3]; o[p + 1] = it.bytes[i * 3 + 1]; o[p + 2] = it.bytes[i * 3 + 2]; } o[p + 3] = 255; } return o; }
/** Puts another JPEG/PNG where picture `name` is drawn on `page` (the place and size on the page stay; the picture is stretched to fit that place). */
export async function replaceImage(lib, bytes, page, name, newBytes, mime) {
  const doc = await lib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }), pg = doc.getPages()[page - 1]; if (!pg) throw new Error('page');
  const res = pg.node.Resources(), xo = res?.lookup(lib.PDFName.of('XObject')); if (!(xo instanceof lib.PDFDict) || !xo.get(lib.PDFName.of(name))) throw new Error('image');
  const img = mime === 'image/png' ? await doc.embedPng(newBytes) : await doc.embedJpg(newBytes); xo.set(lib.PDFName.of(name), img.ref);
  return doc.save();
}
