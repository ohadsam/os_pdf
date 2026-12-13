// Pure: .docx files (already unzipped: {path: Uint8Array}) -> blocks for the PDF writer (paragraphs with runs, bullets, tables, images). No DOM.
// Supported: paragraphs, bold/italic/size/colour, alignment, RTL, headings, bullets/numbers (marker only), tables (grid), embedded PNG/JPEG, page breaks.
import { parseXml, kids, kid, walk } from './xml.js';
import { isRtlText } from '../pdf/bidi.js';
const dec = (u8) => new TextDecoder('utf-8').decode(u8);
const HEAD = { Title: 26, Heading1: 20, Heading2: 16, Heading3: 14, Heading4: 12.5, Heading5: 12, Heading6: 11 };
const on = (el) => el && el.attrs.val !== '0' && el.attrs.val !== 'false' && el.attrs.val !== 'off';
export function readDocx(files) {
  if (!files['word/document.xml']) throw new Error('bad-docx');
  const rels = {}; if (files['word/_rels/document.xml.rels']) for (const r of kids(parseXml(dec(files['word/_rels/document.xml.rels'])), 'Relationship')) rels[r.attrs.Id] = r.attrs.Target;
  const styles = {}; let defSize = 11;
  if (files['word/styles.xml']) {
    const st = parseXml(dec(files['word/styles.xml'])); const d = kid(kid(kid(st, 'docDefaults'), 'rPrDefault'), 'rPr'); if (kid(d, 'sz')) defSize = kid(d, 'sz').attrs.val / 2;
    for (const s of kids(st, 'style')) { const rp = kid(s, 'rPr'), pp = kid(s, 'pPr'); styles[s.attrs.styleId] = { size: kid(rp, 'sz') ? kid(rp, 'sz').attrs.val / 2 : null, bold: on(kid(rp, 'b')), italic: on(kid(rp, 'i')), jc: kid(pp, 'jc')?.attrs.val, bidi: !!kid(pp, 'bidi'), num: !!kid(pp, 'numPr') }; }
  }
  const body = kid(parseXml(dec(files['word/document.xml'])), 'body'), blocks = [];
  const image = (draw) => {
    const blip = [...walk(draw)].find((e) => e.name === 'blip'), ext = [...walk(draw)].find((e) => e.name === 'ext' && e.attrs.cx), id = blip?.attrs.embed;
    const path = id && rels[id] ? 'word/' + rels[id].replace(/^\/?(word\/)?/, '') : null, data = path && files[path];
    if (!data || !/\.(png|jpe?g)$/i.test(path)) return null;
    return { type: 'img', data, mime: /png$/i.test(path) ? 'image/png' : 'image/jpeg', w: ext ? ext.attrs.cx / 12700 : 200, h: ext ? ext.attrs.cy / 12700 : 150 };
  };
  const para = (p) => {
    const pPr = kid(p, 'pPr'), sid = kid(pPr, 'pStyle')?.attrs.val, st = styles[sid] || {}, runs = [], extra = []; let breakBefore = false;
    const base = HEAD[sid] || st.size || defSize, headBold = !!HEAD[sid] || st.bold;
    for (const r of kids(p)) {
      const rs = r.name === 'hyperlink' ? kids(r, 'r') : r.name === 'r' ? [r] : [];
      for (const run of rs) {
        const rPr = kid(run, 'rPr'), sz = kid(rPr, 'sz') ? kid(rPr, 'sz').attrs.val / 2 : base;
        const style = { bold: on(kid(rPr, 'b')) || headBold, italic: on(kid(rPr, 'i')) || st.italic, size: sz, color: kid(rPr, 'color')?.attrs.val };
        for (const c of kids(run)) {
          if (c.name === 't') runs.push({ ...style, text: c.text });
          else if (c.name === 'tab') runs.push({ ...style, text: '    ' });
          else if (c.name === 'br') { if (c.attrs.type === 'page') breakBefore = true; else runs.push({ ...style, text: '\n' }); }
          else if (c.name === 'drawing' || c.name === 'pict') { const im = image(c); if (im) extra.push(im); }
        }
      }
    }
    const text = runs.map((r) => r.text).join(''), numPr = kid(pPr, 'numPr');
    const jc = kid(pPr, 'jc')?.attrs.val || st.jc, rtl = kid(pPr, 'bidi') ? true : st.bidi || isRtlText(text);
    const align = jc === 'center' ? 'center' : jc === 'both' || jc === 'distribute' ? 'justify' : jc === 'right' || jc === 'end' ? (rtl && kid(pPr, 'bidi') ? 'start' : 'end') : jc === 'left' || jc === 'start' ? (rtl && kid(pPr, 'bidi') ? 'end' : 'start') : 'start';
    return [...(runs.length || !extra.length ? [{ type: 'p', runs, align, rtl, bullet: !!numPr || !!st.num, size: base, space: HEAD[sid] ? 10 : 4, breakBefore }] : []), ...extra];
  };
  const walkBody = (el) => {
    for (const c of kids(el)) {
      if (c.name === 'p') blocks.push(...para(c));
      else if (c.name === 'tbl') {
        const rows = kids(c, 'tr').map((tr) => kids(tr, 'tc').map((tc) => kids(tc, 'p').flatMap(para)));
        blocks.push({ type: 'table', rows }); // each cell = array of paragraph/img blocks
      } else if (c.name === 'sdt') walkBody(kid(c, 'sdtContent') || c);
    }
  };
  walkBody(body);
  return blocks;
}
/** Plain-text paragraphs -> blocks (used for .doc, .txt). */
export const textToBlocks = (paras) => paras.map((t) => ({ type: 'p', runs: [{ text: t, size: 11 }], align: 'start', rtl: isRtlText(t), size: 11, space: 4 }));
