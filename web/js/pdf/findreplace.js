// Find and replace across a whole PDF (pure planning + one async runner). The old words are covered by a patch of the page's own colour with the new line drawn on top;
// the old text stays in the file unless the person flattens those pages (the caller asks). Lines come from textedit.groupLines.
import { groupLines, sampleColors, replacementItem } from './textedit.js';
import { textItems, renderPage } from './engine.js';
import { applyItems } from './save.js';
import { flattenPages } from './redact.js';
export const MAX_REPLACE_LINES = 400;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** @param {{str:string,page:number}[]} lines @returns {{line:object,text:string}[]} the lines that contain [find], with the new text of each (capped) */
export function planReplace(lines, find, repl, matchCase = false) {
  if (!find) return [];
  const re = new RegExp(esc(find), matchCase ? 'g' : 'gi'), out = [];
  for (const line of lines) { re.lastIndex = 0; if (re.test(line.str)) { re.lastIndex = 0; out.push({ line, text: line.str.replace(re, () => repl) }); if (out.length >= MAX_REPLACE_LINES) break; } }
  return out;
}
/** Every line of the open file, page by page. */
export async function allLines(pdf) { const all = await textItems(pdf), by = new Map(); for (const i of all) (by.get(i.page) || by.set(i.page, []).get(i.page)).push(i); return [...by.values()].flatMap((p) => groupLines(p)); }
/** Applies a plan to [bytes]: returns the new PDF. [flat] turns the touched pages into pictures so the old text is really gone. */
export async function replaceInPdf(pdf, bytes, plan, flat, mkId) {
  const sizes = new Map(), colorsOf = async (line) => { // sample the page picture around the line
    let s = sizes.get(line.page); if (!s) { const c = document.createElement('canvas'), p = await pdf.getPage(line.page), v = p.getViewport({ scale: 1 }); c.setAttribute('dir', 'ltr'); await renderPage(pdf, line.page, c, v.width, 1); s = { c, w: v.width, h: v.height }; sizes.set(line.page, s); }
    const k = s.c.width / s.w, x0 = Math.max(0, Math.floor((line.x - 2) * k)), y0 = Math.max(0, Math.floor((line.y - 1) * k)), w = Math.min(s.c.width - x0, Math.ceil((line.w + 4) * k)), hh = Math.min(s.c.height - y0, Math.ceil(line.h * 1.3 * k));
    try { return w > 0 && hh > 0 ? sampleColors(s.c.getContext('2d').getImageData(x0, y0, w, hh).data, w, hh) : { bg: '#ffffff', fg: '#111111' }; } catch { return { bg: '#ffffff', fg: '#111111' }; }
  };
  const items = []; for (const { line, text } of plan) { const colors = await colorsOf(line), s = sizes.get(line.page); items.push(replacementItem(line, text, { w: s.w, h: s.h }, colors, mkId)); }
  let out = await applyItems(bytes, items); if (flat) out = await flattenPages(out, new Set(plan.map((p) => p.line.page)));
  return out;
}
