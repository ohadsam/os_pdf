// Pure text-box layout shared by the saved PDF (save.js) so Hebrew/English/mixed text is wrapped, ordered and aligned the same way every time. No DOM.
// An item: {text, size, bold, align:'auto'|'left'|'center'|'right', w: box width as a fraction of the page width (0 = fit the text)}.
// Each paragraph (line typed by the person) gets its own direction from its first strong letter; "auto" aligns to that direction's start (Hebrew -> right).
import { toVisual, isRtlText } from './bidi.js';
import { wrap, tokenize } from './layout.js';
export const ALIGNS = ['auto', 'left', 'center', 'right'];
export const LINE_HEIGHT = 1.25;
/** @param {{text:string,size:number,bold?:boolean,align?:string,w?:number}} it @param {(s:string,bold:boolean)=>number} measure width in pt @param {number} pageW
 *  @returns {{lines:{text:string,x:number,w:number,rtl:boolean}[], width:number, height:number, lineH:number}} */
export function layoutText(it, measure, pageW) {
  const size = it.size, bold = !!it.bold, italic = !!it.italic, lineH = size * (it.lh > 0 ? Math.min(2.2, Math.max(1, it.lh)) : LINE_HEIGHT), m = (s) => measure(s, bold, italic);
  const limit = it.w > 0 ? it.w * pageW : Infinity, rows = [];
  for (const para of String(it.text ?? '').split(/\r?\n/)) {
    const rtl = isRtlText(para);
    if (!para.trim()) { rows.push({ text: '', w: 0, rtl }); continue; }
    const lines = limit === Infinity ? [{ toks: [{ text: para }] }] : wrap(tokenize([{ text: para }]), limit, (s) => m(s));
    for (const ln of lines) { const logical = ln.toks.map((k) => k.text).join('').replace(/\s+$/, ''), vis = toVisual(logical, rtl); rows.push({ text: vis, w: m(vis), rtl }); }
  }
  const width = it.w > 0 ? limit : Math.max(1, ...rows.map((r) => r.w));
  const lines = rows.map((r) => {
    const a = it.align === 'left' || it.align === 'center' || it.align === 'right' ? it.align : r.rtl ? 'right' : 'left';
    return { ...r, x: a === 'left' ? 0 : a === 'center' ? (width - r.w) / 2 : width - r.w };
  });
  return { lines, width, height: rows.length * lineH, lineH };
}
