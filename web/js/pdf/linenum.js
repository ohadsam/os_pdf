// Line numbers in the margin of every page (for contracts, court papers, poems). Lines come from the text positions pdf.js reports. Pure maths + one pdf-lib step.
/** @param {{str:string,x:number,y:number,h:number,page:number}[]} items @returns {{y:number,x:number}[]} one entry per text line of the page, top to bottom; x = left edge of the line */
export function pageLines(items, page) {
  const rows = items.filter((i) => i.page === page).sort((a, b) => a.y - b.y), out = [];
  for (const it of rows) { const last = out[out.length - 1]; if (last && Math.abs(it.y - last.y) <= Math.max(2, it.h * 0.45)) last.x = Math.min(last.x, it.x); else out.push({ y: it.y, x: it.x }); }
  return out;
}
/** Numbers to draw: every `every`-th line; counting restarts on each page when `restart` is set. */
export function numberPlan(linesPerPage, { every = 1, restart = true } = {}) {
  const out = []; let n = 0;
  linesPerPage.forEach((lines, pi) => { if (restart) n = 0; lines.forEach((l) => { n++; if (n % every === 0) out.push({ page: pi + 1, n, y: l.y, x: l.x }); }); });
  return out;
}
export async function drawNumbers(lib, bytes, plan) {
  const doc = await lib.PDFDocument.load(bytes, { updateMetadata: false }), font = await doc.embedFont(lib.StandardFonts.Helvetica), pages = doc.getPages();
  for (const p of plan) { const pg = pages[p.page - 1]; if (!pg || pg.getRotation().angle % 360) continue; const txt = String(p.n), size = 8, w = font.widthOfTextAtSize(txt, size); pg.drawText(txt, { x: Math.max(4, p.x - 8 - w), y: pg.getHeight() - p.y, size, font, color: lib.rgb(0.35, 0.35, 0.35) }); }
  return doc.save();
}
