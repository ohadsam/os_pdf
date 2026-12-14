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
