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
