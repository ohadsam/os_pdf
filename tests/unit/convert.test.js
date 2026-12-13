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
