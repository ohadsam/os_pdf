// PowerPoint (.pptx) reader -> slides with absolutely positioned text boxes and pictures (points). Pure: takes the unzipped files; no DOM. Never runs macros/media; only PNG/JPEG pictures are kept.
import { parseXml, kids, kid, walk } from './xml.js';
import { isRtlText } from '../pdf/bidi.js';
const dec = (u) => new TextDecoder().decode(u), EMU = 12700;
const rels = (files, path) => { const out = {}, f = files[path]; if (f) for (const r of kids(parseXml(dec(f)), 'Relationship')) out[r.attrs.Id] = r.attrs.Target; return out; };
const resolve = (base, target) => { if (/^\//.test(target)) return target.slice(1); const parts = base.split('/').slice(0, -1); for (const p of target.split('/')) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); } return parts.join('/'); };
const DEFAULT_BOX = (type, W, H) => (/^(title|ctrTitle)$/.test(type) ? { x: 0.06 * W, y: 0.05 * H, w: 0.88 * W, h: 0.2 * H, size: 32, bold: true, align: 'center', anchor: 'ctr' } : type === 'subTitle' ? { x: 0.1 * W, y: 0.42 * H, w: 0.8 * W, h: 0.2 * H, size: 22, align: 'center' } : { x: 0.06 * W, y: 0.27 * H, w: 0.88 * W, h: 0.66 * H, size: 20, bullet: true });
const colorOf = (el) => { const c = kid(kid(el, 'solidFill'), 'srgbClr'); return c && /^[0-9a-f]{6}$/i.test(c.attrs.val) ? `#${c.attrs.val}` : null; };
/** @param {Record<string,Uint8Array>} files unzipped package @returns {{w:number,h:number,bg:string|null,slides:{shapes:object[]}[],skipped:number}} */
export function readPptx(files) {
  if (!files['ppt/presentation.xml']) throw new Error('bad-pptx');
  const pres = parseXml(dec(files['ppt/presentation.xml'])), sz = kid(pres, 'sldSz'), W = sz ? sz.attrs.cx / EMU : 960, H = sz ? sz.attrs.cy / EMU : 540, prels = rels(files, 'ppt/_rels/presentation.xml.rels');
  if (!(W > 50 && W < 5000 && H > 50 && H < 5000)) throw new Error('bad-pptx');
  const order = kids(kid(pres, 'sldIdLst'), 'sldId').map((s) => s.attrs.id).map((rid) => prels[rid]).filter(Boolean).map((tg) => resolve('ppt/presentation.xml', tg)).filter((p) => files[p]);
  let skipped = 0; const slides = [];
  for (const path of order.slice(0, 500)) {
    const doc = parseXml(dec(files[path])), srels = rels(files, path.replace(/([^/]+)$/, '_rels/$1.rels')), tree = kid(kid(doc, 'cSld'), 'spTree'), shapes = []; let bg = null;
    const bgc = colorOf(kid(kid(kid(doc, 'cSld'), 'bg'), 'bgPr')); if (bgc) bg = bgc;
    const xfrm = (sp) => { const x = kid(kid(sp, 'spPr'), 'xfrm') || kid(sp, 'xfrm'); if (!x) return null; const off = kid(x, 'off'), ext = kid(x, 'ext'); return off && ext ? { x: off.attrs.x / EMU, y: off.attrs.y / EMU, w: ext.attrs.cx / EMU, h: ext.attrs.cy / EMU } : null; };
    const visit = (parent) => {
      for (const n of kids(parent)) {
        if (n.name === 'grpSp') { visit(n); continue; }
        if (n.name === 'pic') {
          const blip = [...walk(n)].find((e) => e.name === 'blip'), t = blip && srels[blip.attrs.embed], p = t && resolve(path, t), box = xfrm(n);
          if (p && box && files[p] && /\.(png|jpe?g)$/i.test(p)) shapes.push({ type: 'img', ...box, data: files[p], mime: /png$/i.test(p) ? 'image/png' : 'image/jpeg' }); else skipped++; continue;
        }
        if (n.name === 'graphicFrame') { const rows = [...walk(n)].filter((e) => e.name === 'tr').map((tr) => kids(tr, 'tc').map((tc) => [...walk(tc)].filter((e) => e.name === 't').map((e) => e.text).join('')).join('   |   ')).filter(Boolean); const box = xfrm(n); if (rows.length) shapes.push({ type: 'text', ...(box || DEFAULT_BOX('body', W, H)), paras: rows.map((text) => ({ text, size: 12, rtl: isRtlText(text) })) }); continue; }
        if (n.name !== 'sp') continue;
        const ph = [...walk(kid(n, 'nvSpPr') || n)].find((e) => e.name === 'ph'), type = ph?.attrs.type || (ph ? 'body' : ''), body = kid(n, 'txBody'); if (!body) continue;
        const def = DEFAULT_BOX(type || 'other', W, H), box = xfrm(n) || (ph ? def : null); if (!box) continue;
        const anchor = kid(body, 'bodyPr')?.attrs.anchor || def.anchor || 't', paras = [];
        for (const p of kids(body, 'p')) {
          const pPr = kid(p, 'pPr'), runs = []; let size = 0, bold = false, color = null;
          for (const r of kids(p)) { if (r.name === 'br') runs.push('\n'); else if (r.name === 'r' || r.name === 'fld') { const rp = kid(r, 'rPr'); runs.push(kid(r, 't')?.text ?? ''); if (rp?.attrs.sz && !size) size = rp.attrs.sz / 100; if (rp?.attrs.b === '1') bold = true; color ||= colorOf(rp); } }
          const text = runs.join(''); if (!text.trim()) { paras.push({ text: '', size: size || def.size || 18 }); continue; }
          const algn = pPr?.attrs.algn, align = algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : algn === 'l' ? 'left' : def.align || 'auto', hasBullet = !!kid(pPr, 'buChar') || !!kid(pPr, 'buAutoNum') || (def.bullet && !kid(pPr, 'buNone'));
          paras.push({ text, size: size || def.size || 18, bold: bold || !!def.bold, align, color, bullet: hasBullet, rtl: pPr?.attrs.rtl === '1' || isRtlText(text), level: +(pPr?.attrs.lvl || 0) });
        }
        if (paras.some((p) => p.text)) shapes.push({ type: 'text', ...box, anchor, paras });
      }
    };
    if (tree) visit(tree); slides.push({ shapes, bg });
  }
  if (!slides.length) throw new Error('bad-pptx');
  return { w: W, h: H, slides, skipped };
}
