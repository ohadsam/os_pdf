// Trim the empty margins of every page by itself: find where each page has ink, keep a small border around it, and set that as the page's crop box. Pure maths + one pdf-lib step.
/** Where the ink is, as fractions of the picture {l,t,r,b} = margins to cut; null for a blank page. `thr` = how dark counts as ink. */
export function contentMargins(rgba, w, h, thr = 235) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if ((rgba[i] * 3 + rgba[i + 1] * 6 + rgba[i + 2]) / 10 < thr) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (x1 < 0) return null; return { l: x0 / w, t: y0 / h, r: (w - 1 - x1) / w, b: (h - 1 - y1) / h };
}
/** Adds a border (fraction of the page, default 2%) and never cuts more than `maxCut` (default 40%) from a side. */
export function withBorder(m, border = 0.02, maxCut = 0.4) { const f = (v) => Math.min(maxCut, Math.max(0, v - border)); return { l: f(m.l), t: f(m.t), r: f(m.r), b: f(m.b) }; }
/** One set of margins for the whole file: the smallest cut on each side, so nothing on any page is lost. Blank pages (null) are ignored. */
export function sharedMargins(list) { const a = list.filter(Boolean); if (!a.length) return null; return { l: Math.min(...a.map((m) => m.l)), t: Math.min(...a.map((m) => m.t)), r: Math.min(...a.map((m) => m.r)), b: Math.min(...a.map((m) => m.b)) }; }
/** Sets every page's crop box from margins (fractions of the page as it is shown; one entry per page, null = leave alone). Returns the new file bytes. */
export async function applyMargins(lib, bytes, margins) {
  const doc = await lib.PDFDocument.load(bytes, { updateMetadata: false });
  doc.getPages().forEach((page, i) => {
    const m = margins[i]; if (!m) return; const rot = ((page.getRotation().angle % 360) + 360) % 360, box = page.getMediaBox(), dw = rot % 180 ? box.height : box.width, dh = rot % 180 ? box.width : box.height, d = { left: m.l * dw, right: m.r * dw, top: m.t * dh, bottom: m.b * dh };
    const u = rot === 90 ? { l: d.top, t: d.right, r: d.bottom, b: d.left } : rot === 180 ? { l: d.right, r: d.left, t: d.bottom, b: d.top } : rot === 270 ? { l: d.bottom, t: d.left, r: d.top, b: d.right } : { l: d.left, r: d.right, t: d.top, b: d.bottom };
    const x = box.x + u.l, y = box.y + u.b, w = box.width - u.l - u.r, hh = box.height - u.t - u.b; if (w > 40 && hh > 40) page.setCropBox(x, y, w, hh);
  });
  return doc.save();
}
