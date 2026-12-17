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
