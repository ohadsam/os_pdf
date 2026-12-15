// Time a JPEG photo was taken, from its EXIF block (pure, defensive: any oddity gives null). Used to put pictures in the order they were shot.
/** @param {Uint8Array} b first bytes of a JPEG @returns {number|null} milliseconds since 1970 (local time as written by the camera), or null */
export function exifTaken(b) {
  try {
    if (b[0] !== 0xff || b[1] !== 0xd8) return null; let p = 2;
    while (p + 4 < b.length && b[p] === 0xff) {
      const m = b[p + 1], len = (b[p + 2] << 8) | b[p + 3]; if (m === 0xda || len < 2) return null;
      if (m === 0xe1 && b[p + 4] === 0x45 && b[p + 5] === 0x78 && b[p + 6] === 0x69 && b[p + 7] === 0x66) return fromTiff(b, p + 10, Math.min(b.length, p + 2 + len));
      p += 2 + len;
    }
  } catch { /* damaged */ }
  return null;
}
function fromTiff(b, t, end) {
  const le = b[t] === 0x49; if (!le && b[t] !== 0x4d) return null;
  const u16 = (o) => (o + 2 <= end ? (le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]) : 0), u32 = (o) => (o + 4 <= end ? (le ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0 : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0) : 0);
  const find = (ifd, tag) => { if (!ifd || t + ifd + 2 > end) return null; const n = Math.min(u16(t + ifd), 200); for (let i = 0; i < n; i++) { const e = t + ifd + 2 + i * 12; if (u16(e) === tag) return e; } return null; };
  const sub = find(u32(t + 4), 0x8769), ifd = sub ? u32(sub + 8) : 0, e = find(ifd, 0x9003) ?? find(ifd, 0x9004) ?? find(u32(t + 4), 0x0132); if (e == null) return null;
  const off = u32(e + 4) > 4 ? t + u32(e + 8) : e + 8; if (off + 19 > end) return null;
  const s = String.fromCharCode(...b.subarray(off, off + 19)), m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(s); if (!m) return null;
  const ms = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime(); return Number.isFinite(ms) ? ms : null;
}
/** Stable sort by time taken; pictures without a time keep their order after the ones that have one. */
export const sortByTaken = (list, key = (x) => x.taken) => list.map((x, i) => ({ x, i, k: key(x) })).sort((a, b) => (a.k == null) - (b.k == null) || (a.k ?? 0) - (b.k ?? 0) || a.i - b.i).map((o) => o.x);
