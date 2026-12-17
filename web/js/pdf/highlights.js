// Collects what the file's own highlights, underlines and sticky/free-text notes say. Pure core (collect) + a runner over the open file.
const MARKS = new Set(['Highlight', 'Underline', 'StrikeOut', 'Squiggly']), NOTES = new Set(['Text', 'FreeText']);
/** @param {{subtype:string, rect:number[], contents?:string}[]} annots of ONE page @param {{str:string,x:number,y:number,w:number,h:number}[]} items text items (y = baseline from the top) @param {number} pageH
 * @returns {{kind:'mark'|'note', text:string}[]} marked text (in reading order) and note texts */
export function collect(annots, items, pageH) {
  const out = [];
  for (const a of annots) {
    if (!Array.isArray(a.rect) || a.rect.length < 4) continue;
    if (MARKS.has(a.subtype)) {
      const [x1, y1, x2, y2] = [Math.min(a.rect[0], a.rect[2]), Math.min(a.rect[1], a.rect[3]), Math.max(a.rect[0], a.rect[2]), Math.max(a.rect[1], a.rect[3])], top = pageH - y2, bot = pageH - y1;
      const hit = items.filter((it) => { const cx = it.x + it.w / 2, cy = it.y - it.h / 2; return cx >= x1 - 1 && cx <= x2 + 1 && cy >= top - 1 && cy <= bot + 1; }).sort((p, q) => Math.round(p.y) - Math.round(q.y) || p.x - q.x);
      const text = hit.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim(); if (text) out.push({ kind: 'mark', text, y: top });
    } else if (NOTES.has(a.subtype)) { const text = String(a.contents || '').replace(/\s+/g, ' ').trim(); if (text) out.push({ kind: 'note', text, y: pageH - Math.max(a.rect[1], a.rect[3]) }); }
  }
  return out.sort((p, q) => p.y - q.y).map(({ kind, text }) => ({ kind, text }));
}
/** Runs over the whole open PDF. @returns {Promise<{page:number, kind:string, text:string}[]>} */
export async function listHighlights(pdf, textItems, maxPages = 400) {
  const out = [];
  for (let n = 1; n <= Math.min(pdf.numPages, maxPages); n++) {
    const page = await pdf.getPage(n), an = (await page.getAnnotations().catch(() => [])).filter((a) => MARKS.has(a.subtype) || NOTES.has(a.subtype)); if (!an.length) continue;
    const H = page.view[3] - page.view[1], items = await textItems(pdf, [n]);
    for (const r of collect(an.map((a) => ({ subtype: a.subtype, rect: a.rect, contents: a.contentsObj?.str ?? a.contents })), items.filter((i) => i.page === n), H)) out.push({ page: n, ...r });
  }
  return out;
}
