// Rewrites the SHELL list in web/sw.js from the files in web/ (everything except the version/changelog, pdf.js standard fonts, the OCR engine + language data (14 MB) and screenshots, which are cached on first use).
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const skip = (r) => r === 'sw.js' || r.startsWith('vendor/pdfjs/standard_fonts/') || r.startsWith('vendor/tesseract/') || r.startsWith('art/guide/') || /LICENSE/i.test(r) || r.endsWith('.map');
const files = walk('web').map((f) => relative('web', f).split('\\').join('/')).filter((r) => !skip(r)).sort();
const shell = ['./', ...files.filter((f) => f !== 'index.html'), 'index.html'].filter((f, i, a) => a.indexOf(f) === i);
const body = `const SHELL = [\n${shell.map((f) => `  '${f}',`).join('\n')}\n];`;
const sw = readFileSync('web/sw.js', 'utf8').replace(/\/\/ SHELL:begin\n[\s\S]*?\/\/ SHELL:end/, `// SHELL:begin\n${body}\n// SHELL:end`);
writeFileSync('web/sw.js', sw); console.log(`SHELL: ${shell.length} files`);
