import test from 'node:test';
import assert from 'node:assert/strict';
import { toVisual, visualTokens, hasRtl, isRtlText } from '../../web/js/pdf/bidi.js';
import { tokenize, wrap, paginate } from '../../web/js/pdf/layout.js';
import { detectLabels, kindOfLabel, valueFor, detectWidgets } from '../../web/js/pdf/fields.js';

test('bidi: Latin untouched, Hebrew reversed, mixed runs keep Latin order, brackets mirror', () => {
  assert.equal(toVisual('hello world'), 'hello world'); assert.equal(toVisual('שלום'), 'םולש');
  assert.equal(toVisual('שלום world', true), 'world םולש'); assert.equal(toVisual('(אב)', true), '(בא)'); assert.equal(toVisual('אב 12', true), '12 בא');
  assert.ok(hasRtl('א') && !hasRtl('a')); assert.ok(isRtlText('  שלום')); assert.ok(!isRtlText('hi שלום'));
});
test('bidi: token-level reorder for mixed styles', () => {
  const v = visualTokens([{ text: 'שלום' }, { text: ' ' }, { text: 'עולם' }], true).map((t) => t.text).join('');
  assert.equal(v, 'םלוע םולש');
  assert.deepEqual(visualTokens([{ text: 'a' }, { text: ' ' }, { text: 'b' }], false).map((t) => t.text), ['a', ' ', 'b']);
});
test('layout: wraps at the width, splits over-long words, honours newline', () => {
  const m = (s) => s.length * 5, lines = wrap(tokenize([{ text: 'aaa bbb ccc ddd' }]), 40, m);
  assert.deepEqual(lines.map((l) => l.toks.map((t) => t.text).join('')), ['aaa bbb', 'ccc ddd']);
  assert.ok(wrap(tokenize([{ text: 'x'.repeat(30) }]), 40, m).length >= 4);
  assert.equal(wrap([{ text: 'a' }, { text: '\n' }, { text: 'b' }], 100, m).length, 2);
});
test('layout: paginate moves overflow to a new page and honours breakBefore', () => {
  const items = Array.from({ length: 10 }, () => ({ h: 30, ascent: 24 })), pages = paginate(items, 200, 20, 20);
  assert.ok(pages.length >= 2 && pages[0][0].y === 44); assert.equal(paginate([{ h: 10, ascent: 8 }, { h: 10, ascent: 8, breakBefore: true }], 200, 20, 20).length, 2);
});
test('fields: labels in Hebrew and English map to kinds', () => {
  for (const [s, k] of [['שם:', 'name'], ['Full name', 'name'], ['טלפון נייד:', 'phone'], ['E-mail:', 'email'], ['דוא״ל', 'email'], ['תאריך', 'date'], ['Date:', 'date'], ['חתימה', 'signature'], ['Signature', 'signature'], ['ת.ז.', 'id'], ['כתובת', 'address']]) assert.equal(kindOfLabel(s), k, s);
  assert.equal(kindOfLabel('Introduction'), null);
});
test('fields: flat form labels become boxes beside the label (RTL label -> box on its left)', () => {
  const items = [{ str: 'Name:', x: 50, y: 100, w: 30, h: 11, page: 1 }, { str: 'שם:', x: 400, y: 130, w: 20, h: 11, page: 1 }, { str: 'Signature:', x: 50, y: 400, w: 60, h: 11, page: 1 }, { str: 'Introduction', x: 50, y: 50, w: 60, h: 11, page: 1 }];
  const f = detectLabels(items);
  assert.deepEqual(f.map((x) => x.kind), ['name', 'name', 'signature']); assert.ok(f[0].x > 80); assert.ok(f[1].x < 400 && f[1].rtl); assert.ok(f[2].h >= 40);
  assert.equal(detectLabels([{ str: 'Name of the company is Acme', x: 0, y: 0, w: 5, h: 5, page: 1 }]).length, 0);
});
test('fields: widgets classified by name; values from the profile, date today', () => {
  assert.equal(detectWidgets([{ name: 'applicant_email' }])[0].kind, 'email'); assert.equal(detectWidgets([{ name: 'field1' }])[0].kind, 'text');
  assert.equal(valueFor('phone', { phone: '050' }), '050'); assert.equal(valueFor('name', {}), ''); assert.equal(valueFor('date', {}, new Date(2026, 2, 4)), '04/03/2026');
});
