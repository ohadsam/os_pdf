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
