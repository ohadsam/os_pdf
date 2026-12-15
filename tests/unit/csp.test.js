// The page's Content-Security-Policy and the "no inline anything" rules, checked on every run so a loosening shows up as a failing test (not as a quiet hole).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const html = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8'), csp = /Content-Security-Policy"\s+content="([^"]+)"/.exec(html)?.[1] || '', dir = (name) => new Map(csp.split(';').map((d) => d.trim()).filter(Boolean).map((d) => [d.split(/\s+/)[0], d.split(/\s+/).slice(1)]).filter(([k]) => !name || k === name));
test('CSP: nothing is allowed unless named, no inline or eval, only own files plus the update check', () => {
  assert.ok(csp, 'CSP meta tag present'); const d = dir();
  assert.deepEqual(d.get('default-src'), ["'none'"]); assert.deepEqual(d.get('object-src'), ["'none'"]); assert.deepEqual(d.get('base-uri'), ["'none'"]); assert.deepEqual(d.get('form-action'), ["'none'"]); assert.deepEqual(d.get('frame-src'), ["'none'"]);
  for (const k of ['script-src', 'style-src']) assert.deepEqual(d.get(k), ["'self'"], `${k} is own files only`);
  assert.ok(!/unsafe-inline|unsafe-eval|\*\s|data:\s*;|https:(?!\/\/api\.github\.com)\s/.test(csp.replace(/img-src[^;]*/, '')), 'no unsafe-*, no wildcards');
  assert.deepEqual(d.get('connect-src').sort(), ["'self'", 'blob:', 'https://api.github.com'].sort());
});
test('no inline scripts, handlers or style attributes in the page; no remote origins in the manifest or service worker', () => {
  assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>/i.test(html), 'inline <script>'); assert.ok(!/\son[a-z]+\s*=/i.test(html), 'inline event handler'); assert.ok(!/\sstyle\s*=/i.test(html), 'style attribute');
  const web = new URL('../../web/', import.meta.url); for (const f of ['manifest.webmanifest', 'sw.js']) { const src = readFileSync(new URL(f, web), 'utf8'); assert.ok(!/https?:\/\/(?!api\.github\.com|www\.w3\.org)/.test(src.replace(/\/\/.*$/gm, '')), `${f} mentions a remote origin`); }
  assert.ok(readdirSync(new URL('js/', web)).length > 5);
});
