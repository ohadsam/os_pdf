// Document scanner maths on synthetic photos: page found, straightened, shadow and colour cast gone, ink kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderScene } from '../helpers/scene.js';
import { detectQuad, scanPixels, outputSize, homography, warp, rotate, finish, blur, orderCorners, SCAN_MODES } from '../../web/js/convert/docscan.js';

const QUAD = [{ x: 240, y: 25 }, { x: 570, y: 45 }, { x: 620, y: 575 }, { x: 180, y: 555 }];
const scene = renderScene({ quad: QUAD });
const stats = (img, x0, y0, x1, y1) => { let s = 0, s2 = 0, n = 0, mn = 255; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const v = img.data[(y * img.w + x) * 4]; s += v; s2 += v * v; n++; mn = Math.min(mn, v); } const m = s / n; return { mean: m, sd: Math.sqrt(Math.max(0, s2 / n - m * m)), min: mn }; };

test('the page is found within 4% of the picture size', () => {
  const q = detectQuad(scene.data, scene.w, scene.h); assert.ok(q.found);
  q.corners.forEach((c, i) => { assert.ok(Math.abs(c.x * scene.w - QUAD[i].x) < 0.04 * scene.w, `x${i}`); assert.ok(Math.abs(c.y * scene.h - QUAD[i].y) < 0.04 * scene.h, `y${i}`); });
});
test('no page in a plain picture: whole frame, found=false', () => {
  const d = new Uint8ClampedArray(200 * 150 * 4).fill(120); for (let i = 3; i < d.length; i += 4) d[i] = 255;
  const q = detectQuad(d, 200, 150); assert.equal(q.found, false); assert.equal(q.corners.length, 4);
});
test('scanner look: shadow flattened, paper white, ink dark, colour cast removed', () => {
  for (const mode of ['document', 'color', 'auto']) {
    const r = scanPixels(scene, { mode }), left = stats(r, 8, 8, 30, r.h - 8), right = stats(r, r.w - 30, 8, r.w - 8, r.h - 8);
    assert.ok(left.mean > 240 && right.mean > 240, `${mode} paper white (${left.mean.toFixed(0)}, ${right.mean.toFixed(0)})`); assert.ok(Math.abs(left.mean - right.mean) < 8, `${mode} shadow gone`);
    const body = stats(r, Math.round(r.w * 0.1), Math.round(r.h * 0.08), Math.round(r.w * 0.9), Math.round(r.h * 0.5)); assert.ok(body.min < 80, `${mode} ink stays dark`);
  }
  const c = scanPixels(scene, { mode: 'color' }), i = (5 * c.w + 20) * 4; assert.ok(Math.abs(c.data[i] - c.data[i + 2]) < 10, 'cast removed');
});
test('black and white is only black and white (with soft edges) and a blank page stays blank', () => {
  const r = scanPixels(scene, { mode: 'bw' }); let mid = 0; for (let i = 0; i < r.data.length; i += 4) if (r.data[i] > 40 && r.data[i] < 215) mid++; assert.ok(mid / (r.w * r.h) < 0.08, 'mostly binary');
  const blank = { data: new Uint8ClampedArray(100 * 100 * 4).fill(235), w: 100, h: 100 }; for (let i = 0; i < blank.data.length; i += 16) blank.data[i] = 228; finish(blank, 'bw'); assert.ok(blank.data.every((v, i) => i % 4 === 3 || v === 255));
});
test('size snaps to A4, perspective maths round-trips, rotation is exact', () => {
  const o = outputSize([{ x: 0, y: 0 }, { x: 205, y: 0 }, { x: 205, y: 300 }, { x: 0, y: 300 }]); assert.ok(Math.abs(o.h / o.w - 1.4142) < 0.01);
  const H = homography([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], [{ x: 1, y: 2 }, { x: 21, y: 4 }, { x: 25, y: 30 }, { x: -3, y: 22 }]); assert.ok(Math.abs(H[2] - 1) < 1e-9 && Math.abs(H[5] - 2) < 1e-9);
  const img = { data: new Uint8ClampedArray(4 * 3 * 4), w: 4, h: 3 }; for (let i = 0; i < 12; i++) { img.data[i * 4] = i * 20; img.data[i * 4 + 3] = 255; }
  let r = img; for (let k = 0; k < 4; k++) r = rotate(r, 1); assert.deepEqual([...r.data], [...img.data]); assert.equal(rotate(img, 1).w, 3);
  const w = warp(img.data, 4, 3, [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 }], 4, 3); assert.ok(w.data.every((v, i) => Math.abs(v - img.data[i]) < 1));
});
test('helpers: corner order, blur keeps a flat area flat, modes list', () => {
  assert.deepEqual(orderCorners([{ x: 9, y: 9 }, { x: 0, y: 9 }, { x: 9, y: 0 }, { x: 0, y: 0 }]), [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }, { x: 0, y: 9 }]);
  assert.ok(blur(new Float32Array(100).fill(7), 10, 10, 3).every((v) => Math.abs(v - 7) < 1e-4)); assert.ok(SCAN_MODES.includes('bw'));
});

import { layoutPixels, adjust, assess, advice, PAGE_SIZES } from '../../web/js/convert/docscan.js';
test('page size: A4 landscape/portrait, fit keeps everything, fill covers, auto keeps the shape', () => {
  const img = { data: new Uint8ClampedArray(200 * 100 * 4).fill(0), w: 200, h: 100 }; for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
  const a = layoutPixels(img, 'a4', 'portrait', 'fit'); assert.deepEqual(a.page, PAGE_SIZES.a4); assert.ok(Math.abs(a.h / a.w - 842 / 595) < 0.01); assert.equal(a.data[0], 255, 'white margin'); assert.equal(a.data[(Math.floor(a.h / 2) * a.w + Math.floor(a.w / 2)) * 4], 0, 'picture in the middle');
  const l = layoutPixels(img, 'a4', 'auto', 'fill'); assert.deepEqual(l.page, [842, 595]); assert.equal(l.data[0], 0, 'fill leaves no margin');
  const u = layoutPixels(img, 'auto'); assert.ok(Math.abs(u.page[0] / u.page[1] - 2) < 0.02);
  assert.equal(adjust({ data: new Uint8ClampedArray([100, 100, 100, 255]), w: 1, h: 1 }, { bright: 20 }).data[0], 151);
});
test('quality advice: a sharp page is good, a blurred / dark / unfound one gets tips', () => {
  const r = scanPixels(scene, { mode: 'document', corners: detectQuad(scene.data, scene.w, scene.h).corners, found: true }); assert.ok(r.quality.sharp > 20, `sharp ${r.quality.sharp}`);
  const a = advice(r.quality, r.srcLong); assert.ok(!a.tips.includes('blur'), a.tips.join());
  const soft = { data: new Uint8ClampedArray(scene.data), w: scene.w, h: scene.h }, g = blur(soft.data.filter((_, i) => i % 4 === 0), scene.w, scene.h, 6); for (let i = 0; i < g.length; i++) { soft.data[i * 4] = soft.data[i * 4 + 1] = soft.data[i * 4 + 2] = g[i]; }
  const qs = assess(soft, [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.1, y: 0.9 }], true); assert.ok(advice(qs).tips.includes('blur'), `blurred ${qs.sharp}`);
  assert.ok(advice({ found: false, sharp: 99, light: 200, shadow: 0, tilt: 0, cut: false }).tips.includes('nopage')); assert.ok(advice({ found: true, sharp: 99, light: 60, shadow: 0.5, tilt: 0.3, cut: false }, 3000).tips.join() === 'dark,shadow,angle');
  const dark = scanPixels(scene, { mode: 'document', bright: -40 }); assert.ok(dark.data[0] < 255);
});

import { stackTwo, PRESETS } from '../../web/js/convert/docscan.js';
test('two sides on one page: A4 page, both pictures present, white between', () => {
  const mk = (v) => { const d = new Uint8ClampedArray(160 * 100 * 4).fill(v); for (let i = 3; i < d.length; i += 4) d[i] = 255; return { data: d, w: 160, h: 100 }; };
  const s = stackTwo(mk(0), mk(90)); assert.deepEqual(s.page, [595, 842]); const at = (fx, fy) => s.data[(Math.floor(fy * s.h) * s.w + Math.floor(fx * s.w)) * 4];
  assert.equal(at(0.5, 0.25), 0); assert.equal(at(0.5, 0.75), 90); assert.equal(at(0.5, 0.5), 255); assert.ok(PRESETS.receipt.mode === 'bw');
});

test('exif: time taken is read from a JPEG and pictures sort by it', async () => {
  const { exifTaken, sortByTaken } = await import('../../web/js/convert/exif.js');
  const str = '2026:03:04 05:06:07\0', tiff = new Uint8Array(64), dv = new DataView(tiff.buffer); tiff.set([0x49, 0x49, 0x2a, 0], 0); dv.setUint32(4, 8, true);
  dv.setUint16(8, 1, true); dv.setUint16(10, 0x8769, true); dv.setUint16(12, 4, true); dv.setUint32(14, 1, true); dv.setUint32(18, 26, true); // IFD0: pointer to the Exif IFD
  dv.setUint16(26, 1, true); dv.setUint16(28, 0x9003, true); dv.setUint16(30, 2, true); dv.setUint32(32, 20, true); dv.setUint32(36, 44, true); tiff.set([...str].map((c) => c.charCodeAt(0)), 44); // DateTimeOriginal -> text at 44
  const ex = [...tiff];
  const seg = [0x45, 0x78, 0x69, 0x66, 0, 0, ...ex], len = seg.length + 2, jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 255, ...seg, 0xff, 0xd9]);
  assert.equal(exifTaken(jpeg), new Date(2026, 2, 4, 5, 6, 7).getTime());
  assert.equal(exifTaken(new Uint8Array([1, 2, 3])), null); assert.equal(exifTaken(jpeg.subarray(0, 30)), null);
  assert.deepEqual(sortByTaken([{ n: 'a', taken: 5 }, { n: 'b', taken: null }, { n: 'c', taken: 1 }, { n: 'd', taken: null }]).map((x) => x.n), ['c', 'a', 'b', 'd']);
});
