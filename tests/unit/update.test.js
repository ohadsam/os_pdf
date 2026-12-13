import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = { getItem: () => null, setItem() {} };
const U = await import('../../web/js/update.js');
test('versions compare numerically', () => { assert.ok(U.isNewer('0.10.0', '0.9.9')); assert.ok(!U.isNewer('1.0.0', '1.0.0')); assert.ok(U.isNewer('1.0.1', '1.0.0')); assert.ok(!U.isNewer('0.9.0', '0.10.0')); });
test('release names/tags give a version', () => { assert.equal(U.versionOf('v1.2.3 (build 9)'), '1.2.3'); assert.equal(U.versionOf('build-9'), null); assert.equal(U.versionOf('release 10.20.30'), '10.20.30'); });
test('release notes parse "- en:/- he:" lines; unknown formats fall back to plain lines', () => {
  const n = U.parseNotes('- en: Fast\n- he: מהיר\n- en: Safe\n- he: בטוח\n'); assert.deepEqual(n.en, ['Fast', 'Safe']); assert.deepEqual(n.he, ['מהיר', 'בטוח']);
  const f = U.parseNotes('## Changes\n- one\n- two'); assert.deepEqual(f.en, ['Changes', 'one', 'two']); assert.deepEqual(U.parseNotes('').en, []);
});
