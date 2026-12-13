// Pure: legacy .xls (BIFF8, Excel 97-2003) bytes -> [{name, rows}]. Cached formula results, shared strings, dates/percent by format. No DOM.
import { readOle } from './ole.js';
import { BUILTIN_FMT, isDateFormat, fmtDate, fmtNumber, trimSheet } from './sheet.js';
const MAX_CELLS = 400000;
export function readXls(bytes) {
  const wbs = readOle(bytes), data = wbs.stream('Workbook') || wbs.stream('Book'); if (!data) throw new Error('bad-xls');
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const recs = []; for (let o = 0; o + 4 <= data.length;) { const id = dv.getUint16(o, true), len = dv.getUint16(o + 2, true); if (o + 4 + len > data.length) break; recs.push({ id, o: o + 4, len }); o += 4 + len; }
  const u16 = (o) => dv.getUint16(o, true);
  // Strings in BIFF8: cch, flags (bit0 = utf16, bit2 = far-east, bit3 = rich), optional run/ext counts; SST strings may continue in CONTINUE records
  const readStr = (chunks, st, cchBytes) => {
    const cur = () => chunks[st.c]; const need = () => { if (st.p >= cur().len && chunks[st.c + 1]) { st.c++; st.p = 0; return true; } return false; };
    const b = () => dv.getUint8(cur().o + st.p++);
    const cch = cchBytes === 2 ? (b() | (b() << 8)) : b(); const flags = b(); let runs = 0, ext = 0;
    if (flags & 8) runs = b() | (b() << 8); if (flags & 4) ext = b() | (b() << 8) | (b() << 16) | (b() << 24);
    let wide = !!(flags & 1), s = '';
    for (let i = 0; i < cch; i++) { if (st.p >= cur().len && chunks[st.c + 1]) { st.c++; st.p = 0; wide = !!(b() & 1); } s += wide ? String.fromCharCode(b() | (b() << 8)) : String.fromCharCode(b()); }
    for (let i = 0; i < runs * 4 + ext; i++) { need(); if (st.p < cur().len) st.p++; }
    return s;
  };
  const sst = [], formats = {}, xf = [], sheets = []; let date1904 = false, cur = null, pending = null, cells = 0;
  const sheetNames = [];
  for (let i = 0; i < recs.length; i++) {
    const r = recs[i];
    if (r.id === 0x0022) date1904 = u16(r.o) === 1;
    else if (r.id === 0x0085) { const st = { c: 0, p: 0 }, ch = [{ o: r.o + 6, len: r.len - 6 }]; const cch = dv.getUint8(r.o + 6); const wide = dv.getUint8(r.o + 7) & 1; let n = ''; for (let k = 0; k < cch; k++) n += wide ? String.fromCharCode(u16(r.o + 8 + k * 2)) : String.fromCharCode(dv.getUint8(r.o + 8 + k)); void st; void ch; sheetNames.push(n); }
    else if (r.id === 0x00fc) { const chunks = [r]; for (let j = i + 1; recs[j]?.id === 0x003c; j++) chunks.push(recs[j]); const st = { c: 0, p: 8 }, uniq = dv.getUint32(r.o + 4, true); for (let k = 0; k < uniq && k < 200000; k++) { try { sst.push(readStr(chunks, st, 2)); } catch { break; } } }
    else if (r.id === 0x041e) { const st = { c: 0, p: 2 }; formats[u16(r.o)] = readStr([{ o: r.o, len: r.len }], st, 2); }
    else if (r.id === 0x00e0) xf.push(u16(r.o + 2));
    else if (r.id === 0x0809) { if (u16(r.o + 2) === 0x10) { cur = { name: sheetNames[sheets.length] || `Sheet${sheets.length + 1}`, rows: [] }; sheets.push(cur); } }
    else if (cur) {
      const put = (row, col, s) => { if (++cells > MAX_CELLS) throw new Error('too-big'); if (row < 20000 && col < 200) (cur.rows[row] ||= [])[col] = s; };
      const num = (row, col, xi, n) => { const id = xf[xi] ?? 0, code = formats[id] ?? BUILTIN_FMT[id]; put(row, col, isDateFormat(id, code) ? fmtDate(n, date1904) : fmtNumber(n, code || 'General')); };
      const rk = (v) => { let n = v & 2 ? v >> 2 : (() => { const b = new DataView(new ArrayBuffer(8)); b.setUint32(4, v & 0xfffffffc, true); return b.getFloat64(0, true); })(); return v & 1 ? n / 100 : n; };
      if (r.id === 0x00fd) put(u16(r.o), u16(r.o + 2), sst[dv.getUint32(r.o + 6, true)] ?? '');
      else if (r.id === 0x0203) num(u16(r.o), u16(r.o + 2), u16(r.o + 4), dv.getFloat64(r.o + 6, true));
      else if (r.id === 0x027e) num(u16(r.o), u16(r.o + 2), u16(r.o + 4), rk(dv.getUint32(r.o + 6, true)));
      else if (r.id === 0x00bd) { const row = u16(r.o), c0 = u16(r.o + 2), cn = (r.len - 6) / 6; for (let k = 0; k < cn; k++) num(row, c0 + k, u16(r.o + 4 + k * 6), rk(dv.getUint32(r.o + 6 + k * 6, true))); }
      else if (r.id === 0x0204) { const st = { c: 0, p: 6 }; put(u16(r.o), u16(r.o + 2), readStr([{ o: r.o, len: r.len }], st, 2)); }
      else if (r.id === 0x0205) put(u16(r.o), u16(r.o + 2), dv.getUint8(r.o + 7) ? '#ERR' : dv.getUint8(r.o + 6) ? 'TRUE' : 'FALSE');
      else if (r.id === 0x0006) { const row = u16(r.o), col = u16(r.o + 2), xi = u16(r.o + 4); if (dv.getUint16(r.o + 12, true) === 0xffff) { if (dv.getUint8(r.o + 6) === 0) pending = { row, col }; else put(row, col, ''); } else num(row, col, xi, dv.getFloat64(r.o + 6, true)); }
      else if (r.id === 0x0207 && pending) { const st = { c: 0, p: 0 }; put(pending.row, pending.col, readStr([{ o: r.o, len: r.len }], st, 2)); pending = null; }
    }
  }
  return sheets.map((s) => ({ name: s.name, rows: trimSheet(Array.from(s.rows, (r) => r || [])) })).filter((s) => s.rows.length);
}
