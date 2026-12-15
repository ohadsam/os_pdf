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

import { layoutText } from '../../web/js/pdf/textlayout.js';
import { parseRange, planPrint, fitRect, sheetSize } from '../../web/js/pdf/printplan.js';
import { norm, score, searchList, searchText, searchTemplates } from '../../web/js/search.js';
import { FEATURES } from '../../web/js/searchIndex.js';
import { t } from '../../web/js/i18n.js';
const mw = (s) => s.length * 6; // 6pt per character
test('text layout: Hebrew lines align right, Latin left, wrapping inside a box, explicit alignment wins', () => {
  const l = layoutText({ text: 'Hello wide line here\nשלום', size: 10, w: 0 }, mw, 600);
  assert.equal(l.lines[0].x, 0); assert.ok(l.lines[1].x > 60 && Math.abs(l.lines[1].x + l.lines[1].w - l.width) < 0.01, 'Hebrew line ends at the right edge');
  assert.equal(layoutText({ text: 'שלום', size: 10, align: 'left' }, mw, 600).lines[0].x, 0);
  const c = layoutText({ text: 'ab\nabcdef', size: 10, align: 'center' }, mw, 600); assert.equal(c.lines[0].x, (c.width - c.lines[0].w) / 2);
  const wrapped = layoutText({ text: 'one two three four five six', size: 10, w: 60 / 600 }, mw, 600); assert.ok(wrapped.lines.length > 2); assert.ok(wrapped.lines.every((x) => x.w <= 60.01));
  assert.equal(layoutText({ text: 'a\n\nb', size: 10 }, mw, 600).lines.length, 3);
  assert.equal(layoutText({ text: 'שלום עולם', size: 10 }, mw, 600).lines[0].text, 'םלוע םולש');
});
test('print plan: page ranges, paper, n-up grids, fit', () => {
  assert.deepEqual(parseRange('1-3, 5', 10), [1, 2, 3, 5]); assert.deepEqual(parseRange('', 3), [1, 2, 3]); assert.deepEqual(parseRange('9-2', 4), [2, 3, 4]); assert.equal(parseRange('x', 3), null); assert.equal(parseRange('20', 3), null); assert.deepEqual(parseRange('2,2,1', 5), [1, 2]);
  const sizes = Array.from({ length: 5 }, () => ({ w: 595, h: 842 }));
  const p1 = planPrint({}, sizes); assert.equal(p1.sheets.length, 5); assert.ok(!p1.sheet.landscape); const c = p1.sheets[0].cells[0]; assert.ok(c.x >= 18 && c.x + c.w <= 595.28 - 18 + 0.01 && c.y + c.h <= 841.89 - 18 + 0.01);
  const p4 = planPrint({ per: 4 }, sizes); assert.equal(p4.sheets.length, 2); assert.equal(p4.sheets[0].cells.length, 4); assert.ok(p4.sheets[0].cells[1].x > p4.sheets[0].cells[0].x && p4.sheets[0].cells[2].y > p4.sheets[0].cells[0].y);
  assert.ok(planPrint({ per: 2 }, sizes).sheet.landscape); assert.ok(!planPrint({ per: 2, orient: 'portrait' }, sizes).sheet.landscape); assert.equal(planPrint({ range: '2-3' }, sizes).sheets.length, 2); assert.equal(planPrint({ range: 'zz' }, sizes), null);
  assert.ok(sheetSize({ per: 1, orient: 'auto', paper: 'letter' }, { w: 800, h: 400 }).landscape);
  const r = fitRect({ w: 100, h: 200 }, { x: 0, y: 0, w: 400, h: 400 }); assert.equal(r.h, 400); assert.equal(r.x, 100); const a = fitRect({ w: 100, h: 200 }, { x: 0, y: 0, w: 400, h: 400 }, 'actual'); assert.equal(a.h, 200);
});
test('global search: Hebrew/English, niqqud and quotes ignored, ranking, templates, text in the file', () => {
  assert.equal(norm('שָׁלוֹם  "עולם"'), 'שלום עולם'); assert.ok(score('הדפס', 'הדפסה מדפסת') > 0); assert.equal(score('xyz', 'print'), 0); assert.equal(score('print layout', 'print the layout'), 9); assert.equal(score('print layout', 'print'), 0);
  const list = FEATURES.map((f) => ({ ...f, title: t(`s.${f.id}`, {}, 'en'), hint: t(`s.${f.id}.h`, {}, 'en') }));
  assert.equal(searchList('print', list)[0].id, 'print'); assert.equal(searchList('הדפסה', FEATURES.map((f) => ({ ...f, title: t(`s.${f.id}`, {}, 'he'), hint: '' })))[0].id, 'print');
  assert.ok(searchList('whatsapp', list).some((f) => f.id === 'share')); assert.ok(searchList('חתימה', list).some((f) => f.id === 'sign')); assert.ok(searchList('grayscale', list).some((f) => f.id === 'print')); assert.equal(searchList('qqqqzzz', list).length, 0);
  const tpls = [{ id: 'a', kind: 'text', name: 'My phone', field: 'phone', value: '050-1234567' }, { id: 'b', kind: 'signature', name: 'Sig' }];
  assert.deepEqual(searchTemplates('1234', tpls).map((x) => x.id), ['a']); assert.deepEqual(searchTemplates('sig', tpls).map((x) => x.id), ['b']);
  const hits = searchText('quarterly report', [{ str: 'The Quarterly', page: 1 }, { str: 'report is here', page: 1 }, { str: 'nothing', page: 2 }]); assert.equal(hits.length, 1); assert.equal(hits[0].page, 1); assert.match(hits[0].snippet, /Quarterly/);
  assert.deepEqual(searchText('', [{ str: 'x', page: 1 }]), []);
});
test('every feature in the global search has both-language titles and a real route', () => {
  const routes = new Set(['/', '/view', '/edit', '/convert', '/templates', '/settings', '/about', '/guide', '/search', '/write', '/organize', '/scan', '/compare']);
  for (const f of FEATURES) { for (const l of ['he', 'en']) { assert.ok(t(`s.${f.id}`, {}, l) !== `s.${f.id}`, `${f.id} ${l}`); assert.ok(t(`s.${f.id}.h`, {}, l) !== `s.${f.id}.h`); } assert.ok(routes.has(f.to), f.id); assert.ok(f.kw.length > 10); }
});

test('outline: nested entries get pages, named destinations resolve, broken ones keep the title, size is bounded', async () => {
  const { outlineOf } = await import('../../web/js/pdf/outline.js');
  const pages = { A: 0, B: 4 }, pdf = { getOutline: async () => [{ title: ' Intro ', dest: [{ ref: 'A' }], items: [{ title: 'Deep', dest: 'named' }] }, { title: 'Broken', dest: 'nope' }, { title: '' }], getDestination: async (n) => { if (n === 'named') return [{ ref: 'B' }]; throw new Error('x'); }, getPageIndex: async (r) => pages[r.ref] };
  assert.deepEqual(await outlineOf(pdf), [{ title: 'Intro', page: 1, level: 0 }, { title: 'Deep', page: 5, level: 1 }, { title: 'Broken', page: 0, level: 0 }]);
  assert.deepEqual(await outlineOf({ getOutline: async () => null }), []);
  assert.equal((await outlineOf({ getOutline: async () => Array.from({ length: 900 }, (_, i) => ({ title: `t${i}`, dest: [i] })), getPageIndex: async () => 0 })).length, 500);
});
test('markdown: a huge line of brackets does not freeze the parser', async () => {
  const { parseMd } = await import('../../web/js/convert/markdown.js'); const t0 = Date.now();
  parseMd('['.repeat(1e6)); parseMd('[a'.repeat(5e5) + ']'); assert.ok(Date.now() - t0 < 3000);
  assert.equal(parseMd('see [x](https://e.com)')[0].runs.map((r) => r.text).join(''), 'see x (https://e.com)');
});

test('sbom: every vendored library is listed with version and licence (CycloneDX)', async () => {
  const { buildSbom } = await import('../../scripts/make-sbom.mjs'), { readFileSync } = await import('node:fs'), vendor = JSON.parse(readFileSync(new URL('../../web/vendor/VENDOR.json', import.meta.url), 'utf8'));
  const s = buildSbom(vendor, '9.9.9'); assert.equal(s.bomFormat, 'CycloneDX'); assert.equal(s.components.length, vendor.libs.length); assert.ok(s.components.every((c) => c.name && c.version && c.licenses[0].license.name)); assert.equal(s.metadata.component.version, '9.9.9');
});
test('compare: word diff finds added, removed and unchanged words; context shortening keeps the changes', async () => {
  const { diffWords, withContext, comparePages } = await import('../../web/js/pdf/compare.js');
  const r = diffWords('the quick brown fox jumps', 'the quick red fox jumps high'); assert.deepEqual(r.map((x) => `${x.t}:${x.text}`), ['same:the quick', 'del:brown', 'add:red', 'same:fox jumps', 'add:high']);
  assert.deepEqual(diffWords('', ''), []); assert.equal(diffWords('a b c', 'a b c').every((x) => x.t === 'same'), true);
  const long = diffWords('w '.repeat(40) + 'old ' + 'w '.repeat(40), 'w '.repeat(40) + 'new ' + 'w '.repeat(40)), short = withContext(long, 3); assert.ok(short.length < 8 && short.some((x) => x.t === 'del') && short.some((x) => x.t === 'add') && short.some((x) => x.t === 'gap'));
  const pages = await comparePages(async (n) => ['one two', 'same'][n - 1], async (n) => ['one three', 'same', 'extra page'][n - 1], 2, 3); assert.deepEqual(pages.map((p) => p.same), [false, true, false]); assert.equal(pages[2].added, 2);
});
test('smart output names say what was done and never stack suffixes', async () => {
  const { outName } = await import('../../web/js/pdf/names.js');
  assert.equal(outName('Contract.pdf', [{ kind: 'image', sig: true }]), 'Contract-signed.pdf'); assert.equal(outName('Contract-signed.pdf', [{ kind: 'text' }]), 'Contract-edited.pdf'); assert.equal(outName('f.pdf', [], true), 'f-filled.pdf');
  assert.equal(outName('f.pdf', [{ sig: true }], true), 'f-filled-signed.pdf'); assert.equal(outName('f.pdf', [{ kind: 'mark', mark: 'redact' }]), 'f-redacted.pdf'); assert.equal(outName('f.pdf', [{ kind: 'mark', mark: 'hl' }]), 'f-marked.pdf'); assert.equal(outName('.pdf', []), 'document-pdfOS.pdf');
});

test('splitPlan: every N pages and explicit ranges, rejecting nonsense', async () => {
  const { splitPlan } = await import('../../web/js/pdf/organize.js');
  assert.deepEqual(splitPlan(5, { every: 2 }), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(splitPlan(9, { ranges: '1-3, 5, 9-7' }), [[1, 2, 3], [5], [7, 8, 9]]);
  assert.equal(splitPlan(5, { ranges: '1-9' }), null); assert.equal(splitPlan(5, { ranges: 'abc' }), null); assert.equal(splitPlan(5, { ranges: '' }), null); assert.equal(splitPlan(5, { every: 0 }), null);
  assert.equal(splitPlan(500, { every: 1 }), null); // more than 100 files is refused
});

test('compare: changed words map to boxes on the page', async () => {
  const { diffWords, changedWords, wordBoxes } = await import('../../web/js/pdf/compare.js');
  const runs = diffWords('the quick brown fox', 'the slow brown fox jumps'), c = changedWords(runs);
  assert.deepEqual([...c.del], [1]); assert.deepEqual([...c.add], [1, 4]);
  const items = [{ str: 'the quick', x: 10, y: 50, w: 90, h: 10 }, { str: 'brown fox', x: 110, y: 50, w: 90, h: 10 }];
  const boxes = wordBoxes(items, c.del); assert.equal(boxes.length, 1); assert.ok(boxes[0].x > 10 + 90 * 3 / 9 - 1 && boxes[0].x < 10 + 90 * 5 / 9 + 1, 'second word of the first piece'); assert.ok(boxes[0].y < 50);
  assert.equal(wordBoxes(items, new Set([0, 1, 2, 3]), 2).length, 2); // capped
});
