import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = (() => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() }; })();
const T = await import('../../web/js/templates.js');
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
test('templates: sanitised on read - bad kinds, ids, images and control chars are dropped/cleaned', () => {
  assert.equal(T.sanitizeTemplate({ id: 'abcd1234', kind: 'evil' }), null); assert.equal(T.sanitizeTemplate({ id: '../x', kind: 'text' }), null);
  assert.equal(T.sanitizeTemplate({ id: 'abcd1234', kind: 'signature', data: 'data:image/svg+xml;base64,AAAA' }), null); assert.equal(T.sanitizeTemplate({ id: 'abcd1234', kind: 'image', data: 'javascript:alert(1)' }), null);
  assert.equal(T.sanitizeTemplate({ id: 'abcd1234', kind: 'image', data: 'data:image/png;base64,' + 'A'.repeat(T.MAX_IMG_CHARS) }), null);
  const s = T.sanitizeTemplate({ id: 'abcd1234', kind: 'text', name: 'a‮b\u0000', value: 'x‏y', field: 'nonsense' }); assert.equal(s.name, 'ab'); assert.equal(s.value, 'xy'); assert.equal(s.field, 'other');
  assert.equal(T.sanitizeTemplate({ id: 'abcd1234', kind: 'text', field: 'signature', value: 'v' }).field, 'other');
});
test('templates: add/update/remove/limit/profile/wipe', () => {
  localStorage.clear(); assert.equal(T.addTemplate({ kind: 'text', name: 'My name', field: 'name', value: 'Dana' }), 'ok'); assert.equal(T.addTemplate({ kind: 'text', field: 'phone', value: '050-1' }), 'ok'); assert.equal(T.addTemplate({ kind: 'signature', data: PNG }), 'ok'); assert.equal(T.addTemplate({ kind: 'date' }), 'ok');
  assert.deepEqual(T.profileFrom(), { name: 'Dana', phone: '050-1' }); assert.equal(T.addTemplate({ kind: 'image', data: 'nope' }), 'invalid');
  const id = T.getTemplates()[0].id; T.updateTemplate(id, { value: 'Dan' }); assert.equal(T.profileFrom().name, 'Dan'); T.removeTemplate(id); assert.equal(T.getTemplates().length, 3);
  for (let i = 0; i < 60; i++) T.addTemplate({ kind: 'text', field: 'other', value: 'v' }); assert.equal(T.getTemplates().length, T.MAX_TEMPLATES); assert.equal(T.addTemplate({ kind: 'text', value: 'x' }), 'full');
  T.clearTemplates(); assert.equal(T.getTemplates().length, 0);
});
test('templates: corrupt storage yields an empty list; dataToBytes only accepts png/jpeg', () => {
  localStorage.setItem('pdfos.templates', '{not json'); assert.deepEqual(T.getTemplates(), []); localStorage.setItem('pdfos.templates', '"str"'); assert.deepEqual(T.getTemplates(), []);
  globalThis.atob ??= (s) => Buffer.from(s, 'base64').toString('binary'); assert.equal(T.dataToBytes(PNG).mime, 'image/png'); assert.equal(T.dataToBytes('data:text/html;base64,AAAA'), null);
});
