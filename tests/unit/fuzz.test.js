// Robustness: every file reader gets thousands of damaged inputs (flipped/overwritten/truncated bytes, seeded so failures repeat). It may throw an Error, but it must always finish quickly and never hang or run away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unzipSync, zipSync } from '../../web/vendor/fflate.js';
import { readDoc } from '../../web/js/convert/doc.js';
import { readXls } from '../../web/js/convert/xls.js';
import { readPpt } from '../../web/js/convert/ppt.js';
import { readDocx } from '../../web/js/convert/docx.js';
import { readXlsx } from '../../web/js/convert/xlsx.js';
import { readPptx } from '../../web/js/convert/pptx.js';
import { parseXml } from '../../web/js/convert/xml.js';
import { parseMd } from '../../web/js/convert/markdown.js';
import { parseCsv } from '../../web/js/convert/csv.js';
import { scanRisksDeep, scanRisks } from '../../web/js/pdf/risk.js';
const fx = (n) => new Uint8Array(readFileSync(new URL(`../fixtures/${n}`, import.meta.url)));
const rng = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
function mutate(b, r) {
  const o = new Uint8Array(b), n = 1 + Math.floor(r() * 12);
  for (let i = 0; i < n; i++) { const at = Math.floor(r() * o.length), k = r(); if (k < 0.5) o[at] = Math.floor(r() * 256); else if (k < 0.7) o[at] ^= 1 << Math.floor(r() * 8); else if (k < 0.85) o.fill(0xff, at, Math.min(o.length, at + 4)); else o.fill(0, at, Math.min(o.length, at + 4)); }
  return r() < 0.15 ? o.subarray(0, Math.floor(r() * o.length)) : o;
}
function survive(name, fn, inputs) {
  for (const x of inputs) { const t0 = Date.now(); try { fn(x); } catch (e) { assert.ok(e instanceof Error, `${name}: threw a non-Error`); } assert.ok(Date.now() - t0 < 2500, `${name}: too slow (${Date.now() - t0} ms)`); }
}
const many = (b, seed, n = 150) => { const r = rng(seed); return Array.from({ length: n }, () => mutate(b, r)); };
test('fuzz: legacy Office (doc, xls, ppt) readers survive damaged files', () => {
  survive('doc', readDoc, many(fx('sample.doc'), 1)); survive('xls', readXls, many(fx('sample.xls'), 2)); survive('ppt', readPpt, many(fx('sample.ppt'), 3));
});
test('fuzz: OOXML readers (docx, xlsx, pptx) survive damaged XML parts', () => {
  for (const [name, file, reader, seed] of [['docx', 'sample.docx', readDocx, 4], ['xlsx', 'sample.xlsx', readXlsx, 5], ['pptx', 'sample.pptx', readPptx, 6]]) {
    const files = unzipSync(fx(file)), r = rng(seed), keys = Object.keys(files).filter((k) => /\.xml$|\.rels$/.test(k));
    for (let i = 0; i < 120; i++) { const k = keys[Math.floor(r() * keys.length)], copy = { ...files, [k]: mutate(files[k], r) }; survive(name, reader, [copy]); }
  }
});
test('fuzz: zip container, XML, markdown, csv and the PDF risk scan survive garbage', () => {
  survive('zip', (b) => unzipSync(b), many(zipSync({ 'a.txt': new TextEncoder().encode('hello'.repeat(50)) }), 7, 100));
  const r = rng(8), junk = () => { const n = Math.floor(r() * 400), a = '<>/="\'&;![]()*_`#|-\\ \n\tabc{}:+=~^@#0123456789'; return Array.from({ length: n }, () => a[Math.floor(r() * a.length)]).join(''); };
  survive('xml', parseXml, Array.from({ length: 200 }, junk)); survive('md', (s) => parseMd(s), Array.from({ length: 200 }, junk)); survive('csv', (s) => parseCsv(s), Array.from({ length: 200 }, junk));
  survive('risk', scanRisks, many(fx('sample.pdf'), 9, 40));
  assert.equal(scanRisks(fx('active.pdf')).js, true); assert.equal(scanRisks(fx('sample.pdf')).any, false);
});
test('deeply nested or huge inputs are refused fast', () => {
  assert.throws(() => parseXml('<a>'.repeat(5000)), /too-deep/);
  const t0 = Date.now(); parseMd('*'.repeat(3e5)); parseMd('`'.repeat(3e5)); parseMd('> '.repeat(1e5)); assert.ok(Date.now() - t0 < 3000);
});

test('deep risk scan finds names hidden in a compressed stream', async () => {
  const zlib = await import('node:zlib'), body = zlib.deflateSync(Buffer.from('<< /S /JavaScript /JS (app.alert(1)) >>')),
    pdf = Buffer.concat([Buffer.from('%PDF-1.5\n1 0 obj\n<< /Type /ObjStm /Filter /FlateDecode /Length ' + body.length + ' >>\nstream\n'), body, Buffer.from('\nendstream\nendobj\n')]);
  assert.equal(scanRisks(new Uint8Array(pdf)).js, false);
  assert.equal((await scanRisksDeep(new Uint8Array(pdf))).js, true);
  assert.equal((await scanRisksDeep(fx('sample.pdf'))).any, false);
});

test('fuzz: writer markers, line grouping, split plans and the deep scan survive nonsense', async () => {
  const { groupLines } = await import('../../web/js/pdf/textedit.js'), { splitPlan } = await import('../../web/js/pdf/organize.js'), { inline } = await import('../../web/js/convert/markdown.js'), r = rng(21);
  const pick = (a) => a[Math.floor(r() * a.length)], marks = ['{', '}', '|', 'color:', '#ff00', 'size:', '99', '++', '==', '**', '{center} ', '{pagebreak}', '{hl:#', '\\', 'x', ' ', '\n'];
  survive('markers', (s) => parseMd(s), Array.from({ length: 300 }, () => Array.from({ length: Math.floor(r() * 60) }, () => pick(marks)).join('')));
  survive('inline', (s) => inline(s), Array.from({ length: 300 }, () => '{size:' + Array.from({ length: Math.floor(r() * 30) }, () => pick(marks)).join('')));
  survive('lines', (it) => groupLines(it), Array.from({ length: 100 }, () => Array.from({ length: Math.floor(r() * 40) }, () => ({ str: pick(['a', 'שלום', ' ', 'x y']), x: r() * 600, y: r() * 800, w: r() * 80 - 5, h: r() * 20 - 2, page: 1 }))));
  survive('split', (x) => splitPlan(x[0], x[1]), Array.from({ length: 200 }, () => [Math.floor(r() * 50), r() < 0.5 ? { every: pick([0, -1, 1e9, 3, 'x', NaN]) } : { ranges: Array.from({ length: Math.floor(r() * 12) }, () => pick(['1', '-', ',', '99', ' ', 'a', '3-5'])).join('') }]));
  for (const b of many(fx('active.pdf'), 31, 30)) { try { await scanRisksDeep(b); } catch (e) { assert.ok(e instanceof Error); } }
});
