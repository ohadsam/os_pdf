// Writes web/vendor/VENDOR.json: the pinned libraries (name, version, licence file, source) and the sha256 of every vendored file. Run after updating a library.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const libs = [
  { name: 'pdfjs-dist (legacy build)', version: '4.10.38', licenseName: 'Apache-2.0', license: 'pdfjs/LICENSE', source: 'npm pdfjs-dist', use: 'reading and rendering PDF in a worker' },
  { name: 'pdf-lib', version: '1.17.1', licenseName: 'MIT', license: 'pdf-lib.LICENSE.md', source: 'npm pdf-lib', use: 'writing PDF' },
  { name: '@pdf-lib/fontkit', version: '1.1.1', licenseName: 'MIT', license: 'fontkit.LICENSE.md', source: 'npm @pdf-lib/fontkit', use: 'embedding fonts (Hebrew)' },
  { name: 'fflate', version: '0.8.4', licenseName: 'MIT', license: 'fflate.LICENSE', source: 'npm fflate', use: 'zip read/write (docx, xlsx, image archives)' },
  { name: 'Liberation Sans', version: '2.1', licenseName: 'SIL OFL 1.1', license: 'fonts/LICENSE.txt', source: 'liberationfonts', use: 'text drawn into PDFs (Hebrew + Latin)' },
  { name: 'tesseract.js + tesseract.js-core + Hebrew/English language data', version: '5.1.1', licenseName: 'Apache-2.0', license: 'tesseract/LICENSE.md', source: 'npm tesseract.js, tesseract.js-core, @tesseract.js-data/heb (best_int), @tesseract.js-data/eng', use: 'recognising text in scanned pages (OCR), run in a worker, all on the device' },
];
const files = {}; for (const f of walk('web/vendor').filter((x) => !x.endsWith('VENDOR.json')).sort()) files[f.replace(/^web\/vendor\//, '')] = createHash('sha256').update(readFileSync(f)).digest('hex');
writeFileSync('web/vendor/VENDOR.json', JSON.stringify({ note: 'Pinned third-party code, shipped unmodified. Update with scripts/vendor-manifest.mjs.', libs, files }, null, 2) + '\n'); console.log(Object.keys(files).length, 'files');
