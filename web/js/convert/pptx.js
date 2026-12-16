// PowerPoint (.pptx) reader -> slides with absolutely positioned text boxes and pictures (points). Pure: takes the unzipped files; no DOM. Never runs macros/media; only PNG/JPEG pictures are kept.
import { parseXml, kids, kid, walk } from './xml.js';
import { isRtlText } from '../pdf/bidi.js';
const dec = (u) => new TextDecoder().decode(u), EMU = 12700;
const rels = (files, path) => { const out = {}, f = files[path]; if (f) for (const r of kids(parseXml(dec(f)), 'Relationship')) out[r.attrs.Id] = r.attrs.Target; return out; };
const resolve = (base, target) => { if (/^\//.test(target)) return target.slice(1); const parts = base.split('/').slice(0, -1); for (const p of target.split('/')) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); } return parts.join('/'); };
const DEFAULT_BOX = (type, W, H) => (/^(title|ctrTitle)$/.test(type) ? { x: 0.06 * W, y: 0.05 * H, w: 0.88 * W, h: 0.2 * H, size: 32, bold: true, align: 'center', anchor: 'ctr' } : type === 'subTitle' ? { x: 0.1 * W, y: 0.42 * H, w: 0.8 * W, h: 0.2 * H, size: 22, align: 'center' } : { x: 0.06 * W, y: 0.27 * H, w: 0.88 * W, h: 0.66 * H, size: 20, bullet: true });
/** Presentation text -> plain drawable text: no bidi control marks (they drew as boxes/gaps), Hebrew presentation forms and points normalised, tabs/vertical tabs as spaces. */
export const cleanText = (t) => String(t ?? '').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[\ufb1d-\ufb4f]/g, (c) => c.normalize('NFKD')).replace(/[\u0591-\u05c7]/g, '').replace(/[\t\v\u00a0]/g, ' ').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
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
    const inherited = []; // [layout, master] placeholder shapes by type/idx -> xfrm and list-style defaults
    for (const rel of Object.values(srels)) { if (!/slideLayout/.test(rel)) continue; const lp = resolve(path, rel); if (!files[lp]) continue; const lrels = rels(files, lp.replace(/([^/]+)$/, '_rels/$1.rels')), mp = Object.values(lrels).map((t) => resolve(lp, t)).find((q) => /slideMaster/.test(q) && files[q]); for (const q of [lp, mp]) if (q && files[q]) inherited.push(kid(kid(parseXml(dec(files[q])), 'cSld'), 'spTree')); break; }
    const phBox = (ph) => { if (!ph) return null; for (const tr of inherited) for (const sp of walk(tr)) { if (sp.name !== 'sp') continue; const q = [...walk(kid(sp, 'nvSpPr') || sp)].find((e) => e.name === 'ph'); if (!q) continue; const same = (ph.attrs.idx && q.attrs.idx === ph.attrs.idx) || (!ph.attrs.idx && (q.attrs.type || 'body') === (ph.attrs.type || 'body')); const x = same && kid(kid(sp, 'spPr'), 'xfrm'); if (x) { const off = kid(x, 'off'), ext = kid(x, 'ext'); if (off && ext) return { x: off.attrs.x / EMU, y: off.attrs.y / EMU, w: ext.attrs.cx / EMU, h: ext.attrs.cy / EMU }; } } return null; };
    const xfrm = (sp) => { const x = kid(kid(sp, 'spPr'), 'xfrm') || kid(sp, 'xfrm'); if (!x) return null; const off = kid(x, 'off'), ext = kid(x, 'ext'); return off && ext ? { x: off.attrs.x / EMU, y: off.attrs.y / EMU, w: ext.attrs.cx / EMU, h: ext.attrs.cy / EMU } : null; };
    let tf = null; // current group transform: child space -> slide space
    const place = (b) => (b && tf ? { x: tf.ox + (b.x - tf.cx) * tf.sx, y: tf.oy + (b.y - tf.cy) * tf.sy, w: b.w * tf.sx, h: b.h * tf.sy } : b);
    const visit = (parent) => {
      for (const n of kids(parent)) {
        if (n.name === 'grpSp') {
          const g = kid(kid(n, 'grpSpPr'), 'xfrm'), off = kid(g, 'off'), ext = kid(g, 'ext'), co = kid(g, 'chOff'), ce = kid(g, 'chExt'), prev = tf;
          if (off && ext && co && ce && +ce.attrs.cx && +ce.attrs.cy) { const inner = { ox: off.attrs.x / EMU, oy: off.attrs.y / EMU, cx: co.attrs.x / EMU, cy: co.attrs.y / EMU, sx: ext.attrs.cx / ce.attrs.cx, sy: ext.attrs.cy / ce.attrs.cy }; tf = prev ? { ...inner, ox: place({ x: inner.ox, y: inner.oy, w: 0, h: 0 }).x, oy: place({ x: inner.ox, y: inner.oy, w: 0, h: 0 }).y, sx: inner.sx * prev.sx, sy: inner.sy * prev.sy } : inner; }
          visit(n); tf = prev; continue;
        }
        if (n.name === 'pic') {
          const blip = [...walk(n)].find((e) => e.name === 'blip'), t = blip && srels[blip.attrs.embed], p = t && resolve(path, t), box = place(xfrm(n));
          if (p && box && files[p] && /\.(png|jpe?g)$/i.test(p)) shapes.push({ type: 'img', ...box, data: files[p], mime: /png$/i.test(p) ? 'image/png' : 'image/jpeg' }); else skipped++; continue;
        }
        if (n.name === 'graphicFrame') { const rows = [...walk(n)].filter((e) => e.name === 'tr').map((tr) => kids(tr, 'tc').map((tc) => [...walk(tc)].filter((e) => e.name === 't').map((e) => e.text).join('')).join('   |   ')).filter(Boolean); const box = place(xfrm(n)); if (rows.length) shapes.push({ type: 'text', ...(box || DEFAULT_BOX('body', W, H)), paras: rows.map((text) => ({ text: cleanText(text), size: 12, rtl: isRtlText(text) })) }); continue; }
        if (n.name !== 'sp') continue;
        const ph = [...walk(kid(n, 'nvSpPr') || n)].find((e) => e.name === 'ph'), type = ph?.attrs.type || (ph ? 'body' : ''), body = kid(n, 'txBody'); if (!body) continue;
        const def = DEFAULT_BOX(type || 'other', W, H), box = place(xfrm(n)) || phBox(ph) || (ph ? def : null); if (!box) continue;
        const fit = +(kid(kid(body, 'bodyPr'), 'normAutofit')?.attrs.fontScale || 100000) / 100000;
        const anchor = kid(body, 'bodyPr')?.attrs.anchor || def.anchor || 't', paras = [];
        for (const p of kids(body, 'p')) {
          const pPr = kid(p, 'pPr'), runs = []; let size = 0, bold = false, color = null;
          for (const r of kids(p)) { if (r.name === 'br') runs.push('\n'); else if (r.name === 'r' || r.name === 'fld') { const rp = kid(r, 'rPr'); runs.push(cleanText(kid(r, 't')?.text)); if (rp?.attrs.sz && !size) size = rp.attrs.sz / 100; if (rp?.attrs.b === '1') bold = true; color ||= colorOf(rp); } }
          const text = runs.join('').replace(/^[ ]+(?=\n|$)/, ''); if (!text.trim()) { paras.push({ text: '', size: size || def.size || 18 }); continue; }
          const algn = pPr?.attrs.algn, align = algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : algn === 'l' ? 'left' : def.align || 'auto', hasBullet = !!kid(pPr, 'buChar') || !!kid(pPr, 'buAutoNum') || (!!ph && def.bullet && !kid(pPr, 'buNone')); // plain text boxes carry no bullet of their own
          paras.push({ text, size: (size || def.size || 18) * fit, bold: bold || !!def.bold, align, color, bullet: hasBullet, rtl: pPr?.attrs.rtl === '1' || isRtlText(text), level: +(pPr?.attrs.lvl || 0) });
        }
        if (paras.some((p) => p.text)) shapes.push({ type: 'text', ...box, anchor, paras });
      }
    };
    if (tree) visit(tree); slides.push({ shapes, bg });
  }
  if (!slides.length) throw new Error('bad-pptx');
  return { w: W, h: H, slides, skipped };
}
