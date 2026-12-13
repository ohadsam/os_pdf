// Pure: reads an OLE2 / "Compound File" container (legacy .xls / .doc) and returns a named stream. Read-only, bounds-checked, no DOM.
const SIG = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
export const isOle = (b) => b.length > 512 && SIG.every((v, i) => b[i] === v);
export function readOle(bytes) {
  if (!isOle(bytes)) throw new Error('not-ole');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ssz = 1 << dv.getUint16(30, true), mssz = 1 << dv.getUint16(32, true), cutoff = dv.getUint32(56, true);
  const sector = (i) => { const o = 512 + i * ssz; if (i < 0 || o + ssz > bytes.length) throw new Error('bad-sector'); return bytes.subarray(o, o + ssz); };
  // FAT
  const difat = []; for (let i = 0; i < 109; i++) { const v = dv.getInt32(76 + i * 4, true); if (v >= 0) difat.push(v); }
  let dnext = dv.getInt32(68, true), guard = 0; while (dnext >= 0 && guard++ < 1000) { const s = sector(dnext), sd = new DataView(s.buffer, s.byteOffset, s.byteLength); for (let i = 0; i < ssz / 4 - 1; i++) { const v = sd.getInt32(i * 4, true); if (v >= 0) difat.push(v); } dnext = sd.getInt32(ssz - 4, true); }
  const fat = []; for (const f of difat) { const s = sector(f), sd = new DataView(s.buffer, s.byteOffset, s.byteLength); for (let i = 0; i < ssz / 4; i++) fat.push(sd.getInt32(i * 4, true)); }
  const chain = (start, table) => { const out = []; let i = start, g = 0; while (i >= 0 && i < table.length && g++ < table.length + 1) { out.push(i); i = table[i]; } return out; };
  const concat = (parts, size) => { const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return size == null ? out : out.subarray(0, size); };
  const read = (start, size) => concat(chain(start, fat).map(sector), size);
  // directory
  const dir = read(dv.getInt32(48, true)), dd = new DataView(dir.buffer, dir.byteOffset, dir.byteLength), entries = [];
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const nl = dd.getUint16(o + 64, true); if (!nl) continue;
    let name = ''; for (let i = 0; i < nl / 2 - 1; i++) name += String.fromCharCode(dd.getUint16(o + i * 2, true));
    entries.push({ name, type: dir[o + 66], start: dd.getInt32(o + 116, true), size: dd.getUint32(o + 120, true) });
  }
  const root = entries.find((e) => e.type === 5);
  let miniFat = null, mini = null;
  const miniStream = () => {
    if (mini) return; const mf = read(dv.getInt32(60, true)), md = new DataView(mf.buffer, mf.byteOffset, mf.byteLength);
    miniFat = []; for (let i = 0; i < mf.length / 4; i++) miniFat.push(md.getInt32(i * 4, true)); mini = root ? read(root.start, root.size) : new Uint8Array(0);
  };
  return {
    names: entries.map((e) => e.name),
    stream(name) {
      const e = entries.find((x) => x.name === name && x.type === 2); if (!e) return null;
      if (e.size >= cutoff) return read(e.start, e.size);
      miniStream(); return concat(chain(e.start, miniFat).map((i) => mini.subarray(i * mssz, (i + 1) * mssz)), e.size);
    },
  };
}
