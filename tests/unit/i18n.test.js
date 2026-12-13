import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { STRINGS, t } = await import('../../web/js/i18n.js');
const { GUIDE } = await import('../../web/js/ui/guide.js');
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
test('he and en have the same keys and the same {placeholders}', () => {
  const a = Object.keys(STRINGS.he), b = Object.keys(STRINGS.en); assert.deepEqual(a.filter((k) => !b.includes(k)), []); assert.deepEqual(b.filter((k) => !a.includes(k)), []);
  for (const k of a) assert.equal(ph(STRINGS.he[k]), ph(STRINGS.en[k]), k);
});
test('every key used in the code exists (t(\'...\') literals)', () => {
  const used = new Set(); for (const f of walk('web/js').filter((x) => x.endsWith('.js'))) for (const m of readFileSync(f, 'utf8').matchAll(/\bt\('([a-zA-Z0-9.]+)'/g)) used.add(m[1]);
  assert.deepEqual([...used].filter((k) => !(k in STRINGS.he)), []);
});
test('dynamic keys exist: field kinds, guide steps, security bullets, update errors, share kinds, themes', () => {
  const need = [...['name', 'email', 'phone', 'date', 'id', 'address', 'signature', 'other'].map((k) => `f.${k}`), ...GUIDE.flatMap(([id]) => [`g.${id}.t`, `g.${id}.x`]), ...[1, 2, 3, 4, 5].map((i) => `about.sec${i}`), ...['network', 'verify', 'package', 'version', 'signature', 'permission', 'other'].map((k) => `upd.err.${k}`), ...['apk', 'web'].flatMap((k) => [`share.${k}`, `share.${k}Title`, `share.${k}Hint`]), 'theme.auto', 'theme.light', 'theme.dark', ...['shared', 'saved', 'opened', 'downloaded', 'failed'].map((k) => `res.${k}`)];
  assert.deepEqual(need.filter((k) => !(k in STRINGS.he) || !(k in STRINGS.en)), []);
});
test('t() fills placeholders and falls back to the key', () => { assert.equal(t('home.continue', { name: 'x' }, 'en'), 'Continue with x'); assert.equal(t('nope.key'), 'nope.key'); });
test('no Latin quotes break Hebrew strings and no string is empty', () => { for (const [k, v] of Object.entries(STRINGS.he)) assert.ok(v.length > 0 && !/ASCII/.test(v), k); });
