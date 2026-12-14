import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import { render } from '../../scripts/make-changelog.mjs';

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const ctx = readFileSync('docs/CONTEXT.md', 'utf8');
const ver = JSON.parse(readFileSync('web/version.json', 'utf8'));
const log = JSON.parse(readFileSync('web/changelog.json', 'utf8'));

test('docs/CONTEXT.md lists every web, script, test and Android source file (keep the file map current)', () => {
  const files = [...walk('web/js'), ...walk('scripts'), ...walk('tests').filter((f) => /\.(m?js)$/.test(f)), ...walk('android/app/src').filter((f) => f.endsWith('.kt'))].filter((f) => !/Test\.kt$/.test(f));
  assert.deepEqual([...new Set(files.map((f) => basename(f)).filter((n) => !ctx.includes(n)))], [], 'add these to the file map in docs/CONTEXT.md');
});
test('CLAUDE.md points to the context file and the release checklist; the checklist has the store step', () => {
  const c = readFileSync('CLAUDE.md', 'utf8'); assert.match(c, /docs\/CONTEXT\.md/); assert.match(c, /release-checklist/);
  assert.match(readFileSync('.claude/skills/release-checklist/SKILL.md', 'utf8'), /OS APPs & Downs/);
});
test('web/changelog.json: newest first, both languages, running version present, and docs/CHANGELOG.md is in sync', () => {
  assert.equal(log[0].v, ver.version, 'the newest changelog entry must be the running version');
  for (const e of log) { assert.match(e.v, /^\d+\.\d+\.\d+$/); assert.ok(e.en.length > 0 && e.he.length > 0, `${e.v}: both languages`); assert.ok([...e.en, ...e.he].every((l) => l.length < 200 && !l.includes('\n'))); }
  assert.equal(readFileSync('docs/CHANGELOG.md', 'utf8'), render(log), 'run npm run changelog');
});
test('every web file is in the service worker SHELL (run scripts/update-shell.mjs)', () => {
  const sw = readFileSync('web/sw.js', 'utf8'), shell = new Set([...sw.matchAll(/^\s+'([^']+)',$/gm)].map((m) => m[1]));
  const want = walk('web').map((f) => f.replace(/^web\//, '')).filter((r) => r !== 'sw.js' && !r.startsWith('vendor/pdfjs/standard_fonts/') && !r.startsWith('vendor/tesseract/') && !r.startsWith('art/guide/') && !/LICENSE/i.test(r) && !r.endsWith('.map'));
  assert.deepEqual(want.filter((r) => !shell.has(r)), []); assert.deepEqual([...shell].filter((r) => r !== './' && !want.includes(r)), []);
});
test('Android: version comes from web/version.json, the update URLs match the release assets the workflow publishes', () => {
  assert.match(readFileSync('android/app/build.gradle.kts', 'utf8'), /web\/version\.json/);
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8'), um = readFileSync('android/app/src/main/java/com/ohadsam/pdfos/UpdateMath.kt', 'utf8');
  assert.match(ci, /dist\/pdfos\.apk\.sha256/); assert.match(um, /APK_NAME = "pdfos\.apk"/); assert.match(readFileSync('web/js/update.js', 'utf8'), /APK_NAME = 'pdfos\.apk'/);
});
