// Removing personal details, trimming margins (also on rotated pages), reading OCR words - on real PDFs made with pdf-lib. The searchable-PDF builder needs the browser (fontkit) and is covered in e2e.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stripMeta, cropPages } from '../../web/js/pdf/searchable.js';
import { wordsOf } from '../../web/js/convert/ocr.js';
const { PDFDocument } = await import('../../web/vendor/pdf-lib.esm.min.js');
const make = async () => { const d = await PDFDocument.create(); d.setAuthor('Dana Levi'); d.setTitle('Secret plan'); d.setCreator('MyWordProcessor'); d.setKeywords(['private']); d.addPage([600, 800]); const p = d.addPage([600, 800]); p.setRotation({ type: 'degrees', angle: 90 }); return d.save(); };

test('stripMeta: author, title, software, keywords and dates are gone, pages kept', async () => {
  const out = await stripMeta(await make()), d = await PDFDocument.load(out, { updateMetadata: false });
  assert.equal(d.getAuthor() || '', ''); assert.equal(d.getTitle() || '', ''); assert.equal(d.getCreator() || '', ''); assert.equal(d.getPageCount(), 2);
  const raw = Buffer.from(out).toString('latin1'); for (const s of ['Dana Levi', 'Secret plan', 'MyWordProcessor']) assert.ok(!raw.includes(s), s);
});
test('cropPages: margins as seen on screen, including a page rotated 90 degrees; too much is refused', async () => {
  const out = await cropPages(await make(), { left: 10, right: 0, top: 20, bottom: 0 }), d = await PDFDocument.load(out, { updateMetadata: false }), mm = 72 / 25.4;
  const a = d.getPage(0).getCropBox(); assert.ok(Math.abs(a.x - 10 * mm) < 0.01 && Math.abs(a.height - (800 - 20 * mm)) < 0.01 && Math.abs(a.y - 0) < 0.01, 'unrotated');
  const b = d.getPage(1).getCropBox(); assert.ok(Math.abs(b.y - 10 * mm) < 0.01 && Math.abs(b.width - (600 - 20 * mm)) < 0.01, `rotated ${JSON.stringify(b)}`);
  const src = await make(); await assert.rejects(() => cropPages(src, { left: 300, right: 300, top: 0, bottom: 0 }), /bad-crop/);
});
test('wordsOf: flat words or nested blocks, low confidence and blanks dropped', () => {
  const w = { text: 'שלום', confidence: 90, bbox: { x0: 1, y0: 2, x1: 30, y1: 20 } };
  assert.deepEqual(wordsOf({ words: [w, { ...w, text: ' ' }, { ...w, confidence: 10 }] }), [{ text: 'שלום', x0: 1, y0: 2, x1: 30, y1: 20 }]);
  assert.equal(wordsOf({ blocks: [{ paragraphs: [{ lines: [{ words: [w] }] }] }] }).length, 1);
});

test('original-text editing maths: lines, colours, replacement item', async () => {
  const { groupLines, sampleColors, replacementItem } = await import('../../web/js/pdf/textedit.js');
  const p = (str, x, y, w, h = 10) => ({ str, x, y, w, h, page: 1 });
  const lines = groupLines([p('World', 60, 100, 30), p('Hello', 10, 100, 40), p('Next row', 10, 120, 50), p('far away', 300, 100, 40)]);
  assert.deepEqual(lines.map((l) => l.str), ['Hello World', 'far away', 'Next row']); // same baseline joins, a wide gap starts a new box, rows go top to bottom
  const he = groupLines([p('עולם', 10, 50, 30), p('שלום', 45, 50, 30)])[0]; assert.equal(he.str, 'שלום עולם'); assert.equal(he.rtl, true); // rightmost piece first
  const px = new Uint8ClampedArray(40 * 4); for (let i = 0; i < 40; i++) { const dark = i % 8 === 0; px.set(dark ? [20, 30, 40, 255] : [250, 240, 200, 255], i * 4); }
  const c = sampleColors(px, 40, 1); assert.equal(c.bg, '#faf0c8'); assert.equal(c.fg, '#141e28');
  assert.equal(sampleColors(new Uint8ClampedArray(16).fill(255), 4, 1).fg, '#111111'); // blank patch: dark text on a light background
  let n = 0; const it = replacementItem({ str: 'שלום', x: 400, w: 100, h: 12, base: 100, y: 88, rtl: true, page: 2 }, 'חדש', { w: 600, h: 800 }, { bg: '#ffffff', fg: '#000000' }, () => `i${++n}`);
  assert.equal(it.page, 2); assert.equal(it.align, 'right'); assert.ok(Math.abs(it.x + it.w - 500 / 600) < 1e-9); assert.ok(it.w > 100 / 600 && it.orig && it.bg === '#ffffff'); // keeps the right edge, may grow to the left
  const en = replacementItem({ str: 'Hi', x: 60, w: 30, h: 10, base: 100, y: 90, rtl: false, page: 1 }, 'Hello', { w: 600, h: 800 }, { bg: '#fff', fg: '#000' }, () => 'x'); assert.equal(en.x, 0.1); assert.equal(en.align, 'left');
});

test('recent files: entries older than the chosen days are stale (0 = keep)', async () => {
  const { stale } = await import('../../web/js/recent.js'), day = 864e5, now = 100 * day, l = [{ id: 'a', at: now - 2 * day }, { id: 'b', at: now - 10 * day }, { id: 'c', at: now - 40 * day }];
  assert.deepEqual(stale(l, 7, now), ['b', 'c']); assert.deepEqual(stale(l, 30, now), ['c']); assert.deepEqual(stale(l, 0, now), []);
});

test('find and replace plan: matches per line (case option), capped; Bates and ready-made stamps', async () => {
  const { planReplace } = await import('../../web/js/pdf/findreplace.js'), { numberText, STAMP_WORDS } = await import('../../web/js/pdf/stamp.js');
  const lines = [{ str: 'Dear Mr Cohen', page: 1 }, { str: 'nothing here', page: 1 }, { str: 'שלום כהן וכהן', page: 2 }];
  assert.deepEqual(planReplace(lines, 'cohen', 'Levi').map((p) => p.text), ['Dear Mr Levi']); assert.equal(planReplace(lines, 'cohen', 'Levi', true).length, 0);
  assert.equal(planReplace(lines, 'כהן', 'לוי')[0].text, 'שלום לוי ולוי'); assert.deepEqual(planReplace(lines, '', 'x'), []); assert.equal(planReplace(lines, '.', 'x').length, 0); // regex characters are literal
  assert.equal(numberText('bates', 7, 9, 'en', 'AB-'), 'AB-000007'); assert.equal(numberText('bates', 7, 9, 'en', '<script>'), 'script000007'); assert.ok(STAMP_WORDS.includes('draft'));
});
test('profiles: templates carry a profile; matches follow the active one', async () => {
  const { sanitizeTemplate, inProfile } = await import('../../web/js/templates.js');
  const a = sanitizeTemplate({ id: 'abcd1234', kind: 'text', name: 'n', field: 'name', value: 'A', profile: 'work' }), b = sanitizeTemplate({ id: 'abcd5678', kind: 'text', name: 'n', field: 'name', value: 'B', profile: 'evil' });
  assert.equal(a.profile, 'work'); assert.equal(b.profile, 'me'); assert.deepEqual(inProfile([a, b], 'work').map((x) => x.value), ['A']); assert.deepEqual(inProfile([a, b], 'me').map((x) => x.value), ['B']);
});

test('cleanup: blank pages and repeated pages are found from tiny page pictures; real content is never both', async () => {
  const { signature, analyze } = await import('../../web/js/pdf/cleanup.js');
  const px = (fn, w = 96, h = 128) => { const a = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = fn(x, y) ? 0 : 255, i = (y * w + x) * 4; a[i] = a[i + 1] = a[i + 2] = v; a[i + 3] = 255; } return signature(a, w, h); };
  const A = px((x, y) => y > 20 && y < 40 && x > 10 && x < 80), B = px((x, y) => y > 70 && y < 100 && x > 30 && x < 60), blank = px(() => false);
  const r = analyze([A, blank, A, B]); assert.deepEqual(r.blank, [1]); assert.deepEqual(r.dupes, [2]); assert.deepEqual(analyze([A, B]), { blank: [], dupes: [] });
});

test('repair: a lost file ending is rebuilt from the catalog found by scanning', async () => {
  const { withTrailer } = await import('../../web/js/pdf/repair.js'), enc = (s) => new TextEncoder().encode(s);
  const cut = enc('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n'), fixed = new TextDecoder().decode(withTrailer(cut));
  assert.match(fixed, /trailer\n<< \/Size 4 \/Root 1 0 R >>/); assert.equal(withTrailer(enc('%PDF-1.4\n1 0 obj\n<< /Type /Pages >>\nendobj\n')), null);
});

import { wordsToTable, toCsv } from '../../web/js/pdf/tables.js';
import { docInfo } from '../../web/js/pdf/docname.js';
test('tables: words to rows and a safe CSV', () => {
  const w = (text, x, y) => ({ text, x0: x, x1: x + 30, y0: y, y1: y + 10 });
  const rows = wordsToTable([w('Name', 0, 0), w('Qty', 100, 0), w('Apple', 0, 20), w('3', 100, 20), w('Pear', 0, 40), w('=2', 100, 40)]);
  assert.deepEqual(rows[0], ['Name', 'Qty']); assert.equal(rows[1][0], 'Apple');
  const csv = toCsv([['a,b', '=1+1']]); assert.ok(csv.includes('"a,b"')); assert.ok(csv.includes("'=1+1"));
  assert.equal(wordsToTable([w('one', 0, 0)]), null);
});
test('docname: kind and names', () => {
  const i = docInfo('Invoice\nTotal due 100\n12/03/2024', 'en'); assert.equal(i.kind, 'invoice'); assert.ok(i.names.length >= 1 && i.names.length <= 3);
});


import { inkAlpha } from '../../web/js/pdf/inkclean.js';
import { applyTheme } from '../../web/js/convert/themes.js';
test('signature photo: paper becomes transparent, ink stays', () => {
  const n = 100 * 50, d = new Uint8ClampedArray(n * 4).fill(235); for (let p = 0; p < 200; p++) { const i = (1000 + p) * 4; d[i] = d[i + 1] = d[i + 2] = 40; }
  const share = inkAlpha(d, n); assert.ok(share > 0.03 && share < 0.05, String(share)); assert.equal(d[3], 0); assert.equal(d[(1000) * 4 + 3], 255); assert.deepEqual([d[(1000) * 4], d[(1000) * 4 + 1], d[(1000) * 4 + 2]], [0x14, 0x21, 0x3d]);
});
test('writer themes: only headings change, hand-set colours are kept', () => {
  const blocks = [{ type: 'p', level: 1, size: 22, runs: [{ text: 'T', size: 22 }, { text: 'R', size: 22, color: '#ff0000' }] }, { type: 'p', size: 11, runs: [{ text: 'body', size: 11 }] }];
  const out = applyTheme(blocks, 'blue'); assert.equal(out[0].runs[0].color, '#1b3fa0'); assert.equal(out[0].runs[1].color, '#ff0000'); assert.equal(out[1], blocks[1]);
  assert.equal(applyTheme(blocks, 'big')[0].size, 27.5); assert.equal(applyTheme(blocks, 'classic'), blocks);
});

import { view, snippet, matchPages } from '../../web/js/recentmeta.js';
import { evict } from '../../web/js/recent.js';
test('recent files: pinned first, tag filter, snippets, pinned survive trimming', () => {
  const l = [{ id: 'a', at: 3, size: 1 }, { id: 'b', at: 2, size: 1 }, { id: 'c', at: 1, size: 1 }];
  assert.deepEqual(view(l, { c: { pin: true } }).map((e) => e.id), ['c', 'a', 'b']); assert.deepEqual(view(l, { b: { tag: 'bills' } }, 'bills').map((e) => e.id), ['b']);
  assert.ok(snippet('Electricity bill for March 2024, total 312', 'march').includes('March')); assert.equal(snippet('abc', 'zzz'), '');
  assert.deepEqual(matchPages(['x', 'the total here', 'total again'], 'total').map((m) => m.page), [2, 3]);
  assert.deepEqual(evict(l, 2, 1e9, new Set(['c'])), ['b']);
});

import { stats, toc, numberHeadings, addPoint, headings } from '../../web/js/convert/mdtools.js';
import { fillTokens } from '../../web/js/ui/mdTemplates.js';
test('writer helpers: counts, contents, numbering, restore points, template tokens', () => {
  assert.deepEqual(stats('שלום עולם hello world'), { words: 4, minutes: 1 }); assert.deepEqual(stats('   '), { words: 0, minutes: 0 });
  const md = '# Title\n\n## One\n\ntext\n\n### Sub\n\n## Two\n\n```\n# not a heading\n```\n'; assert.equal(headings(md).length, 4);
  assert.equal(toc(md, 'Contents'), '## Contents\n\n- One\n  - Sub\n- Two\n'); const nm = numberHeadings(md); assert.ok(nm.includes('## 2. Two') && nm.includes('### 1.1. Sub') && nm.includes('# Title')); assert.equal(numberHeadings(nm), nm);
  let p = addPoint([], 'a', 1); p = addPoint(p, 'a', 2); assert.equal(p.length, 1); for (let i = 0; i < 9; i++) p = addPoint(p, `v${i}`, i + 3); assert.equal(p.length, 5); assert.equal(p[0].text, 'v8');
  assert.equal(fillTokens('Hi {{name}} {{id}}', { name: 'Dan' }), 'Hi Dan ____');
});

import { addTotals } from '../../web/js/convert/csv.js';
import { slideshowPres } from '../../web/js/convert/slideshow.js';
test('totals row and slideshow layout', () => {
  assert.deepEqual(addTotals([['Item', 'Qty', 'Price'], ['a', '2', '1,000.50'], ['b', '3', '5']]).at(-1), ['Total', '5', '1005.50']);
  assert.equal(addTotals([['a', 'b'], ['x', 'y'], ['z', 'w']]).length, 3); assert.equal(addTotals([['a'], ['1']]).length, 2);
  const p = slideshowPres([{ data: new Uint8Array(1), mime: 'image/png', w: 2000, h: 1000, caption: 'Hi' }, { data: new Uint8Array(1), mime: 'image/jpeg', w: 100, h: 400, caption: '' }]);
  assert.equal(p.slides.length, 2); assert.equal(p.slides[0].shapes.length, 2); assert.equal(p.slides[1].shapes.length, 1);
  for (const sl of p.slides) { const im = sl.shapes[0]; assert.ok(im.x >= 0 && im.y >= 0 && im.x + im.w <= p.w && im.y + im.h <= p.h); }
});

import { putNote, dropNote } from '../../web/js/convert/mdtools.js';
import { flatten } from '../../web/js/convert/docscan.js';
test('my notes list and shadow strength', () => {
  let l = putNote([], { name: 'a', text: 'one' }, 1); l = putNote(l, { name: 'b', text: 'two' }, 2); assert.equal(l.length, 2); assert.equal(l[0].name, 'b');
  l = putNote(l, { id: l[1].id, name: 'a2', text: 'one!' }, 3); assert.equal(l.length, 2); assert.equal(l[0].name, 'a2'); assert.equal(putNote(l, { text: '  ' }).length, 2); assert.equal(dropNote(l, l[0].id).length, 1);
  const mk = () => { const w = 40, h = 40, d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4, v = 120 + x * 3; d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255; } return { w, h, d }; };
  const a = mk(), b = mk(), c = mk(); flatten(a.d, a.w, a.h, false, 0); flatten(b.d, b.w, b.h, false, 1); flatten(c.d, c.w, c.h, false, 0.5);
  assert.equal(a.d[4 * 5], mk().d[4 * 5]); assert.ok(b.d[4 * 5] > a.d[4 * 5]); assert.ok(c.d[4 * 5] > a.d[4 * 5] && c.d[4 * 5] < b.d[4 * 5] + 1);
});

import { buildBackup, parseBackup, restoreBackup } from '../../web/js/backup.js';
test('backup: only pdfOS preferences go out, bad files are refused, restore writes them back', () => {
  const m = new Map([['pdfos.lang', 'en'], ['pdfos.templates', '[{"a":1}]'], ['pdfos.seenVersion', '0.9.0'], ['other.x', '1']]);
  const st = { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const b = buildBackup(st, new Date('2026-12-17')); assert.deepEqual(Object.keys(b.data).sort(), ['lang', 'templates']);
  assert.equal(parseBackup('nope').ok, false); assert.equal(parseBackup(JSON.stringify({ app: 'x', v: 1, data: {} })).ok, false); assert.equal(parseBackup(JSON.stringify({ ...b, data: { '../evil': '1', seenVersion: '9.9.9' } })).ok, false);
  const r = parseBackup(JSON.stringify(b)); assert.ok(r.ok); m.clear(); assert.equal(restoreBackup(r.data, st), 2); assert.equal(m.get('pdfos.lang'), 'en');
});

import { collect } from '../../web/js/pdf/highlights.js';
test('highlights: marked text is found by position, notes keep their text', () => {
  const items = [{ str: 'Hello', x: 10, y: 100, w: 30, h: 10 }, { str: 'world', x: 50, y: 100, w: 30, h: 10 }, { str: 'other', x: 10, y: 200, w: 30, h: 10 }];
  const r = collect([{ subtype: 'Highlight', rect: [5, 800 - 105, 90, 800 - 88] }, { subtype: 'Text', rect: [0, 0, 5, 5], contents: ' call  Dana ' }, { subtype: 'Link', rect: [0, 0, 1, 1] }], items, 800);
  assert.deepEqual(r.find((x) => x.kind === 'mark'), { kind: 'mark', text: 'Hello world' }); assert.equal(r.find((x) => x.kind === 'note').text, 'call Dana'); assert.equal(r.length, 2);
});

import { bookletOrder, planPrint } from '../../web/js/pdf/printplan.js';
test('booklet order folds correctly and pads with blanks', () => {
  assert.deepEqual(bookletOrder(8), [8, 1, 2, 7, 6, 3, 4, 5]); assert.deepEqual(bookletOrder(5), [null, 1, 2, null, null, 3, 4, 5].map((x, i) => [8, 1, 2, 7, 6, 3, 4, 5][i] > 5 ? null : [8, 1, 2, 7, 6, 3, 4, 5][i]));
  const plan = planPrint({ booklet: true }, Array.from({ length: 6 }, () => ({ w: 595, h: 842 }))); assert.equal(plan.sheets.length, 4); assert.ok(plan.sheet.landscape); assert.equal(plan.sheets[0].cells.length, 1);
});

import { insertPlan } from '../../web/js/pdf/organize.js';
test('insert plan puts the new pages at the chosen place', () => {
  assert.deepEqual(insertPlan(3, 3, [1]).map((e) => `${e.src}:${e.n}`), ['0:1', '0:2', '0:3', '1:1']); assert.deepEqual(insertPlan(3, 0, [2, 3]).map((e) => `${e.src}:${e.n}`), ['1:2', '1:3', '0:1', '0:2', '0:3']); assert.deepEqual(insertPlan(3, 1, [1]).map((e) => `${e.src}:${e.n}`), ['0:1', '1:1', '0:2', '0:3']);
});

import { nest } from '../../web/js/pdf/outlinewrite.js';
test('bookmarks: flat list nests one level, bad entries are cleaned', () => {
  const t = nest([{ title: 'A', page: 1, level: 0 }, { title: 'A1', page: 2, level: 1 }, { title: '  ', page: 3 }, { title: 'B', page: 99, level: 0 }, { title: 'orphan', page: 1, level: 1 }], 5);
  assert.equal(t.length, 2); assert.equal(t[0].kids.length, 1); assert.equal(t[1].page, 5); assert.equal(t[1].kids[0].title, 'orphan');
});

import { qrMatrix } from '../../web/js/qr.js';
test('qr: sizes follow the version, finder patterns are in place, too long text is refused', () => {
  const m = qrMatrix('https://example.org/app/', 'M'); assert.equal(m.length, 25); assert.equal(m.length, m[0].length);
  for (const [x, y] of [[0, 0], [m.length - 7, 0], [0, m.length - 7]]) { assert.equal(m[y][x], true); assert.equal(m[y + 3][x + 3], true); assert.equal(m[y + 1][x + 1], false); }
  assert.equal(qrMatrix('Hi', 'L').length, 21); assert.throws(() => qrMatrix('x'.repeat(400)), /too-long/); assert.equal(qrMatrix('שלום').length, 21);
});

import { summarize } from '../../web/js/pdf/summary.js';
import { kindsIn, idOk } from '../../web/js/pdf/sensitive.js';
test('summary picks representative sentences in order; sensitive details are recognised', () => {
  const text = 'The solar project will cut energy costs for the whole town. Energy costs fell in the first year of the solar project. Lunch was served at noon in the hall by volunteers. The town council praised the solar project and the lower energy costs. Parking is limited near the old building today.';
  const s = summarize(text, 2); assert.equal(s.length, 2); assert.ok(s.every((x) => /solar|energy/i.test(x))); assert.equal(summarize('short.', 3).length, 0);
  assert.ok(idOk('000000018')); assert.ok(!idOk('123456789')); assert.deepEqual(kindsIn('ת.ז. 000000018'), ['id']); assert.deepEqual(kindsIn('card 4111 1111 1111 1111'), ['card']); assert.deepEqual(kindsIn('mail me: dana@example.com'), ['email']);
  assert.deepEqual(kindsIn('טלפון 052-1234567'), ['phone']); assert.deepEqual(kindsIn('IL62 0108 0000 0009 9999 999'), ['iban']); assert.deepEqual(kindsIn('Quarterly report 2024'), []);
});

import { orientScore, bestTurn } from '../../web/js/pdf/orient.js';
test('orientation: the turn with the most real words wins, a tie is not sure', () => {
  const w = (n) => Array.from({ length: n }, () => ({ text: 'hello' })), sc = [orientScore(w(1)), orientScore(w(2)), orientScore(w(30)), orientScore([{ text: 'x1' }, { text: '|' }])];
  assert.deepEqual(bestTurn(sc), { turn: 180, sure: true }); assert.equal(bestTurn([40, 38, 41, 39]).sure, false); assert.equal(bestTurn([0, 0, 0, 0]).sure, false);
});

import { sensitiveWords } from '../../web/js/pdf/imgredact.js';
test('picture redaction: finds ID, split card number and e-mail words, keeps plain words', () => {
  const W = (text, x, y) => ({ text, x0: x, y0: y, x1: x + 40, y1: y + 12 });
  const ws = [W('Hello', 0, 0), W('123456782', 50, 0), W('4111', 0, 30), W('1111', 50, 30), W('1111', 100, 30), W('1111', 150, 30), W('mail:', 0, 60), W('a@b.org', 50, 60), W('world', 0, 90)];
  assert.deepEqual(sensitiveWords(ws), [1, 2, 3, 4, 5, 7]);
});

import { sanitizeTemplate, matchesFor } from '../../web/js/templates.js';
import { kindOfLabel } from '../../web/js/pdf/fields.js';
test('handwriting and fingerprint templates: kept as pictures, matched to blanks, label detected', () => {
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  const hw = sanitizeTemplate({ id: 'abcd1', kind: 'handwriting', name: 'Note', data: png }), fp = sanitizeTemplate({ id: 'abcd2', kind: 'fingerprint', name: 'Thumb', data: png }), bad = sanitizeTemplate({ id: 'abcd3', kind: 'fingerprint', name: 'x', data: 'javascript:1' });
  assert.equal(hw.kind, 'handwriting'); assert.equal(fp.w, 0.1); assert.equal(bad, null);
  assert.deepEqual(matchesFor('fingerprint', [hw, fp]).map((x) => x.id), ['abcd2']); assert.deepEqual(matchesFor('name', [hw, fp]).map((x) => x.id), ['abcd1']); assert.deepEqual(matchesFor('signature', [hw, fp]), []);
  assert.equal(kindOfLabel('טביעת אצבע:'), 'fingerprint'); assert.equal(kindOfLabel('Fingerprint:'), 'fingerprint'); assert.equal(kindOfLabel('חתימה'), 'signature');
});

import { coloringPage } from '../../web/js/pdf/coloring.js';
test('colouring page: outlines only, flat areas become white paper, colour borders of equal brightness are found', () => {
  const w = 40, h = 30, px = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, left = x < 20; px[i] = left ? 255 : 0; px[i + 1] = left ? 0 : 150; px[i + 2] = 0; px[i + 3] = 255; }
  const out = coloringPage(px, w, h, { detail: 0.5, thick: 0, smooth: 1 }), at = (x, y) => out[(y * w + x) * 4];
  assert.equal(out.length, px.length); assert.equal(at(5, 15), 255); assert.equal(at(35, 15), 255); assert.equal(at(19, 15) === 0 || at(20, 15) === 0, true); assert.equal(out[3], 255);
  const flat = coloringPage(new Uint8ClampedArray(w * h * 4).fill(120), w, h); assert.ok(flat.every((v, i) => i % 4 === 3 || v === 255));
});

import { orderTiles } from '../../web/js/tiles.js';
test('home tiles: used twice or more float up, hidden ones vanish, ties keep the default order', () => {
  const ids = ['a', 'b', 'c', 'd'];
  assert.deepEqual(orderTiles(ids), ids); assert.deepEqual(orderTiles(ids, { c: 1 }), ids); assert.deepEqual(orderTiles(ids, { c: 5, d: 2 }), ['c', 'd', 'a', 'b']); assert.deepEqual(orderTiles(ids, { c: 5 }, ['a', 'c']), ['b', 'd']);
});

import { checkList, runChecks } from '../../web/js/pdf/devicecheck.js';
test('device check: reports ok/no from a fake environment and never throws', async () => {
  const env = { isSecureContext: true, localStorage: { setItem() {}, removeItem() {} }, navigator: { share() {}, maxTouchPoints: 5, deviceMemory: 4, clipboard: {}, mediaDevices: { enumerateDevices: async () => [{ kind: 'videoinput' }, { kind: 'audioinput' }] } }, speechSynthesis: { getVoices: () => [{ lang: 'he-IL' }] } };
  const r = Object.fromEntries(await runChecks(checkList(env)));
  assert.equal(r.secure, 'ok'); assert.equal(r.camera, 'ok (1)'); assert.equal(r.share, 'ok'); assert.equal(r.clipboard, 'no'); assert.equal(r.touch, 'ok (5)'); assert.match(r.speak, /he\+/); assert.equal(r.listen, 'no'); assert.equal(r.memory, '4 GB');
  const bad = Object.fromEntries(await runChecks(checkList({ navigator: {} }))); assert.equal(bad.camera, 'no'); assert.equal(bad.storage, 'no');
});

import { gridCells, cellsOf, pagesFor, fitIn, A4 } from '../../web/js/pdf/layouts.js';
import { makeWordSearch, wordsFromText } from '../../web/js/pdf/wordsearch.js';
import { parseReceipt, receiptsCsv } from '../../web/js/pdf/receipt.js';
import { parseVoice } from '../../web/js/pdf/voicefill.js';
test('layouts: grid cells stay on the page, passport sheet holds 12, labels paginate, fit keeps the aspect', () => {
  for (const id of ['g4', 'g9', 'passport', 'l24', 'l21', 'l14']) for (const c of cellsOf(id)) { assert.ok(c.x >= -0.01 && c.y >= -0.01 && c.x + c.w <= A4.w + 0.01 && c.y + c.h <= A4.h + 0.01, id); }
  assert.equal(cellsOf('passport').length, 12); assert.equal(pagesFor(25, 'l24'), 2); assert.equal(pagesFor(0, 'l24'), 1); assert.equal(gridCells({ cols: 2, rows: 2 }).length, 4);
  const f = fitIn({ x: 0, y: 0, w: 100, h: 100 }, 200, 100); assert.deepEqual([f.w, f.h, f.x, f.y], [100, 50, 0, 25]); assert.equal(fitIn({ x: 0, y: 0, w: 100, h: 100 }, 200, 100, 'cover').h, 100);
});
test('word search: every placed word can be read back from the grid; too long words are skipped; Hebrew works', () => {
  const r = makeWordSearch(['apple', 'banana', 'cherry', 'kiwi', 'averyverylongwordthatdoesnotfit'], 10, 7);
  assert.ok(r.placed.length >= 4); assert.ok(r.skipped.some((w) => w.startsWith('AVERY')));
  for (const p of r.placed) { let s = ''; for (let i = 0; i < p.word.length; i++) s += r.grid[p.r + p.dr * i][p.c + p.dc * i]; assert.equal(s, p.word); }
  assert.ok(r.grid.every((row) => row.every((ch) => ch.length >= 1)));
  const he = makeWordSearch(['שלום', 'בית', 'ספר'], 8, 3); assert.equal(he.placed.length, 3); assert.ok(he.grid.flat().every((ch) => /[א-ת]/.test(ch)));
  assert.deepEqual(wordsFromText('solar solar solar panels panels roof the a to', 2), ['solar', 'panels']);
});
test('receipt parser: total, date and shop from OCR text (Hebrew and English)', () => {
  const he = parseReceipt('סופר שלום\nקבלה 123456\nחלב 8.90\nלחם 12.50\nסה"כ לתשלום 21.40\n03/11/2026 14:22');
  assert.equal(he.total, 21.4); assert.equal(he.date, '2026-11-03'); assert.equal(he.vendor, 'סופר שלום');
  const en = parseReceipt('Corner Cafe\n2026-12-01\nCoffee 3.50\nCake 4.20\nTOTAL 7.70'); assert.equal(en.total, 7.7); assert.equal(en.date, '2026-12-01'); assert.equal(en.vendor, 'Corner Cafe');
  assert.equal(parseReceipt('nothing here').total, null); assert.equal(parseReceipt('Total 1,250.00').total, 1250);
  assert.match(receiptsCsv([{ date: '2026-12-01', vendor: '=cmd', total: 7.7, note: 'a"b' }]), /"'=cmd"/);
});
test('voice fill: spoken keywords become detail kinds (Hebrew and English, spoken digits, e-mail words)', () => {
  assert.deepEqual(parseVoice('שם דנה כהן טלפון 052 123 4567 מייל dana שטרודל example נקודה org'), { name: 'דנה כהן', phone: '0521234567', email: 'dana@example.org' });
  const en = parseVoice('name Dana Cohen phone zero five two one two three four five six seven id 123456782'); assert.equal(en.name, 'Dana Cohen'); assert.equal(en.phone, '0521234567'); assert.equal(en.id, '123456782');
  assert.deepEqual(parseVoice('hello there'), {});
});

import { adjustPixels, applyFilter, cropRect, clampRect, fitSize, nextTry } from '../../web/js/pdf/imgops.js';
test('picture maths: adjustments, filters, crop and size helpers', () => {
  const px = new Uint8ClampedArray([100, 150, 200, 255, 10, 20, 30, 255]);
  assert.deepEqual([...adjustPixels(px, {})], [...px]); assert.ok(adjustPixels(px, { b: 50 })[0] > 100); assert.ok(adjustPixels(px, { b: -50 })[0] < 100);
  const grey = adjustPixels(px, { s: -100 }); assert.ok(Math.abs(grey[0] - grey[1]) < 2 && Math.abs(grey[1] - grey[2]) < 2); assert.ok(adjustPixels(px, { w: 50 })[0] > 100 && adjustPixels(px, { w: 50 })[2] < 200);
  const bw = applyFilter(px, 'bw'); assert.ok(bw[0] === bw[1] && bw[1] === bw[2]); assert.equal(applyFilter(px, 'none'), px); assert.equal(applyFilter(px, 'nope'), px); assert.equal(applyFilter(px, 'sepia')[3], 255);
  const paper = new Uint8ClampedArray(400).fill(0); for (let i = 0; i < 400; i += 4) { paper[i] = paper[i + 1] = paper[i + 2] = i < 40 ? 40 : 205; paper[i + 3] = 255; } const doc = applyFilter(paper, 'doc'); assert.equal(doc[200], 255); assert.ok(doc[0] < 120);
  const sharp = adjustPixels(new Uint8ClampedArray(16 * 4).fill(128), { sh: 80 }, 4, 4); assert.equal(sharp[20], 128);
  assert.deepEqual(cropRect(1, 400, 300), { x: 0.125, y: 0, w: 0.75, h: 1 }); assert.deepEqual(cropRect(0, 400, 300), { x: 0, y: 0, w: 1, h: 1 });
  assert.deepEqual(clampRect({ x: 0.9, y: -1, w: 0.5, h: 0.01 }), { w: 0.5, h: 0.05, x: 0.5, y: 0 }); assert.deepEqual(fitSize(4000, 3000, 1280), { w: 1280, h: 960 }); assert.deepEqual(fitSize(100, 50, 1280), { w: 100, h: 50 });
  assert.deepEqual(nextTry(0.9, 1), { q: 0.78, k: 1 }); assert.equal(nextTry(0.4, 0.2), null); assert.ok(nextTry(0.4, 1).k < 1);
});

test('my shortcuts: only known ids, no repeats, at most 12, moving keeps the rest', async () => {
  const { cleanQuick, moveItem, QUICK_MAX } = await import('../../web/js/quick.js');
  assert.deepEqual(cleanQuick(['a', 'x', 'a', 'b', 5, null], ['a', 'b', 'c']), ['a', 'b']);
  assert.deepEqual(cleanQuick('nope', ['a']), []);
  assert.equal(cleanQuick(Array.from({ length: 30 }, (_, i) => `k${i}`), Array.from({ length: 30 }, (_, i) => `k${i}`)).length, QUICK_MAX);
  assert.deepEqual(moveItem(['a', 'b', 'c'], 0, 1), ['b', 'a', 'c']); assert.deepEqual(moveItem(['a', 'b'], 0, -1), ['a', 'b']);
});

test('picture retouching: blur/mosaic only inside the mask, fill from surroundings, plain background cut out', async () => {
  const fx = await import('../../web/js/pdf/imgfx.js'), w = 40, h = 30, d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = (x + y) % 2 ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  const m = fx.shapeMask(w, h, 10, 5, 30, 25, true); assert.ok(fx.maskCount(m) > 0 && fx.maskCount(m) < 20 * 20 && m[0] === 0);
  const b = fx.hideArea(d, w, h, m, 'blur', 5), at = (a, x, y) => a[(y * w + x) * 4]; assert.equal(at(b, 0, 0), at(d, 0, 0)); assert.ok(Math.abs(at(b, 20, 15) - 127) < 40 && at(b, 20, 15) !== at(d, 20, 15));
  const mo = fx.hideArea(d, w, h, m, 'mosaic', 3); assert.equal(at(mo, 0, 1), at(d, 0, 1));
  // fill: a black dot on a grey field disappears
  const g = new Uint8ClampedArray(w * h * 4).fill(150); for (let i = 3; i < g.length; i += 4) g[i] = 255; const dot = fx.brushMask(w, h, [[20, 15]], 3); for (let p = 0; p < dot.length; p++) if (dot[p]) g[p * 4] = g[p * 4 + 1] = g[p * 4 + 2] = 0;
  const f = fx.fillFromSurroundings(g, w, h, dot); assert.ok(Math.abs(at(f, 20, 15) - 150) < 3);
  // cut out: red square on white
  const c = new Uint8ClampedArray(w * h * 4).fill(255); for (let y = 10; y < 20; y++) for (let x = 15; x < 25; x++) { const i = (y * w + x) * 4; c[i] = 200; c[i + 1] = 20; c[i + 2] = 20; }
  const r = fx.cutOutBackground(c, w, h, 40); assert.equal(r.data[3], 0); assert.equal(r.data[(15 * w + 20) * 4 + 3], 255); assert.ok(r.share > 0.7 && r.share < 0.95);
});

test('split helpers: bookmark starts, blank separators, front/back interleave', async () => {
  const s = await import('../../web/js/pdf/splitby.js');
  assert.equal(s.startsToRanges(10, [1, 4, 8, 99, 4]), '1-3, 4-7, 8-10'); assert.equal(s.startsToRanges(5, []), '');
  assert.deepEqual(s.bookmarkStarts([{ level: 0, page: 1 }, { level: 1, page: 3 }, { level: 0, page: 5 }, { level: 0, page: 0 }], 0), [1, 5]);
  assert.equal(s.rangesBetweenBlanks(8, [2, 5]), '1-2, 4-5, 7-8'); assert.equal(s.rangesBetweenBlanks(4, []), '');
  const a = s.interleavePlan(3, 3, true).entries.map((e) => `${e.src}${e.n}`).join(' '); assert.equal(a, '01 13 02 12 03 11');
  const m = s.interleavePlan(3, 2, false); assert.ok(m.mismatch && m.entries.length === 5);
});
test('deskew: finds the small turn of crooked text lines', async () => {
  const { skewAngle } = await import('../../web/js/pdf/deskew.js'), w = 400, h = 300, deg = 3, a = (deg * Math.PI) / 180, g = new Uint8Array(w * h).fill(255);
  for (let line = 0; line < 8; line++) for (let x = 20; x < 380; x++) for (let t = 0; t < 3; t++) { const y = Math.round(40 + line * 28 + t + (x - w / 2) * Math.tan(a)); if (y >= 0 && y < h) g[y * w + x] = 0; }
  const r = skewAngle(g, w, h); assert.ok(Math.abs(Math.abs(r.angle) - 3) <= 0.7, `angle ${r.angle}`); assert.ok(r.gain > 1.5);
  assert.equal(skewAngle(new Uint8Array(w * h).fill(255), w, h).angle, 0);
});
test('pictures in a PDF: list, take out, replace', async () => {
  const lib = await import('../../web/vendor/pdf-lib.esm.min.js'), { listImages, replaceImage } = await import('../../web/js/pdf/images.js'), { unzlibSync } = await import('../../web/vendor/fflate.js');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFUlEQVR4nGP4z8Dwn4GB4T8DA8N/AA0JA/1iJbCPAAAAAElFTkSuQmCC', 'base64');
  const doc = await lib.PDFDocument.create(), im = await doc.embedPng(png); doc.addPage([200, 200]).drawImage(im, { x: 10, y: 10, width: 100, height: 100 }); const bytes = await doc.save();
  const r = await listImages(lib, bytes, unzlibSync); assert.equal(r.items.length + r.skipped, 1);
  if (r.items.length) { assert.equal(r.items[0].w, 2); assert.equal(r.items[0].page, 1); }
  if (r.items.length) { const out = await replaceImage(lib, bytes, 1, r.items[0].name, png, 'image/png'); const r2 = await listImages(lib, out, unzlibSync); assert.equal(r2.items.length + r2.skipped, 1); await assert.rejects(() => replaceImage(lib, bytes, 1, 'Nope', png, 'image/png')); }
});

test('auto trim: finds the ink, adds a border, shared cut never loses content', async () => {
  const { contentMargins, withBorder, sharedMargins } = await import('../../web/js/pdf/autocrop.js'), w = 100, h = 100, mk = (x0, y0, x1, y1) => { const d = new Uint8ClampedArray(w * h * 4).fill(255); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 0; } return d; };
  const a = contentMargins(mk(20, 10, 80, 60), w, h), b = contentMargins(mk(10, 30, 90, 90), w, h); assert.ok(Math.abs(a.l - 0.2) < 0.02 && Math.abs(a.t - 0.1) < 0.02 && Math.abs(a.r - 0.2) < 0.02 && Math.abs(a.b - 0.4) < 0.02);
  assert.equal(contentMargins(new Uint8ClampedArray(w * h * 4).fill(255), w, h), null);
  const s = sharedMargins([withBorder(a), withBorder(b), null]); assert.ok(s.l <= withBorder(b).l && s.b <= withBorder(a).b && s.l < 0.1); assert.ok(withBorder({ l: 0.9, t: 0, r: 0, b: 0 }).l <= 0.4);
});

test('quote maths, line numbers and link helpers', async () => {
  const { quoteTotals, quoteMarkdown } = await import('../../web/js/pdf/quote.js'), q = quoteTotals([{ desc: 'Work', qty: 2, price: 100.5 }, { desc: '', qty: 0, price: 0 }, { desc: 'Parts', qty: 3, price: 9.99 }], 17);
  assert.equal(q.lines.length, 2); assert.equal(q.sub, 230.97); assert.equal(q.vat, 39.26); assert.equal(q.total, 270.23);
  const md = quoteMarkdown({ title: 'Quote', number: '7', rows: [{ desc: 'A | b', qty: 1, price: 5 }], vat: 0, cur: 'NIS' }, { item: 'Item', qty: 'Qty', price: 'Price', total: 'Total', sub: 'Subtotal', vat: 'VAT', grand: 'Grand total', from: 'From', to: 'To', date: 'Date' });
  assert.ok(md.includes('# Quote 7') && md.includes('| A b | 1 | 5.00 NIS | 5.00 NIS |') && md.includes('## Grand total: 5.00 NIS') && !md.includes('VAT'));
  const { pageLines, numberPlan } = await import('../../web/js/pdf/linenum.js'), items = [{ str: 'a', x: 50, y: 100, h: 10, page: 1 }, { str: 'b', x: 80, y: 101, h: 10, page: 1 }, { str: 'c', x: 40, y: 120, h: 10, page: 1 }, { str: 'd', x: 60, y: 100, h: 10, page: 2 }];
  const l1 = pageLines(items, 1); assert.equal(l1.length, 2); assert.equal(l1[0].x, 50); const plan = numberPlan([l1, pageLines(items, 2)], { every: 2, restart: false }); assert.deepEqual(plan.map((p) => `${p.page}:${p.n}`), ['1:2']);
  const { safeUri, findSpots } = await import('../../web/js/pdf/links.js'); assert.equal(safeUri('https://example.org/a'), 'https://example.org/a'); assert.equal(safeUri('javascript:alert(1)'), ''); assert.equal(safeUri('tel:+972 50-123'), 'tel:+972 50-123'); assert.equal(findSpots(items, 'A').length, 1);
  const lib = await import('../../web/vendor/pdf-lib.esm.min.js'), { listLinks, addLinks, removeLink } = await import('../../web/js/pdf/links.js'), { drawNumbers } = await import('../../web/js/pdf/linenum.js');
  const doc = await lib.PDFDocument.create(); doc.addPage([300, 300]); doc.addPage([300, 300]); const b0 = await doc.save();
  const b1 = await addLinks(lib, b0, [{ page: 1, x: 20, y: 50, w: 60, h: 10 }], { uri: 'https://example.org' }), b2 = await addLinks(lib, b1, [{ page: 1, x: 20, y: 90, w: 60, h: 10 }], { toPage: 2 });
  const ls = await listLinks(lib, b2); assert.equal(ls.length, 2); assert.equal(ls[0].uri, 'https://example.org'); assert.equal(ls[1].toPage, 2);
  const b3 = await removeLink(lib, b2, 1, 0); assert.equal((await listLinks(lib, b3)).length, 1); assert.ok((await drawNumbers(lib, b3, [{ page: 1, n: 1, x: 30, y: 60 }])).length > b3.length - 50);
});

test('photo mosaic: cell colours, nearest tile with variety, never the same tile side by side', async () => {
  const m = await import('../../web/js/pdf/mosaic.js'), w = 4, h = 2, d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; d[i] = x < 2 ? 255 : 0; d[i + 1] = 0; d[i + 2] = x < 2 ? 0 : 255; d[i + 3] = 255; }
  const cells = m.cellColors(d, w, h, 2, 1); assert.equal(cells.length, 2); assert.ok(cells[0][0] > 250 && cells[1][2] > 250);
  const tiles = [[250, 10, 10], [10, 10, 250], [128, 128, 128]]; assert.deepEqual(m.assignTiles(cells, tiles, 2, 0), [0, 1]);
  const many = Array.from({ length: 40 }, () => [250, 10, 10]), a = m.assignTiles(many, tiles, 8, 0); for (let i = 1; i < a.length; i++) if (i % 8) assert.notEqual(a[i], a[i - 1]); for (let i = 8; i < a.length; i++) assert.notEqual(a[i], a[i - 8]);
  const v = m.assignTiles(many, tiles, 8, 10); assert.ok(new Set(v).size >= 2); assert.equal(m.rowsFor(40, 4000, 3000), 30); assert.deepEqual(m.assignTiles([[1, 1, 1]], [], 1), [-1]);
});

test('design layers: clean, order, hit test with rotation, templates, save and load a project', async () => {
  const L = await import('../../web/js/pdf/layers.js'), { zipSync, unzipSync } = await import('../../web/vendor/fflate.js'), p = L.createProject(1000, 500);
  const a = L.addLayer(p, { type: 'shape', x: 0, y: 0, w: 1, h: 1, blend: 'nope', opacity: 9 }), b = L.addLayer(p, { type: 'text', text: 'Hi', x: 0.4, y: 0.4, w: 0.2, h: 0.2, color: 'red' });
  assert.equal(a.blend, 'normal'); assert.equal(a.opacity, 1); assert.equal(b.color, '#111111'); assert.equal(L.addLayer(p, { type: 'evil' }), null);
  assert.equal(L.hitLayer(p, 0.5, 0.5).id, b.id); assert.equal(L.hitLayer(p, 0.1, 0.1).id, a.id); b.locked = true; assert.equal(L.hitLayer(p, 0.5, 0.5).id, a.id); b.locked = false;
  assert.ok(L.stepLayer(p, b.id, -1) && p.layers[0].id === b.id); assert.equal(L.stepLayer(p, b.id, -1), false);
  const d = L.duplicateLayer(p, a.id); assert.ok(d && d.id !== a.id && p.layers.length === 3); assert.ok(L.removeLayer(p, d.id));
  const r = L.addLayer(p, { type: 'shape', x: 0.4, y: 0.45, w: 0.2, h: 0.1, rot: 90 }); assert.ok(L.hitLayer(p, 0.5, 0.5)); assert.ok(L.TEMPLATES.length >= 5);
  const bytes = L.packProject(zipSync, p, { a1: new Uint8Array([1, 2, 3]) }), back = L.unpackProject(unzipSync, bytes); assert.equal(back.project.layers.length, p.layers.length); assert.deepEqual([...back.assets.a1], [1, 2, 3]);
  assert.throws(() => L.unpackProject(unzipSync, zipSync({ 'x.txt': new Uint8Array([1]) })));
  const big = L.createProject(); for (let i = 0; i < 80; i++) L.addLayer(big, { type: 'sticker' }); assert.equal(big.layers.length, L.MAX_LAYERS); void r;
});

test('conversions: rtf and odt readers, real xlsx writer round-trips through the xlsx reader', async () => {
  const { rtfToParagraphs } = await import('../../web/js/convert/rtf.js'), { odtToParagraphs } = await import('../../web/js/convert/odt.js'), { buildXlsx, colName, isNum } = await import('../../web/js/pdf/xlsxwrite.js'), { zipSync, unzipSync } = await import('../../web/vendor/fflate.js'), { readXlsx } = await import('../../web/js/convert/xlsx.js');
  const rtf = rtfToParagraphs("{\\rtf1\\ansi\\ansicpg1255{\\fonttbl{\\f0 Arial;}}{\\*\\generator x;}\\f0 Hello \\b world\\b0\\par \\'f9\\'ec\\'e5\\'ed\\par caf\\u233? \\u1513?\\par}");
  assert.equal(rtf[0], 'Hello world'); assert.equal(rtf[1], 'שלום'); assert.ok(rtf[2].startsWith('café ש'));
  assert.throws(() => rtfToParagraphs('hello'));
  const odt = odtToParagraphs('<office:document-content xmlns:office="o" xmlns:text="t" xmlns:table="b"><office:body><office:text><text:h>Title</text:h><text:p>One<text:s text:c="2"/>two<text:line-break/>three</text:p><text:list><text:list-item><text:p>item</text:p></text:list-item></text:list><table:table><table:table-row><table:table-cell><text:p>a</text:p></table:table-cell><table:table-cell><text:p>b</text:p></table:table-cell></table:table-row></table:table></office:text></office:body></office:document-content>');
  assert.equal(odt[0], 'Title'); assert.ok(odt.includes('One  two')); assert.ok(odt.includes('three')); assert.ok(odt.includes('• item')); assert.ok(odt.includes('a\tb'));
  assert.equal(colName(0), 'A'); assert.equal(colName(26), 'AA'); assert.ok(isNum('12.5') && !isNum('007') && !isNum('=1+1'));
  const x = buildXlsx(zipSync, [{ name: 'T:1', rows: [['שם', 'סכום'], ['=cmd()', '12.5'], ['a & <b>', '007']] }]), sh = readXlsx(unzipSync(x));
  assert.equal(sh[0].rows[0][0], 'שם'); assert.equal(String(sh[0].rows[1][1]), '12.5'); assert.equal(sh[0].rows[1][0], '=cmd()'); assert.equal(sh[0].rows[2][0], 'a & <b>'); assert.equal(String(sh[0].rows[2][1]), '007');
});

test('batch convert: one PDF per file, bad files listed, names unique', async () => {
  const { convertEach } = await import('../../web/js/convert/batch.js'), { zipSync, unzipSync } = await import('../../web/vendor/fflate.js');
  const conv = async ([f]) => { if (f.name === 'bad.x') throw new Error('unsupported'); return { name: 'doc.pdf', bytes: new Uint8Array([37, 80, 68, 70, f.bytes[0]]) }; };
  const r = await convertEach([{ name: 'a.txt', bytes: Uint8Array.of(1) }, { name: 'bad.x', bytes: Uint8Array.of(2) }, { name: 'b.txt', bytes: Uint8Array.of(3) }], conv, zipSync);
  assert.equal(r.ok, 2); assert.deepEqual(r.bad, [{ name: 'bad.x', why: 'unsupported' }]); assert.deepEqual(Object.keys(unzipSync(r.zip)).sort(), ['doc (2).pdf', 'doc.pdf']);
  assert.equal((await convertEach([{ name: 'bad.x', bytes: Uint8Array.of(2) }], conv, zipSync)).zip, null);
});

test('picture levels, shadows, hue and auto levels', async () => {
  const { adjustPixels, autoLevels } = await import('../../web/js/pdf/imgops.js'), px = (r, g, b) => Uint8ClampedArray.of(r, g, b, 255);
  assert.deepEqual([...adjustPixels(px(10, 120, 250))], [10, 120, 250, 255]);
  assert.ok(adjustPixels(px(100, 100, 100), { lw: 50 })[0] > 190, 'lower white point brightens'); assert.ok(adjustPixels(px(40, 40, 40), { lb: 30 })[0] < 5, 'higher black point darkens');
  assert.ok(adjustPixels(px(60, 60, 60), { sd: 100 })[0] > 100); assert.ok(adjustPixels(px(220, 220, 220), { hl: -100 })[0] < 200);
  const red = adjustPixels(px(255, 0, 0), { hu: 180 }); assert.ok(red[0] < 100 && red[1] + red[2] > 200, 'red turns cyan');
  const grey = adjustPixels(px(128, 128, 128), { hu: 90 }); assert.ok(Math.abs(grey[0] - 128) < 4 && Math.abs(grey[2] - 128) < 4, 'grey stays grey');
  const d = new Uint8ClampedArray(400 * 4); for (let i = 0; i < 400; i++) { d.set([80 + (i % 40), 80 + (i % 40), 80 + (i % 40), 255], i * 4); }
  const a = autoLevels(d); assert.ok(a.lb >= 28 && a.lw <= 50 && a.lw > a.lb, `auto levels ${JSON.stringify(a)}`); assert.deepEqual(autoLevels(new Uint8ClampedArray([5, 5, 5, 255, 9, 9, 9, 255])), { lb: 0, lw: 100 });
});

test('line up: positions for each side and the middle', async () => {
  const { alignPatch, ALIGN } = await import('../../web/js/pdf/align.js'); assert.equal(ALIGN.length, 6);
  assert.deepEqual(alignPatch('hcenter', 0.4, 0.1), { x: 0.3 }); assert.deepEqual(alignPatch('vcenter', 0.4, 0.2), { y: 0.4 }); assert.equal(alignPatch('left', 0.2, 0.2).x, 0.04);
  assert.ok(Math.abs(alignPatch('right', 0.3, 0.1).x - 0.66) < 1e-9); assert.ok(Math.abs(alignPatch('bottom', 0.3, 0.1).y - 0.86) < 1e-9); assert.deepEqual(alignPatch('nope', 1, 1), {}); assert.equal(alignPatch('right', 2, 2).x, 0);
});

test('clone stamp copies from the source and leaves the rest alone', async () => {
  const { cloneStamp } = await import('../../web/js/pdf/imgfx.js'), w = 20, h = 10, d = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) for (let x = 15; x < 19; x++) { const i = (y * w + x) * 4; d[i] = 200; d[i + 1] = 0; d[i + 2] = 0; }
  const o = cloneStamp(d, w, h, [[3, 5]], 3, 14, 0); const at = (x, y) => [...o.slice((y * w + x) * 4, (y * w + x) * 4 + 3)];
  assert.ok(at(3, 5)[1] < 30, 'centre copied red'); assert.deepEqual(at(10, 5), [255, 255, 255]); assert.equal(d[(5 * w + 3) * 4 + 1], 255, 'input untouched');
  assert.deepEqual([...cloneStamp(d, w, h, [[3, 5]], 3, 500, 0)], [...d], 'source outside the picture changes nothing');
});

test('tone curve and auto heal', async () => {
  const { curveLut, isFlatCurve, adjustPixels } = await import('../../web/js/pdf/imgops.js'), { healSpot } = await import('../../web/js/pdf/imgfx.js');
  const id = curveLut([0, 0.25, 0.5, 0.75, 1]); assert.ok(Math.abs(id[128] - 128) < 3 && id[0] === 0 && id[255] === 255); assert.ok(isFlatCurve([0, 0.25, 0.5, 0.75, 1]) && !isFlatCurve([0, 0.4, 0.5, 0.75, 1]));
  const up = curveLut([0, 0.4, 0.62, 0.8, 1]); assert.ok(up[64] > 90 && up[128] > 150); for (let i = 1; i < 256; i++) assert.ok(up[i] >= up[i - 1], 'never goes backwards');
  const S = curveLut([0, 0.1, 0.5, 0.9, 1]); assert.ok(S[64] < 40 && S[192] > 215, 's-curve adds contrast');
  assert.ok(adjustPixels(Uint8ClampedArray.of(64, 64, 64, 255), { cv: [0, 0.4, 0.62, 0.8, 1] })[0] > 90);
  const w = 60, h = 40, d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = 100 + x; d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255; }
  const mask = new Uint8Array(w * h), orig = []; for (let y = 18; y < 24; y++) for (let x = 28; x < 34; x++) { mask[y * w + x] = 1; const i = (y * w + x) * 4; orig.push(d[i]); d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; }
  const o = healSpot(d, w, h, mask), c = (21 * w + 31) * 4; assert.ok(Math.abs(o[c] - (100 + 31)) < 14, `healed ${o[c]}`); assert.equal(o[(5 * w + 5) * 4], d[(5 * w + 5) * 4]);
  assert.deepEqual([...healSpot(d, w, h, new Uint8Array(w * h))], [...d]);
});

test('paragraphs: lines of one paragraph merge, a gap or an indent starts a new one, Hebrew uses the right edge', async () => {
  const { mergeParagraphs } = await import('../../web/js/pdf/paragraphs.js'), L = (str, x, base, w = 400, rtl = false) => ({ str, x, w, h: 12, base, y: base - 11, rtl, page: 1 });
  const p = mergeParagraphs([L('one two', 50, 100), L('three four', 50, 115), L('five', 50, 130, 120), L('next para', 50, 175), L('another', 50, 190, 100)]);
  assert.equal(p.length, 2); assert.equal(p[0].str, 'one two three four five'); assert.equal(p[0].n, 3); assert.ok(p[0].bottom > 130); assert.ok(Math.abs(p[0].pitch - 15) < 0.01); assert.equal(p[1].n, 2);
  assert.equal(mergeParagraphs([L('a', 50, 100), L('b', 120, 115)]).length, 2, 'different left edge');
  const he = mergeParagraphs([L('שלום עולם', 150, 100, 300, true), L('מה נשמע', 200, 115, 250, true)]); assert.equal(he.length, 1);
  assert.equal(mergeParagraphs([]).length, 0);
});

test('paragraphs: table cells stay separate', async () => {
  const { mergeParagraphs } = await import('../../web/js/pdf/paragraphs.js'), L = (str, x, base) => ({ str, x, w: 60, h: 12, base, y: base - 11, rtl: false, page: 1 });
  const r = mergeParagraphs([L('Name', 50, 100), L('Qty', 200, 100), L('Apple', 50, 115), L('3', 200, 115), L('Pear', 50, 130), L('5', 200, 130)]);
  assert.equal(r.length, 6); assert.ok(r.every((x) => x.n === 1 && x.cell));
});
