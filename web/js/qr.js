// A small QR code generator (byte mode, error correction L or M, versions 1-10, i.e. up to ~210 characters). Pure: returns a matrix of booleans. No network, no library.
const ECC = { L: { fmt: 1, per: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18], blocks: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4] }, M: { fmt: 0, per: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26], blocks: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5] } };
const rawModules = (v) => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v >= 7) r -= 36; } return r; };
const dataWords = (v, e) => Math.floor(rawModules(v) / 8) - ECC[e].per[v - 1] * ECC[e].blocks[v - 1];
const gfMul = (a, b) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((b >>> i) & 1) * a; } return z; };
function rsDiv(data, deg) {
  const gen = new Array(deg).fill(0); gen[deg - 1] = 1; let root = 1;
  for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { gen[j] = gfMul(gen[j], root); if (j + 1 < deg) gen[j] ^= gen[j + 1]; } root = gfMul(root, 2); }
  const res = new Array(deg).fill(0); for (const b of data) { const f = b ^ res.shift(); res.push(0); gen.forEach((c, i) => { res[i] ^= gfMul(c, f); }); } return res;
}
/** @param {string} text @param {'L'|'M'} ecl @returns {boolean[][]} dark modules (true = dark), without the quiet zone */
export function qrMatrix(text, ecl = 'M') {
  const bytes = [...new TextEncoder().encode(String(text))]; let ver = 1; while (ver <= 10 && dataWords(ver, ecl) * 8 < 4 + (ver < 10 ? 8 : 16) + bytes.length * 8) ver++;
  if (ver > 10) throw new Error('too-long');
  const bits = []; const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); }; put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
  const cap = dataWords(ver, ecl) * 8; put(0, Math.min(4, cap - bits.length)); while (bits.length % 8) bits.push(0); for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) put(p, 8);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const nb = ECC[ecl].blocks[ver - 1], per = ECC[ecl].per[ver - 1], raw = Math.floor(rawModules(ver) / 8), shortLen = Math.floor(raw / nb), nShort = nb - (raw % nb), blocks = []; let k = 0;
  for (let i = 0; i < nb; i++) { const len = shortLen - per + (i < nShort ? 0 : 1), d = data.slice(k, k + len); k += len; const e = rsDiv(d, per); if (i < nShort) d.push(0); blocks.push(d.concat(e)); }
  const all = []; for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - per || j >= nShort) all.push(b[i]); });
  const size = ver * 4 + 17, m = Array.from({ length: size }, () => new Array(size).fill(false)), fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, d) => { m[y][x] = d; fn[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4); } };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  const na = ver === 1 ? 0 : Math.floor(ver / 7) + 2, step = ver === 1 ? 0 : Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2, pos = [6]; for (let p = size - 7; pos.length < na; p -= step) pos.splice(1, 0, p);
  for (let a = 0; a < na; a++) for (let b = 0; b < na; b++) { if ((a === 0 && b === 0) || (a === 0 && b === na - 1) || (a === na - 1 && b === 0)) continue; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(pos[a] + dx, pos[b] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }
  const drawFormat = (mask) => { const d = (ECC[ecl].fmt << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const f = ((d << 10) | r) ^ 0x5412, bit = (i) => ((f >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i)); for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i)); set(8, size - 8, true); };
  drawFormat(0);
  if (ver >= 7) { let r = ver; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const f = (ver << 12) | r; for (let i = 0; i < 18; i++) { const a = size - 11 + (i % 3), b = Math.floor(i / 3), d = ((f >>> i) & 1) !== 0; set(a, b, d); set(b, a, d); } }
  let i = 0; for (let right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) { const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - v : v; if (!fn[y][x] && i < all.length * 8) { m[y][x] = ((all[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0; i++; } } }
  const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => ((((x * y) % 2) + ((x * y) % 3)) % 2) === 0, (x, y) => ((((x + y) % 2) + ((x * y) % 3)) % 2) === 0];
  const apply = (mk) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[mk](x, y)) m[y][x] = !m[y][x]; };
  const penalty = () => { let p = 0; for (let t = 0; t < 2; t++) for (let a = 0; a < size; a++) { let run = 1; for (let b = 1; b < size; b++) { const cur = t ? m[b][a] : m[a][b], prev = t ? m[b - 1][a] : m[a][b - 1]; if (cur === prev) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } }
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3; let dark = 0; for (const r of m) for (const c of r) if (c) dark++; p += Math.floor(Math.abs((dark * 20) - size * size * 10) / (size * size)) * 10; return p; };
  let best = 0, bp = Infinity; for (let mk = 0; mk < 8; mk++) { apply(mk); const pe = penalty(); if (pe < bp) { bp = pe; best = mk; } apply(mk); }
  apply(best); drawFormat(best); return m;
}
/** Paints the matrix on a canvas with a 4-module quiet zone. */
export function drawQr(canvas, matrix, px = 6) { const n = matrix.length + 8, g = canvas.getContext('2d'); canvas.width = canvas.height = n * px; g.fillStyle = '#fff'; g.fillRect(0, 0, n * px, n * px); g.fillStyle = '#000'; matrix.forEach((row, y) => row.forEach((d, x) => { if (d) g.fillRect((x + 4) * px, (y + 4) * px, px, px); })); }
