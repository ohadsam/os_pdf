import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
test('vendored libraries are pinned: every file in web/vendor matches web/vendor/VENDOR.json (sha256) and has its licence', () => {
  const m = JSON.parse(readFileSync('web/vendor/VENDOR.json', 'utf8')), files = walk('web/vendor').filter((f) => !f.endsWith('VENDOR.json')).map((f) => f.replace(/^web\/vendor\//, ''));
  assert.deepEqual(files.filter((f) => !(f in m.files)), [], 'unlisted vendor file'); for (const [f, h] of Object.entries(m.files)) assert.equal(createHash('sha256').update(readFileSync(`web/vendor/${f}`)).digest('hex'), h, f);
  for (const lib of m.libs) assert.ok(files.includes(lib.license), `${lib.name} licence file`);
});
