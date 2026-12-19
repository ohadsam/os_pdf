// Performance budgets: a change that makes the scanner maths or the first load much heavier fails here (limits are generous - they catch accidents, not noise).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { renderScene } from '../helpers/scene.js';
import { detectQuad, scanPixels } from '../../web/js/convert/docscan.js';

const scene = renderScene({ quad: [{ x: 240, y: 25 }, { x: 570, y: 45 }, { x: 620, y: 575 }, { x: 180, y: 555 }] });
const time = (fn) => { const t = performance.now(); fn(); return performance.now() - t; };
test('scanner maths stays fast: finding the page < 600 ms, full clean-up of a 800x600 photo < 3 s', () => {
  const d = time(() => detectQuad(scene.data, scene.w, scene.h)), s = time(() => scanPixels(scene, { mode: 'auto' }));
  assert.ok(d < 600, `detect ${d.toFixed(0)} ms`); assert.ok(s < 3000, `scan ${s.toFixed(0)} ms`);
});
const size = (dir, re) => readdirSync(dir, { recursive: true }).filter((f) => re.test(f)).reduce((n, f) => n + statSync(join(dir, f)).size, 0);
test('first-load weight: app code < 1200 KB, styles < 160 KB, brand pictures < 120 KB, guide pictures < 1.2 MB', () => {
  assert.ok(size('web/js', /\.js$/) < 1200e3, `js ${size('web/js', /\.js$/)}`); assert.ok(size('web/css', /\.css$/) < 160e3, 'css'); assert.ok(size('web/art/brand', /\.svg$/) < 120e3, 'brand'); assert.ok(size('web/art/guide', /\.jpg$/) < 1.2e6, 'guide');
});
test('the service worker precache (without vendored libraries) stays small', () => {
  const m = /SHELL = \[([\s\S]*?)\]/.exec(readFileSync('web/sw.js', 'utf8')), files = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).filter((f) => !f.startsWith('vendor/') && !f.endsWith('/'));
  const total = files.reduce((n, f) => { try { return n + statSync(join('web', f)).size; } catch { return n; } }, 0); assert.ok(total < 3.2e6, `shell ${total}`);
});

test('heavy libraries (pdf-lib, fontkit, pdf.js, Tesseract, fonts) are not part of the first-load script graph', async () => {
  const { readFileSync } = await import('node:fs'), { resolve, dirname, relative } = await import('node:path'), root = new URL('../../web/js/', import.meta.url).pathname, seen = new Set();
  const walk = (f) => { if (seen.has(f)) return; seen.add(f); for (const m of readFileSync(f, 'utf8').matchAll(/^\s*(?:import|export)\s[^'"\n]*?from\s+'(\.[^']+)'|^\s*import\s+'(\.[^']+)'/gm)) walk(resolve(dirname(f), m[1] || m[2])); };
  walk(`${root}app.js`); const files = [...seen].map((f) => relative(root, f));
  assert.ok(files.length > 20 && !files.some((f) => f.startsWith('..')), `static graph reaches vendor files: ${files.filter((f) => f.startsWith('..'))}`);
});
