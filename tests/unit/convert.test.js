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
test('pptx: Hebrew deck with bidi marks, presentation forms, groups and layout-inherited boxes reads cleanly', () => {
  const enc = (t) => new TextEncoder().encode(t), ns = 'xmlns:a="a" xmlns:p="p" xmlns:r="r"';
  const files = {
    'ppt/presentation.xml': enc(`<p:presentation ${ns}><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`),
    'ppt/_rels/presentation.xml.rels': enc('<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/></Relationships>'),
    'ppt/slides/_rels/slide1.xml.rels': enc('<Relationships><Relationship Id="rId1" Target="../slideLayouts/slideLayout1.xml"/></Relationships>'),
    'ppt/slideLayouts/slideLayout1.xml': enc(`<p:sldLayout ${ns}><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="1270000" y="2540000"/><a:ext cx="5080000" cy="2540000"/></a:xfrm></p:spPr></p:sp></p:spTree></p:cSld></p:sldLayout>`),
    'ppt/slides/slide1.xml': enc(`<p:sld ${ns}><p:cSld><p:spTree>
      <p:sp><p:nvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:pPr rtl="1" algn="r"/><a:r><a:t>\u200fסרנדה\u200f לאורית\u200e</a:t></a:r></a:p></p:txBody></p:sp>
      <p:grpSp><p:grpSpPr><a:xfrm><a:off x="1270000" y="1270000"/><a:ext cx="2540000" cy="1270000"/><a:chOff x="0" y="0"/><a:chExt cx="5080000" cy="2540000"/></a:xfrm></p:grpSpPr>
        <p:sp><p:nvSpPr><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="2540000" y="0"/><a:ext cx="2540000" cy="1270000"/></a:xfrm></p:spPr><p:txBody><a:bodyPr/><a:p><a:r><a:t>\ufb2a\u05d1</a:t></a:r></a:p></p:txBody></p:sp></p:grpSp>
    </p:spTree></p:cSld></p:sld>`),
  };
  const sh = readPptx(files).slides[0].shapes, body = sh[0], grp = sh[1];
  assert.equal(body.paras[0].text, 'סרנדה לאורית'); assert.equal(body.x, 100); assert.equal(body.y, 200); assert.equal(body.w, 400); // layout box, not the default
  assert.equal(grp.paras[0].bullet, false); assert.equal(body.paras[0].bullet, true); // text box: no invented bullet; body placeholder keeps its bullet
  assert.equal(grp.x, 100 + 100); assert.equal(grp.w, 100); assert.match(grp.paras[0].text, /^שב$/); // group scaled to slide space; presentation form -> plain letters
});
test('pdf -> pptx: a well-formed package (every part parses, relationships resolve)', () => {
  const out = buildPptx([{ bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), w: 595, h: 842 }, { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), w: 595, h: 842 }], zipSync), files = unzipSync(out);
  for (const [n, d] of Object.entries(files)) if (/\.(xml|rels)$/.test(n)) assert.ok(parseXml(new TextDecoder().decode(d)).name, n);
  const rel = parseXml(new TextDecoder().decode(files['ppt/_rels/presentation.xml.rels'])); for (const r of rel.kids.filter((k) => typeof k !== 'string')) assert.ok(files[`ppt/${r.attrs.Target}`], r.attrs.Target);
  assert.ok(files['ppt/media/image2.jpeg']); assert.match(new TextDecoder().decode(files['ppt/presentation.xml']), /<p:sldId id="257"/);
});

test('organize: pages from two files, reordered and rotated; moveSelected keeps order', async () => {
  const lib = await import('../../web/vendor/pdf-lib.esm.min.js'), { buildFrom, moveSelected, turn } = await import('../../web/js/pdf/organize.js');
  const mk = async (n) => { const d = await lib.PDFDocument.create(); for (let i = 0; i < n; i++) d.addPage([200 + i, 300]); return d.save(); };
  const a = await mk(3), b = await mk(2), out = await lib.PDFDocument.load(await buildFrom(lib, [a, b], [{ src: 1, n: 2, rot: 90 }, { src: 0, n: 3, rot: 0 }, { src: 0, n: 1, rot: 270 }]));
  assert.equal(out.getPageCount(), 3); assert.deepEqual(out.getPages().map((p) => p.getRotation().angle), [90, 0, 270]); assert.deepEqual(out.getPages().map((p) => Math.round(p.getWidth())), [201, 202, 200]);
  await assert.rejects(buildFrom(lib, [a], [{ src: 0, n: 9, rot: 0 }]), /range/); await assert.rejects(buildFrom(lib, [a], []), /range/);
  assert.equal(turn(270, 90), 0); assert.equal(turn(0, -90), 270);
  const L = ['a', 'b', 'c', 'd'].map((id) => ({ id })); assert.deepEqual(moveSelected(L, new Set(['b', 'c']), -1).map((e) => e.id), ['b', 'c', 'a', 'd']); assert.deepEqual(moveSelected(L, new Set(['a']), -1).map((e) => e.id), ['a', 'b', 'c', 'd']); assert.deepEqual(moveSelected(L, new Set(['c', 'd']), 1).map((e) => e.id), ['a', 'b', 'c', 'd']); assert.deepEqual(moveSelected(L, new Set(['a', 'c']), 1).map((e) => e.id), ['b', 'a', 'd', 'c']);
});
test('scan: levels stretch a grey page, Otsu separates ink from paper, modes behave', async () => {
  const { histogram, levels, otsu, enhance } = await import('../../web/js/convert/scan.js');
  const px = (vals) => { const d = new Uint8ClampedArray(vals.length * 4); vals.forEach((v, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }); return d; };
  const vals = [...Array(200).fill(170), ...Array(40).fill(60), ...Array(10).fill(165)], d = px(vals), hist = histogram(d), lv = levels(hist);
  assert.ok(lv.lo <= 60 && lv.hi >= 165); const th = otsu(hist); assert.ok(th >= 60 && th < 170);
  const bw = enhance(px(vals), 'bw'); assert.equal(bw[0], 255); assert.equal(bw[200 * 4], 0);
  const doc = enhance(px(vals), 'document'); assert.ok(doc[0] > 200, `paper should turn near white, got ${doc[0]}`); const same = px(vals); assert.deepEqual(enhance(same, 'photo'), px(vals));
});

test('image header size is read without decoding, and huge pictures are refused', async () => {
  const { imageSize, checkImage } = await import('../../web/js/convert/scan.js');
  const png = new Uint8Array(33); png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0x02, 0x58, 0, 0, 0x03, 0x20]);
  assert.deepEqual(imageSize(png), { w: 600, h: 800 });
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0x03, 0x20, 0x02, 0x58, 3, 0, 0, 0, 0, 0]); assert.deepEqual(imageSize(jpg), { w: 600, h: 800 });
  const bomb = new Uint8Array(png); bomb.set([0, 0, 0x75, 0x30, 0, 0, 0x75, 0x30], 16); assert.throws(() => checkImage(bomb), /too-big/); assert.throws(() => checkImage(new Uint8Array([1, 2, 3])), /too-big/); assert.equal(checkImage(png).w, 600);
});

test('organize keeps shared resources shared (no per-page copies) and pen strokes keep both ends', async () => {
  const lib = await import('../../web/vendor/pdf-lib.esm.min.js'), { buildFrom } = await import('../../web/js/pdf/organize.js');
  const d = await lib.PDFDocument.create(), f = await d.embedFont(lib.StandardFonts.Helvetica); for (let i = 0; i < 30; i++) d.addPage([200, 200]).drawText(`p${i}`, { font: f, size: 12 });
  const bytes = await d.save({ useObjectStreams: false }), out = await buildFrom(lib, [bytes], Array.from({ length: 30 }, (_, i) => ({ src: 0, n: i + 1, rot: 0 }))), count = async (b) => { let n = 0; for (const [, o] of (await lib.PDFDocument.load(b)).context.enumerateIndirectObjects()) if (o instanceof lib.PDFDict && o.get(lib.PDFName.of('BaseFont'))) n++; return n; };
  assert.equal(await count(out), 1);
  const twice = await lib.PDFDocument.load(await buildFrom(lib, [bytes], [{ src: 0, n: 1, rot: 0 }, { src: 0, n: 1, rot: 90 }])); assert.deepEqual(twice.getPages().map((p) => p.getRotation().angle), [0, 90]);
});
test('ocr text becomes paragraphs: lines joined, blank lines kept, pages separated', async () => {
  const { ocrToMarkdown } = await import('../../web/js/convert/ocr.js');
  assert.equal(ocrToMarkdown(['Line one\nline two\n\nSecond para\n', '  \n', 'Page two']), 'Line one line two\n\nSecond para\n\n---\n\nPage two'); assert.equal(ocrToMarkdown([]), ''); assert.equal(ocrToMarkdown(['\n\n']), '');
});

test('writer formatting: colour, size, underline, highlight, alignment, page break (and plain text stays plain)', async () => {
  const { parseMd, inline } = await import('../../web/js/convert/markdown.js');
  const r = inline('a ++u++ ==h== {color:#ff0000|red **b**} {size:20|big} C++ x');
  assert.ok(r.some((x) => x.underline && x.text === 'u') && r.some((x) => x.hl && x.text === 'h') && r.some((x) => x.color === 'ff0000' && x.bold && x.text === 'b') && r.some((x) => x.size === 20 && x.text === 'big'));
  assert.equal(r.map((x) => x.text).join(''), 'a u h red b big C++ x');
  assert.equal(inline('{size:900|x}').map((x) => x.text).join(''), '{size:900|x}'); // out of range: shown as typed
  const b = parseMd('{center} # Title\n\n{right} שלום עולם\n\n{pagebreak}\n\n{justify} one\ntwo');
  assert.deepEqual(b.map((x) => [x.type, x.align]), [['p', 'center'], ['p', 'start'], ['pb', undefined], ['p', 'justify']]); // Hebrew "right" is the start side
  assert.equal(parseMd('{right} hello')[0].align, 'end');
});

test('blocksToMd: a Word document becomes Markdown with the same look, and survives a round trip', async () => {
  const { blocksToMd, parseMd } = await import('../../web/js/convert/markdown.js'), run = (text, o = {}) => ({ text, size: 11, ...o });
  const blocks = [{ type: 'p', runs: [run('Report', { bold: true, size: 24 })], align: 'center', rtl: false, size: 24 }, { type: 'p', runs: [run('plain '), run('bold', { bold: true }), run(' and '), run('red', { color: 'B00020' }), run(' ', {}), run('big', { size: 20 })], align: 'start', rtl: false, size: 11 },
    { type: 'p', runs: [run('item *one*')], bullet: true, align: 'start', size: 11 }, { type: 'p', runs: [run('שלום עולם')], align: 'end', rtl: true, size: 11 }, { type: 'p', runs: [run('new page')], breakBefore: true, align: 'start', size: 11 }, { type: 'img' },
    { type: 'table', rows: [[[{ type: 'p', runs: [run('A')] }], [{ type: 'p', runs: [run('B')] }]], [[{ type: 'p', runs: [run('1')] }], [{ type: 'p', runs: [run('2')] }]]] }];
  const { md, lost } = blocksToMd(blocks); assert.equal(lost, 1);
  assert.match(md, /^\{center\} # Report$/m); assert.match(md, /\*\*bold\*\*/); assert.match(md, /\{color:#b00020\|red\}/); assert.match(md, /\{size:20\|big\}/); assert.match(md, /^- item \\\*one\\\*$/m); assert.match(md, /^\{left\} שלום עולם$/m); assert.match(md, /\{pagebreak\}/); assert.match(md, /^\| A \| B \|$/m);
  const back = parseMd(md), texts = back.filter((b) => b.type === 'p').map((b) => b.runs.map((r) => r.text).join(''));
  assert.deepEqual(texts.slice(0, 4), ['Report', 'plain bold and red big', 'item *one*', 'שלום עולם']); assert.ok(back.some((b) => b.type === 'pb') && back.some((b) => b.type === 'table'));
  assert.equal(back.find((b) => b.runs?.[0]?.text === 'Report').align, 'center');
});
