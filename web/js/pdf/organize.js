// Page organising (pure apart from pdf-lib, which the caller passes in): build a new PDF from chosen pages of one or more source files, in any order, each with an extra rotation.
// entries: [{src: index into sources, n: 1-based page, rot: 0|90|180|270}]. The sources are never changed.
export const MAX_PAGES_OUT = 2000;
export const turn = (rot, d) => (((rot + d) % 360) + 360) % 360;
/** @param {{PDFDocument:any, degrees:Function}} lib pdf-lib @param {Uint8Array[]} sources @param {{src:number,n:number,rot:number}[]} entries @returns {Promise<Uint8Array>} */
export async function buildFrom(lib, sources, entries) {
  if (!entries.length || entries.length > MAX_PAGES_OUT) throw new Error('range');
  const out = await lib.PDFDocument.create(), docs = [], want = new Map(); // one copyPages call per source keeps shared fonts and pictures shared (per-page copies multiply the file size)
  for (const e of entries) {
    const src = (docs[e.src] ||= await lib.PDFDocument.load(sources[e.src], { ignoreEncryption: false, updateMetadata: false, throwOnInvalidObject: false }));
    if (!(e.n >= 1 && e.n <= src.getPageCount())) throw new Error('range');
    (want.get(e.src) || want.set(e.src, new Set()).get(e.src)).add(e.n - 1);
  }
  const copied = new Map(); for (const [s, set] of want) { const idx = [...set].sort((a, b) => a - b), pgs = await out.copyPages(docs[s], idx); idx.forEach((i, k) => copied.set(`${s}:${i}`, pgs[k])); }
  const used = new Set();
  for (const e of entries) {
    const key = `${e.src}:${e.n - 1}`; let pg = copied.get(key); if (used.has(key)) [pg] = await out.copyPages(docs[e.src], [e.n - 1]); used.add(key); // a page used twice is copied again
    pg.setRotation(lib.degrees(turn(pg.getRotation().angle, e.rot))); out.addPage(pg);
  }
  out.setProducer('pdfOS'); return out.save();
}
/** Moves the entries whose ids are selected one place earlier (-1) or later (+1), keeping their relative order. */
export function moveSelected(list, selected, d) {
  const a = [...list], idx = a.map((e, i) => (selected.has(e.id) ? i : -1)).filter((i) => i >= 0); if (d < 0) { for (const i of idx) if (i > 0 && !selected.has(a[i - 1].id)) [a[i - 1], a[i]] = [a[i], a[i - 1]]; } else for (const i of idx.reverse()) if (i < a.length - 1 && !selected.has(a[i + 1].id)) [a[i + 1], a[i]] = [a[i], a[i + 1]];
  return a;
}

/** How to cut a file of `total` pages into several: {every: N} (N pages per file) or {ranges: "1-3, 5, 7-9"} (each comma-separated part is one file). Returns [[pages...], ...] or null when the text is not understood. At most 100 files. */
export function splitPlan(total, spec) {
  const out = [];
  if (spec.every) { const n = Math.max(1, Math.min(total, Math.floor(+spec.every) || 0)); if (!n) return null; for (let a = 1; a <= total; a += n) out.push(Array.from({ length: Math.min(n, total - a + 1) }, (_, k) => a + k)); }
  else for (const part of String(spec.ranges ?? '').split(/[,;]+/).map((x) => x.trim()).filter(Boolean)) {
    const m = /^(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/.exec(part); if (!m) return null; let a = +m[1], b = m[2] ? +m[2] : a; if (a > b) [a, b] = [b, a]; if (a < 1 || b > total) return null;
    out.push(Array.from({ length: b - a + 1 }, (_, k) => a + k));
  }
  return out.length && out.length <= 100 ? out : null;
}

/** Pure: the page list of the new file. @param {number} total pages in the open file @param {number} at 0 = before page 1, n = after page n @param {number[]} add pages of the other file */
export function insertPlan(total, at, add) {
  const a = Math.min(total, Math.max(0, Math.floor(+at) || 0)), mine = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => ({ src: 0, n: from + i, rot: 0 }));
  return [...mine(1, a), ...add.map((n) => ({ src: 1, n, rot: 0 })), ...mine(a + 1, total)];
}
