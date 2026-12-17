// Writes a bookmark list (the PDF "outline") into a copy of the file. entries: [{title, page (1-based), level (0 or 1)}]. A level-1 entry sits under the nearest level-0 entry before it.
import { loadPdfLib } from './vendor.js';
/** Pure: nests the flat list. @returns {{title:string,page:number,kids:object[]}[]} */
export function nest(entries, pages) {
  const top = []; let last = null;
  for (const e of entries) {
    const title = String(e.title || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 120), page = Math.min(pages, Math.max(1, Math.floor(+e.page) || 1)); if (!title) continue;
    const node = { title, page, kids: [] }; if (+e.level === 1 && last) last.kids.push(node); else { top.push(node); last = node; }
  }
  return top;
}
export async function setOutline(bytes, entries) {
  const lib = await loadPdfLib(), { PDFDocument, PDFName, PDFHexString, PDFNumber } = lib, doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false }), ctx = doc.context, pages = doc.getPages(), tree = nest(entries, pages.length);
  const rootRef = ctx.nextRef(), count = (n) => 1 + n.kids.reduce((a, k) => a + count(k), 0);
  const build = (nodes, parentRef) => {
    const refs = nodes.map(() => ctx.nextRef());
    nodes.forEach((n, i) => {
      const d = ctx.obj({ Title: PDFHexString.fromText(n.title), Parent: parentRef, Dest: [pages[n.page - 1].ref, PDFName.of('Fit')] });
      if (i > 0) d.set(PDFName.of('Prev'), refs[i - 1]); if (i < nodes.length - 1) d.set(PDFName.of('Next'), refs[i + 1]);
      if (n.kids.length) { const kr = build(n.kids, refs[i]); d.set(PDFName.of('First'), kr[0]); d.set(PDFName.of('Last'), kr[kr.length - 1]); d.set(PDFName.of('Count'), PDFNumber.of(n.kids.reduce((a, k) => a + count(k), 0))); }
      ctx.assign(refs[i], d);
    });
    return refs;
  };
  if (!tree.length) doc.catalog.delete(PDFName.of('Outlines'));
  else { const kids = build(tree, rootRef), root = ctx.obj({ Type: 'Outlines', First: kids[0], Last: kids[kids.length - 1], Count: PDFNumber.of(tree.reduce((a, n) => a + count(n), 0)) }); ctx.assign(rootRef, root); doc.catalog.set(PDFName.of('Outlines'), rootRef); }
  return doc.save();
}
