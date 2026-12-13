// Legacy PowerPoint (.ppt, OLE2) -> slides with the TEXT of every slide (title + body). Pictures, shapes and layout of old .ppt files are not read. Bounds-checked, no DOM.
import { readOle } from './ole.js';
import { isRtlText } from '../pdf/bidi.js';
const T = { slide: 0x03ee, slideList: 0x0ff0, persist: 0x03f3, header: 0x0f9f, chars: 0x0fa0, bytes: 0x0fa8, document: 0x03e8 };
function* records(b, from, to, depth = 0) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength); let o = from;
  while (o + 8 <= to && depth < 12) {
    const verInst = dv.getUint16(o, true), type = dv.getUint16(o + 2, true), len = dv.getUint32(o + 4, true), end = o + 8 + len; if (end > to) return;
    yield { ver: verInst & 15, inst: verInst >> 4, type, start: o + 8, end }; o = end;
  }
}
export function readPpt(bytes) {
  const ole = readOle(bytes), s = ole.stream('PowerPoint Document'); if (!s) throw new Error('bad-ppt');
  const dvs = new DataView(s.buffer, s.byteOffset, s.byteLength), ttype = (r) => (r.end - r.start >= 4 ? dvs.getUint32(r.start, true) : 1), slides = [], text = (r) => (r.type === T.chars ? new TextDecoder('utf-16le').decode(s.subarray(r.start, r.end - ((r.end - r.start) % 2))) : new TextDecoder('windows-1252').decode(s.subarray(r.start, r.end))).replace(/\u0000/g, '');
  const parts = (x) => text(x).split(/[\r\u000b\n]+/).map((v) => v.trim()).filter(Boolean);
  // 1) every Slide container (0x03EE) in file order: its text atoms, each typed by the TextHeaderAtom before it
  const collect = (from, to, sl, st, depth) => { for (const r of records(s, from, to)) { if (r.ver === 15 && depth < 10) collect(r.start, r.end, sl, st, depth + 1); else if (r.type === T.header) st.kind = ttype(r); else if (r.type === T.chars || r.type === T.bytes) for (const v of parts(r)) sl.paras.push({ text: v, title: st.kind === 0 || st.kind === 6 }); } };
  for (const r of records(s, 0, s.length)) if (r.type === T.slide && slides.length < 500) { const sl = { paras: [] }; collect(r.start, r.end, sl, { kind: 1 }, 0); slides.push(sl); }
  // 2) older files keep the slide text in the Document's SlideListWithText
  if (!slides.some((x) => x.paras.length)) {
    slides.length = 0; let cur = null, kind = 1;
    const walk = (from, to, inList, depth) => { for (const r of records(s, from, to)) {
      if (r.type === T.slideList && r.inst === 0) { walk(r.start, r.end, true, depth + 1); continue; }
      if (r.ver === 15 && depth < 6 && !inList) { walk(r.start, r.end, false, depth + 1); continue; }
      if (!inList) continue;
      if (r.type === T.persist) { cur = { paras: [] }; slides.push(cur); kind = 1; } else if (r.type === T.header) kind = ttype(r); else if ((r.type === T.chars || r.type === T.bytes) && cur) for (const v of parts(r)) cur.paras.push({ text: v, title: kind === 0 || kind === 6 });
      if (slides.length > 500) return; } };
    walk(0, s.length, false, 0);
  }
  const W = 720, H = 540, out = slides.filter((x) => x.paras.length).map((sl) => {
    const title = sl.paras.filter((p) => p.title), body = sl.paras.filter((p) => !p.title), shapes = [];
    if (title.length) shapes.push({ type: 'text', x: 0.06 * W, y: 0.05 * H, w: 0.88 * W, h: 0.2 * H, anchor: 'ctr', paras: title.map((p) => ({ text: p.text, size: 32, bold: true, align: 'center', rtl: isRtlText(p.text) })) });
    if (body.length) shapes.push({ type: 'text', x: 0.06 * W, y: 0.27 * H, w: 0.88 * W, h: 0.66 * H, anchor: 't', paras: body.map((p) => ({ text: p.text, size: 20, bullet: true, rtl: isRtlText(p.text) })) });
    return { shapes, bg: null };
  });
  if (!out.length) throw new Error('bad-ppt');
  return { w: W, h: H, slides: out, skipped: 0 };
}
