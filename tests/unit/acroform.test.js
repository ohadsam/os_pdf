// Native form filling: values land in the real fields, Hebrew keeps its logical value, flatten removes the fields.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fillForm as fill, readForm } from '../../web/js/pdf/acroform.js';
const deps = { fontkit: (() => { const m = { exports: {} }; new Function('module', 'exports', readFileSync('web/vendor/fontkit.umd.min.js', 'utf8'))(m, m.exports); return m.exports; })(), fontData: new Uint8Array(readFileSync('web/vendor/fonts/LiberationSans-Regular.ttf')) };
const fillForm = (b, v, o = {}) => fill(b, v, { ...deps, ...o });
const src = new Uint8Array(readFileSync('tests/fixtures/acroform.pdf')), by = (l, n) => l.find((f) => f.name === n);
test('fills text, check box, radio and drop-down fields', async () => {
  const out = await fillForm(src, { full_name: 'Dana Levi', email: 'dana@example.com', agree: true, size: 'M', city: 'Haifa', notes: 'line 1\nline 2', nope: 'ignored' }), f = await readForm(out);
  assert.equal(by(f, 'full_name').value, 'Dana Levi'); assert.equal(by(f, 'agree').value, true); assert.equal(by(f, 'size').value, 'M'); assert.equal(by(f, 'city').value, 'Haifa'); assert.equal(by(f, 'notes').value, 'line 1\nline 2'); assert.equal(by(f, 'id_number').value, '');
  const un = await readForm(await fillForm(out, { agree: false })); assert.equal(by(un, 'agree').value, false); assert.equal(by(un, 'full_name').value, 'Dana Levi', 'untouched fields keep their values');
});
test('Hebrew values: stored in logical order, unknown options and characters do not break', async () => {
  const out = await fillForm(src, { full_name: 'דנה לוי', size: 'XL', city: 'Nowhere', notes: '日本 ok' }), f = await readForm(out);
  assert.equal(by(f, 'full_name').value, 'דנה לוי'); assert.equal(by(f, 'size').value, ''); assert.match(by(f, 'notes').value, /\? ok|\?+ ok/);
});
test('flatten turns the filled form into plain page content', async () => {
  const out = await fillForm(src, { full_name: 'Dana' }, { flatten: true }); assert.equal((await readForm(out)).length, 0); assert.ok(out.length > 1000);
});
