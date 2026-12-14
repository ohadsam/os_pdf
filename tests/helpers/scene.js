// Synthetic "photo of a page on a table" for tests: a white page with text-like bars, seen in perspective, with a shadow and noise. Pure (no DOM).
import { deflateSync } from 'node:zlib';
import { homography } from '../../web/js/convert/docscan.js';
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
/** quad = 4 pixel points [tl,tr,br,bl] where the page sits. shadow 0..1 darkens the right side; bg = table grey. */
export function renderScene({ w = 800, h = 600, quad, shadow = 0.45, bg = 70, tint = [1, 1, 0.92] } = {}) {
  const d = new Uint8ClampedArray(w * h * 4), PW = 600, PH = 849, H = homography(quad, [{ x: 0, y: 0 }, { x: PW, y: 0 }, { x: PW, y: PH }, { x: 0, y: PH }]);
  const ink = (u, v) => { const row = Math.floor((v - 80) / 34); if (v < 80 || row > 20 || u < 60 || u > PW - 60) return false; const inRow = (v - 80) % 34 < 12; if (!inRow) return false; const len = 380 + ((row * 53) % 140); return u - 60 < len && ((Math.floor((u - 60) / 9) + row) % 5 !== 4); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const z = H[6] * x + H[7] * y + 1, u = (H[0] * x + H[1] * y + H[2]) / z, v = (H[3] * x + H[4] * y + H[5]) / z, o = (y * w + x) * 4, n = (rnd() - 0.5) * 10; let r, g, b;
    if (u >= 0 && u < PW && v >= 0 && v < PH) { const sh = 1 - shadow * Math.min(1, Math.max(0, (x / w - 0.25) / 0.75)); const base = ink(u, v) ? 35 : 238; r = base * tint[0] * sh; g = base * tint[1] * sh; b = base * tint[2] * sh; } else { const s = bg + 25 * (y / h); r = g = b = s; }
    d[o] = r + n; d[o + 1] = g + n; d[o + 2] = b + n; d[o + 3] = 255;
  }
  return { data: d, w, h, page: { PW, PH } };
}
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** RGBA -> PNG bytes (for looking at results and for the fake camera). */
export function encodePng({ data, w, h }) {
  const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(data.buffer, data.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const chunk = (t, body) => { const len = Buffer.alloc(4); len.writeUInt32BE(body.length); const tb = Buffer.concat([Buffer.from(t), body]), c = Buffer.alloc(4); c.writeUInt32BE(crc(tb)); return Buffer.concat([len, tb, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
/** RGBA frames -> a .y4m file Chromium can use as a fake camera (--use-file-for-fake-video-capture). */
export function toY4M({ data, w, h }, frames = 30) {
  const head = Buffer.from(`YUV4MPEG2 W${w} H${h} F15:1 Ip A1:1 C420jpeg\n`), Y = Buffer.alloc(w * h), U = Buffer.alloc((w / 2) * (h / 2)), V = Buffer.alloc((w / 2) * (h / 2));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2]; Y[y * w + x] = 0.299 * r + 0.587 * g + 0.114 * b; if (!(x & 1) && !(y & 1)) { const j = (y / 2) * (w / 2) + x / 2; U[j] = 128 - 0.1687 * r - 0.3313 * g + 0.5 * b; V[j] = 128 + 0.5 * r - 0.4187 * g - 0.0813 * b; } }
  const f = Buffer.concat([Buffer.from('FRAME\n'), Y, U, V]); return Buffer.concat([head, ...Array.from({ length: frames }, () => f)]);
}
