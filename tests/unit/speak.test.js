import test from 'node:test';
import assert from 'node:assert/strict';
import { chunk, langOf } from '../../web/js/speak.js';
test('language by script', () => { assert.equal(langOf('שלום עולם, זה טקסט'), 'he-IL'); assert.equal(langOf('Hello world'), 'en-US'); assert.equal(langOf('Report 2024 דוח'), 'en-US'); assert.equal(langOf('123'), 'en-US'); });
test('chunks stay short and lose nothing', () => {
  const text = 'First sentence. Second one is here! Third? ' + 'word '.repeat(200) + 'End.', parts = chunk(text, 100);
  assert.ok(parts.every((p) => p.length <= 100), 'max length'); assert.equal(parts.join(' ').replace(/\s+/g, ' '), text.replace(/\s+/g, ' ').trim());
  assert.deepEqual(chunk(''), []); assert.deepEqual(chunk('   '), []); assert.equal(chunk('A'.repeat(500), 100).join('').length, 500);
});
