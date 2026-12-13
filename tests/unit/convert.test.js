import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unzipSync, zipSync } from '../../web/vendor/fflate.js';
import { parseCsv, detectDelimiter } from '../../web/js/convert/csv.js';
import { readXlsx } from '../../web/js/convert/xlsx.js';
import { readXls } from '../../web/js/convert/xls.js';
import { readDoc } from '../../web/js/convert/doc.js';
import { readDocx } from '../../web/js/convert/docx.js';
import { parseXml } from '../../web/js/convert/xml.js';
import { fmtDate, fmtNumber, colIndex, isDateFormat } from '../../web/js/convert/sheet.js';
import { buildDocx, groupParagraphs } from '../../web/js/convert/fromPdf.js';
import { detectKind } from '../../web/js/convert/toPdf.js';
const fx = (n) => new Uint8Array(readFileSync(`tests/fixtures/${n}`));
const dec = new TextDecoder();

test('csv: quotes, escaped quotes, commas, Hebrew, delimiter detection, BOM', () => {
  const rows = parseCsv(dec.decode(fx('sample.csv')));
  assert.deepEqual(rows[0], ['name', 'city', 'note']); assert.deepEqual(rows[1], ['Cohen, Dan', 'תל אביב', 'says "hi"']);
  assert.equal(detectDelimiter('a;b;c\n1;2;3'), ';'); assert.deepEqual(parseCsv('﻿a\tb\r\n1\t2'), [['a', 'b'], ['1', '2']]);
  assert.throws(() => parseCsv('a,b\n'.repeat(10), ',', 5), /too-big/);
});
test('sheet helpers: dates, numbers, columns', () => {
  assert.equal(fmtDate(46095), '14/03/2026'); assert.equal(fmtNumber(0.125, '0.0%'), '12.5%'); assert.equal(fmtNumber(1234.5, '#,##0.00'), '1,234.50'); assert.equal(fmtNumber(3), '3'); assert.equal(colIndex('AA10'), 26);
  assert.ok(isDateFormat(14)); assert.ok(isDateFormat(164, 'DD/MM/YYYY')); assert.ok(!isDateFormat(164, '#,##0.00')); assert.ok(!isDateFormat(0));
});
test('xlsx: sheets, shared strings, dates, percent, thousands', () => {
  const sheets = readXlsx(unzipSync(fx('sample.xlsx')));
  assert.deepEqual(sheets.map((s) => s.name), ['Sales', 'Second']);
  assert.deepEqual(sheets[0].rows[0], ['Item', 'Qty', 'Price', 'Date', 'Rate', 'שם']);
  assert.deepEqual(sheets[0].rows[1], ['Apple', '3', '4.5', '14/03/2026', '12.5%', 'תפוח']);
  assert.deepEqual(sheets[0].rows[2], ['Pear', '10', '1,234.50', '01/12/2026', '50%', 'אגס']);
});
test('xls (BIFF8): same content as the xlsx', () => {
  const sheets = readXls(fx('sample.xls'));
  assert.deepEqual(sheets.map((s) => s.name), ['Sales', 'Second']); assert.equal(sheets[0].rows[0][5], 'שם'); assert.equal(sheets[0].rows[1][0], 'Apple'); assert.equal(sheets[0].rows[1][3], '14/03/2026'); assert.equal(sheets[0].rows[2][2], '1,234.50'); assert.equal(sheets[1].rows[1][1], '2');
});
test('doc (Word 97): text and Hebrew', () => {
  const paras = readDoc(fx('sample.doc')).join('\n');
  assert.match(paras, /Quarterly report/); assert.match(paras, /שלום עולם/); assert.match(paras, /First bullet/);
});
test('docx: headings, runs, RTL paragraph, bullets, table', () => {
  const blocks = readDocx(unzipSync(fx('sample.docx')));
  const ps = blocks.filter((b) => b.type === 'p'), heb = ps.find((p) => p.runs.some((r) => r.text.includes('שלום')));
  assert.ok(heb.rtl); assert.ok(ps[0].runs[0].bold && ps[0].runs[0].size > 14);
  assert.ok(ps.some((p) => p.bullet && p.runs[0].text === 'First bullet'));
  const tb = blocks.find((b) => b.type === 'table'); assert.equal(tb.rows.length, 2); assert.equal(tb.rows[1][0][0].runs[0].text, 'Apple');
});
test('docx reader rejects a zip without document.xml; xml parser handles entities and depth', () => {
  assert.throws(() => readDocx({}), /bad-docx/);
  const x = parseXml('<a:r xmlns:a="x"><a:t>1 &lt; 2 &amp; &#x5d0;</a:t><b/></a:r>'); assert.equal(x.name, 'r'); assert.equal(x.text, '1 < 2 & א');
  assert.throws(() => parseXml('<a>'.repeat(300)), /too-deep/);
});
test('PDF -> docx builder makes a valid zip and escapes text; paragraphs group by line gap', () => {
  const out = buildDocx([[{ text: 'a <b> & "c"', rtl: false }, { text: 'שלום', rtl: true }]], zipSync), files = unzipSync(out);
  assert.ok(files['word/document.xml'] && files['[Content_Types].xml']); const xml = dec.decode(files['word/document.xml']); assert.match(xml, /a &lt;b&gt; &amp;/); assert.match(xml, /<w:bidi\/>/);
  assert.equal(readDocx(files).filter((b) => b.type === 'p').length, 2);
  const g = groupParagraphs([{ str: 'Hello', x: 10, y: 100, w: 30, h: 10, page: 1 }, { str: 'world', x: 50, y: 100, w: 30, h: 10, page: 1 }, { str: 'next', x: 10, y: 112, w: 20, h: 10, page: 1 }, { str: 'far', x: 10, y: 300, w: 20, h: 10, page: 1 }]);
  assert.deepEqual(g[0].map((p) => p.text), ['Hello world next', 'far']);
});
test('detectKind sniffs content over extension', () => {
  assert.equal(detectKind('x.txt', fx('form.pdf')), 'pdf'); assert.equal(detectKind('x.bin', fx('sample.xls')), 'xls'); assert.equal(detectKind('x.bin', fx('sample.doc')), 'doc'); assert.equal(detectKind('a.docx', fx('sample.docx')), 'docx'); assert.equal(detectKind('a.csv', fx('sample.csv')), 'csv'); assert.equal(detectKind('a.exe', new Uint8Array([1, 2, 3, 4])), null);
});
test('corrupt inputs fail cleanly instead of hanging', () => {
  const trunc = fx('sample.xls').subarray(0, 700); assert.throws(() => readXls(trunc));
  assert.throws(() => readDoc(new Uint8Array(2000)), /not-ole/);
});

import { parseMd, inline, paragraphsToMd } from '../../web/js/convert/markdown.js';
import { readPptx } from '../../web/js/convert/pptx.js';
import { readPpt } from '../../web/js/convert/ppt.js';
import { buildPptx } from '../../web/js/convert/fromPdf.js';
test('markdown: headings, emphasis, lists, quotes, tables, code, rules, safe links/html/images', () => {
  const b = parseMd('# כותרת ראשית\n\nPlain **bold** and *it* and `code` and [site](https://x.org) <script>alert(1)</script>\n\n- one\n  - nested\n1. first\n- [x] done\n\n> quote text\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n```\ncode line\n```\n\n---\n\n![pic](https://evil.example/x.png)\n\n![ok](img:a1)', { a1: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==' });
  assert.equal(b[0].level, 1); assert.equal(b[0].size, 22); assert.ok(b[0].rtl); assert.ok(b[0].runs[0].bold);
  const p = b[1]; assert.ok(p.runs.some((r) => r.bold && r.text === 'bold')); assert.ok(p.runs.some((r) => r.italic)); assert.ok(p.runs.some((r) => r.code)); const flat = p.runs.map((r) => r.text).join(''); assert.match(flat, /site \(https:\/\/x\.org\)/); assert.match(flat, /<script>alert\(1\)<\/script>/); // shown as text, never run
  const list = b.filter((x) => x.list); assert.equal(list.length, 4); assert.ok(list[0].bullet); assert.ok(list[1].indent >= 16); assert.match(list[2].runs[0].text, /^1\./); assert.match(list[3].runs[0].text, /\[x\]/);
  assert.ok(b.some((x) => x.quote)); const tb = b.find((x) => x.type === 'table'); assert.equal(tb.rows.length, 2); assert.ok(tb.rows[0][0][0].runs[0].bold); assert.ok(b.some((x) => x.code)); assert.ok(b.some((x) => x.type === 'hr'));
  const imgs = b.filter((x) => x.type === 'img'); assert.equal(imgs.length, 1); assert.equal(imgs[0].mime, 'image/png'); assert.ok(b.some((x) => x.type === 'p' && x.runs.some((r) => /pic/.test(r.text)))); // remote picture becomes plain text
  assert.deepEqual(inline('a \\* b').map((r) => r.text), ['a * b']); assert.deepEqual(parseMd(''), []);
});
test('PDF -> markdown: big text becomes headings, bullets become list items, specials escaped', () => {
  const md = paragraphsToMd([[{ text: 'Big title', h: 24 }, { text: 'normal *text* here', h: 10 }, { text: '• item', h: 10 }], [{ text: 'page two', h: 10 }]]);
  assert.match(md, /^# Big title/); assert.match(md, /normal \\\*text\\\* here/); assert.match(md, /- item/); assert.match(md, /---/);
});
test('pptx: reads slide order, text boxes (with Hebrew), pictures, placeholders; legacy .ppt gives each slide its text', () => {
  const pres = readPptx(unzipSync(fx('sample.pptx'))); assert.equal(pres.slides.length, 3); assert.ok(pres.w > 600);
  const texts = pres.slides.map((s) => s.shapes.filter((x) => x.type === 'text').flatMap((x) => x.paras.map((p) => p.text)).join('|'));
  assert.match(texts[0], /Quarterly deck/); assert.match(texts[1], /First point\|Second point\|שלום עולם בעברית/); assert.match(texts[2], /Text box here/);
  assert.ok(pres.slides[2].shapes.some((x) => x.type === 'img' && x.mime === 'image/png')); assert.ok(pres.slides[1].shapes.some((x) => x.paras?.some((p) => p.rtl)));
  const old = readPpt(fx('sample.ppt')); assert.equal(old.slides.length, 3); const t0 = old.slides.map((s) => s.shapes.flatMap((x) => x.paras.map((p) => p.text)).join('|')); assert.match(t0[0], /Quarterly deck/); assert.match(t0[1], /Second point/); assert.ok(old.slides[1].shapes.length === 2 && old.slides[1].shapes[0].paras[0].text === 'Agenda items', 'title and body are separated');
  assert.throws(() => readPptx({}), /bad-pptx/);
});
test('pdf -> pptx: a well-formed package (every part parses, relationships resolve)', () => {
  const out = buildPptx([{ bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), w: 595, h: 842 }, { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), w: 595, h: 842 }], zipSync), files = unzipSync(out);
  for (const [n, d] of Object.entries(files)) if (/\.(xml|rels)$/.test(n)) assert.ok(parseXml(new TextDecoder().decode(d)).name, n);
  const rel = parseXml(new TextDecoder().decode(files['ppt/_rels/presentation.xml.rels'])); for (const r of rel.kids.filter((k) => typeof k !== 'string')) assert.ok(files[`ppt/${r.attrs.Target}`], r.attrs.Target);
  assert.ok(files['ppt/media/image2.jpeg']); assert.match(new TextDecoder().decode(files['ppt/presentation.xml']), /<p:sldId id="257"/);
});
