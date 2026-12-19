// Links inside a PDF: list the web / page links, remove one, turn some text into a link. pdf-lib objects only; no DOM. Pages with a turn (rotation) are left alone.
const uriOf = (lib, doc, a) => { const act = a.lookup(lib.PDFName.of('A')); if (act instanceof lib.PDFDict && String(act.get(lib.PDFName.of('S'))) === '/URI') { const u = act.lookup(lib.PDFName.of('URI')); return u?.decodeText ? u.decodeText() : String(u ?? ''); } return ''; };
/** @returns {Promise<{page:number, index:number, uri:string, toPage:number}[]>} */
export async function listLinks(lib, bytes, { max = 500 } = {}) {
  const doc = await lib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }), out = [], pages = doc.getPages(), idOf = new Map(pages.map((p, i) => [p.ref.toString(), i + 1]));
  pages.forEach((pg, pi) => { const an = pg.node.Annots(); if (!an) return; an.asArray().forEach((r, index) => { const a = an.lookup(index); if (!(a instanceof lib.PDFDict) || String(a.get(lib.PDFName.of('Subtype'))) !== '/Link' || out.length >= max) return;
    const uri = uriOf(lib, doc, a); let toPage = 0; const d = a.lookup(lib.PDFName.of('Dest')); if (d instanceof lib.PDFArray && d.size()) toPage = idOf.get(d.get(0)?.toString?.()) || 0; out.push({ page: pi + 1, index, uri, toPage }); }); });
  return out;
}
export async function removeLink(lib, bytes, page, index) {
  const doc = await lib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }), pg = doc.getPages()[page - 1], an = pg?.node.Annots(); if (!an || index < 0 || index >= an.size()) throw new Error('link'); an.remove(index); return doc.save();
}
/** @param {{page:number,x:number,y:number,w:number,h:number}[]} spots text positions (y = baseline from the page top, as engine.textItems gives) @param {{uri?:string,toPage?:number}} target */
export async function addLinks(lib, bytes, spots, target) {
  const doc = await lib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }), pages = doc.getPages(); let n = 0;
  for (const s of spots) {
    const pg = pages[s.page - 1]; if (!pg || pg.getRotation().angle % 360) continue; const H = pg.getHeight(), rect = [s.x, H - s.y - s.h * 0.25, s.x + s.w, H - s.y + s.h * 0.85];
    const base = { Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0] };
    const dict = target.uri ? doc.context.obj({ ...base, A: { Type: 'Action', S: 'URI', URI: lib.PDFString.of(String(target.uri)) } }) : doc.context.obj({ ...base, Dest: [pages[Math.min(pages.length, Math.max(1, target.toPage)) - 1].ref, 'Fit'] });
    const ref = doc.context.register(dict); const an = pg.node.Annots() || (pg.node.set(lib.PDFName.of('Annots'), doc.context.obj([])), pg.node.Annots()); an.push(ref); n++;
  }
  if (!n) throw new Error('none'); return doc.save();
}
/** Text items whose text contains `needle` (case-insensitive) -> the spots to link. */
export const findSpots = (items, needle) => { const q = String(needle).trim().toLowerCase(); return q ? items.filter((i) => i.str.toLowerCase().includes(q)).slice(0, 200) : []; };
/** Only web addresses the app can safely store: http(s), mailto, tel. */
export const safeUri = (u) => { const s = String(u).trim(); return /^(https?:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+|tel:[+\d][\d\s-]*)$/i.test(s) ? s : ''; };
