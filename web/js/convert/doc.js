// Pure: legacy .doc (Word 97-2003) bytes -> plain paragraphs (text only: no formatting, tables as tab-separated rows). No DOM.
import { readOle } from './ole.js';
export function readDoc(bytes) {
  const ole = readOle(bytes), wd = ole.stream('WordDocument'); if (!wd || wd.length < 0x1b0) throw new Error('bad-doc');
  const dv = new DataView(wd.buffer, wd.byteOffset, wd.byteLength);
  if (dv.getUint16(0, true) !== 0xa5ec) throw new Error('bad-doc');
  if (dv.getUint16(0x0a, true) & 0x0100) throw new Error('encrypted');
  const table = ole.stream(dv.getUint16(0x0a, true) & 0x0200 ? '1Table' : '0Table'); if (!table) throw new Error('bad-doc');
  const fcClx = dv.getUint32(0x1a2, true), lcbClx = dv.getUint32(0x1a6, true), ccpText = dv.getUint32(0x4c, true);
  const td = new DataView(table.buffer, table.byteOffset, table.byteLength);
  let o = fcClx; const end = fcClx + lcbClx;
  while (o < end && table[o] === 1) o += 3 + td.getUint16(o + 1, true); // skip Prc blocks
  if (table[o] !== 2) throw new Error('bad-doc');
  const lcb = td.getUint32(o + 1, true), plc = o + 5, n = Math.floor((lcb - 4) / 12);
  let text = '', done = 0;
  for (let i = 0; i < n && done < ccpText; i++) {
    const cpS = td.getUint32(plc + i * 4, true), cpE = td.getUint32(plc + (i + 1) * 4, true), fc = td.getUint32(plc + (n + 1) * 4 + i * 8 + 2, true);
    const len = Math.min(cpE - cpS, ccpText - done); if (len <= 0) continue;
    if (fc & 0x40000000) { const s = (fc & 0x3fffffff) >> 1; text += new TextDecoder('windows-1255').decode(wd.subarray(s, s + len)); }
    else { const s = fc; for (let k = 0; k < len && s + k * 2 + 1 < wd.length; k++) text += String.fromCharCode(wd[s + k * 2] | (wd[s + k * 2 + 1] << 8)); }
    done += len;
  }
  text = text.replace(/\x13[^\x14\x15]*\x14?/g, '').replace(/[\x15\x01\x08]/g, '').replace(/\x07\x07/g, '\r').replace(/\x07/g, '\t').replace(/\x0b/g, '\n').replace(/\x0c/g, '\r');
  return text.split(/\r/).map((s) => s.replace(/\t+$/, ''));
}
