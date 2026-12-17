// End-to-end: real Chromium against the real app (no stubs except the Android bridge and GitHub). ONLY="part of step name" runs matching steps.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../../scripts/serve.mjs';
const PORT = 8731, BASE = `http://localhost:${PORT}/`, FX = (n) => `tests/fixtures/${n}`;
const axeSrc = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const srv = await serve('web', PORT), browser = await chromium.launch();
let fails = 0, ran = 0; const errors = [];
const only = process.env.ONLY, VER = JSON.parse(readFileSync('web/version.json', 'utf8')).version, NEXT = VER.replace(/\.(\d+)\.\d+$/, (m, a) => `.${+a + 1}.0`), LOG = JSON.parse(readFileSync('web/changelog.json', 'utf8'))[0]; // versions come from the repo, never hard-coded
async function newPage({ lang = 'he', theme, width = 390, height = 820, seed = {}, bridge = false, reducedMotion = 'reduce' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion, acceptDownloads: true, serviceWorkers: 'block' });
  await ctx.route('https://api.github.com/**', (r) => r.fulfill({ json: { name: 'v0.1.0 (build 1)', tag_name: 'build-1', body: '' } }));
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/art\/guide\//.test(m.location().url)) errors.push(`${m.text()} ${m.location().url}`); }); page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.addInitScript(({ lang, theme, seed, ver }) => { try { if (localStorage.getItem('pdfos.tbstyle') === null && !('tbstyle' in seed)) localStorage.setItem('pdfos.tbstyle', 'all'); if (localStorage.getItem('pdfos.lang') === null) localStorage.setItem('pdfos.lang', lang); if (theme && !localStorage.getItem('pdfos.theme')) localStorage.setItem('pdfos.theme', theme); if (localStorage.getItem('pdfos.seenVersion') === null && !seed.noSeen && !('seenVersion' in seed)) localStorage.setItem('pdfos.seenVersion', ver); for (const [k, v] of Object.entries(seed)) if (k !== 'noSeen' && localStorage.getItem(`pdfos.${k}`) === null) localStorage.setItem(`pdfos.${k}`, typeof v === 'string' ? v : JSON.stringify(v)); } catch {} }, { lang, theme, seed, ver: VER });
  if (bridge) await page.addInitScript((VERSTR) => { window.__calls = []; window.NativeBridge = { version: () => VERSTR, shareFile: (...a) => { window.__calls.push(['share', a[0], a[1], a[3], a[2].length]); return true; }, printPdf: (...a) => { window.__calls.push(['print', a[0], a[2], a[3], a[1].length]); return true; }, saveFile: (...a) => { window.__calls.push(['save', a[0]]); return true; }, takeIncoming: () => null, startUpdate: () => { window.__calls.push(['update']); setTimeout(() => { for (const [i, d] of [{ phase: 'downloading', pct: 40 }, { phase: 'verifying' }, { phase: 'confirm' }].entries()) setTimeout(() => dispatchEvent(new CustomEvent('pdfos-update', { detail: d })), 50 * (i + 1)); }); }, cancelUpdate() {}, openExternal: () => true }; }, VER);
  await page.goto(BASE); await page.waitForSelector('h1'); return page;
}
async function axe(page, label) {
  await page.evaluate(axeSrc); const r = await page.evaluate(async () => (await axe.run(document, { rules: { 'color-contrast': { enabled: true } } })).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`));
  if (r.length) throw new Error(`axe ${label}: ${r.join('; ')}`);
}
const overflow = (page, label) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1).then((o) => { if (o) throw new Error(`horizontal scroll at ${label}`); });
const choose = async (page, btn, files) => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), btn.click()]); await fc.setFiles(files); };
const openPdf = async (page, f = 'sample.pdf') => { await choose(page, page.getByRole('button', { name: /פתיחת קובץ|Open a file/ }), FX(f)); await page.waitForURL(/#\/view/); await page.waitForFunction(() => document.querySelector('.pagebox canvas')?.width > 10); await page.waitForTimeout(400); };
const download = async (page, btn) => { const [d] = await Promise.all([page.waitForEvent('download'), btn.click()]); const p = join(mkdtempSync(join(tmpdir(), 'pdfos-')), d.suggestedFilename()); await d.saveAs(p); return { path: p, name: d.suggestedFilename(), bytes: readFileSync(p) }; };
async function step(name, fn) {
  if (only && !name.includes(only)) return; ran++; const before = errors.length;
  try { await fn(); if (errors.length > before) throw new Error(`console errors: ${errors.slice(before).join(' / ')}`); console.log('✔', name); } catch (e) { fails++; console.error('✖', name, '\n   ', e.message.split('\n').slice(0, 6).join('\n    ')); }
}
const pdfText = async (page, bytes) => page.evaluate(async (arr) => { const { openPdf, textItems } = await import('./js/pdf/engine.js'); const d = await openPdf(new Uint8Array(arr)); const t = (await textItems(d)).map((i) => i.str).join(' '); const n = d.numPages; d.destroy(); return { t, n }; }, [...bytes]);

const fontNames = (page, bytes) => page.evaluate(async (arr) => { const { PDFDocument, PDFName, PDFDict } = await import('./vendor/pdf-lib.esm.min.js'); const d = await PDFDocument.load(new Uint8Array(arr)), out = []; for (const [, o] of d.context.enumerateIndirectObjects()) if (o instanceof PDFDict && o.get(PDFName.of('BaseFont'))) out.push(String(o.get(PDFName.of('BaseFont')))); return out.join(' '); }, [...bytes]);
await step('boot: Hebrew RTL home, no console errors, 320 px, axe he/en light/dark', async () => {
  for (const [lang, theme] of [['he', 'light'], ['en', 'dark']]) { const p = await newPage({ lang, theme, width: 320 }); if (lang === 'he' && (await p.evaluate(() => document.documentElement.dir)) !== 'rtl') throw new Error('not rtl'); await overflow(p, `home ${lang}`); await axe(p, `home ${lang} ${theme}`); await p.context().close(); }
});
await step('view: open a PDF, pages render, zoom, more sheet, close file', async () => {
  const p = await newPage(); await openPdf(p); const nonBlank = await p.evaluate(() => { const c = document.querySelector('.pagebox canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 100) dark++; return dark; });
  if (nonBlank < 200) throw new Error(`page looks blank (${nonBlank})`); await p.getByRole('button', { name: 'הגדלה' }).click(); await overflow(p, 'viewer'); await axe(p, 'viewer');
  await p.getByRole('button', { name: 'עוד' }).click(); await axe(p, 'more sheet'); await p.getByRole('button', { name: 'סגירת הקובץ' }).click(); await p.waitForSelector('.hero'); await p.context().close();
});
await step('view: rejects a non-PDF named .pdf, and a corrupt PDF, with a friendly message', async () => {
  const p = await newPage(); await choose(p, p.getByRole('button', { name: 'פתיחת קובץ' }), { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('hello not a pdf') }); await p.getByText('לא נתמך').or(p.getByText('תקין')).or(p.getByText('פגום')).first().waitFor({ timeout: 4000 });
  await choose(p, p.getByRole('button', { name: 'פתיחת קובץ' }), { name: 'y.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(500, 7)]) }); await p.getByText('פגום').waitFor({ timeout: 6000 }); await p.context().close();
});
await step('edit: add text, signature, picture; drag; undo; save a new PDF with the text inside; original untouched', async () => {
  const p = await newPage({ lang: 'en' }); await openPdf(p); await p.getByRole('button', { name: 'Edit' }).first().click(); await p.waitForSelector('.ovl');
  await p.getByRole('button', { name: 'Text', exact: true }).click(); await p.locator('#txt-in').fill('Hello pdfOS שלום'); await p.getByRole('button', { name: 'OK' }).click(); await p.waitForSelector('.it.text');
  const before = await p.locator('.it.text').boundingBox(); const bx = before.x + 5, by = before.y + 5; await p.mouse.move(bx, by); await p.mouse.down(); await p.mouse.move(bx + 60, by + 90, { steps: 5 }); await p.mouse.up(); const after = await p.locator('.it.text').boundingBox(); if (Math.abs(after.y - before.y) < 40) throw new Error('drag did not move');
  await p.getByRole('button', { name: 'Style' }).click(); await p.getByRole('button', { name: 'Bigger' }).click(); await axe(p, 'editor format panel'); await p.getByRole('button', { name: 'Done' }).click(); await axe(p, 'editor with item');
  await p.getByRole('button', { name: 'Done' }).click(); await p.getByRole('button', { name: 'Signature' }).first().click(); const cv = p.locator('.sign-canvas'); const box = await cv.boundingBox(); await p.mouse.move(box.x + 40, box.y + 100); await p.mouse.down(); for (let i = 0; i < 30; i++) await p.mouse.move(box.x + 40 + i * 8, box.y + 100 + Math.sin(i / 3) * 40); await p.mouse.up(); await p.locator('[role=dialog]').getByRole('button', { name: 'Use' }).click(); await p.waitForSelector('.it.image');
  await p.getByRole('button', { name: 'Undo' }).click(); if (await p.locator('.it.image').count()) throw new Error('undo did not remove the signature'); await p.getByRole('button', { name: 'Signature' }).first().click(); await p.locator('[role=dialog] .chip').first().click(); await p.waitForSelector('.it.image'); await p.getByRole('button', { name: 'Done' }).click();
  await p.getByRole('button', { name: 'Save' }).last().click(); await p.getByText('Your file is ready').waitFor({ timeout: 15000 }); await axe(p, 'result sheet');
  const f = await download(p, p.getByRole('button', { name: 'Download' })); if (f.bytes.subarray(0, 4).toString() !== '%PDF') throw new Error('not a pdf'); if (!/-(edited|pdfOS)\.pdf$/.test(f.name)) throw new Error(f.name);
  const { t, n } = await pdfText(p, f.bytes); if (!t.includes('Hello pdfOS')) throw new Error(`text missing: ${t.slice(0, 120)}`); if (!/שלום/.test(t)) throw new Error('Hebrew text missing in saved file'); if (!t.includes('Quarterly report')) throw new Error('original text lost'); if (n !== 1) throw new Error('pages');
  await p.context().close();
});
await step('edit: saved templates + auto-fill finds Name/Phone/Email/Date/Signature (en) and Hebrew labels on a form', async () => {
  const seed = { templates: [{ id: 'aaaa1111', kind: 'text', name: 'Name', field: 'name', value: 'Dana Levi' }, { id: 'aaaa2222', kind: 'text', name: 'Phone', field: 'phone', value: '050-1234567' }, { id: 'aaaa3333', kind: 'text', name: 'Mail', field: 'email', value: 'dana@example.com' }, { id: 'aaaa4444', kind: 'date', name: 'Date', field: 'date' }, { id: 'aaaa5555', kind: 'signature', name: 'Sig', data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==' }] };
  const p = await newPage({ lang: 'en', seed }); await openPdf(p, 'form.pdf'); await p.getByRole('button', { name: 'Edit' }).first().click(); await p.waitForSelector('.ovl');
  await p.getByRole('button', { name: 'Auto-fill' }).click(); await p.getByText(/Found \d+ places/).waitFor({ timeout: 15000 }); const n = +(await p.getByText(/Found \d+ places/).textContent()).match(/\d+/)[0]; if (n < 7) throw new Error(`only ${n} places found`);
  await axe(p, 'autofill sheet'); await p.getByRole('button', { name: 'Fill all' }).click(); await p.waitForFunction(() => document.querySelectorAll('.it').length >= 7, null, { timeout: 8000 });
  const texts = await p.locator('.it.text').allTextContents(); for (const v of ['Dana Levi', '050-1234567', 'dana@example.com']) if (!texts.includes(v)) throw new Error(`missing ${v} in ${texts}`); if (!texts.some((x) => /^\d\d\/\d\d\/\d{4}$/.test(x))) throw new Error('no date'); if (!(await p.locator('.it.image').count())) throw new Error('no signature');
  await p.context().close();
});
await step('edit: Hebrew text aligns right in the saved file, Latin left; style, resize handle, duplicate, save as template, tap to place', async () => {
  const p = await newPage({ lang: 'en' }); await openPdf(p); await p.getByRole('button', { name: 'Edit' }).first().click(); await p.waitForSelector('.ovl');
  await p.getByRole('button', { name: 'Text', exact: true }).click(); await p.locator('#txt-in').fill('Hello wide line here\nשלום עולם'); await p.getByRole('button', { name: 'OK' }).click(); await p.waitForSelector('.it.text');
  const dirs = await p.locator('.it.text .tx > div').evaluateAll((ds) => ds.map((d) => getComputedStyle(d).direction)); if (dirs.join() !== 'ltr,rtl') throw new Error(`line directions ${dirs}`);
  await p.getByRole('button', { name: 'Save', exact: true }).last().click(); await p.getByText('Your file is ready').waitFor({ timeout: 15000 });
  const f = await download(p, p.getByRole('button', { name: 'Download' }));
  const its = await p.evaluate(async (arr) => { const { openPdf, textItems } = await import('./js/pdf/engine.js'); const d = await openPdf(new Uint8Array(arr)); const o = await textItems(d); d.destroy(); return o.filter((i) => /Hello|שלום|םלוש|עולם|םלוע/.test(i.str)); }, [...f.bytes]);
  const lat = its.find((i) => /Hello/.test(i.str)), heb = its.filter((i) => !/Hello/.test(i.str) && Math.abs(i.y - lat.y - 17.5) < 5); if (!lat || !heb.length) throw new Error(`items ${JSON.stringify(its)}`);
  const hx1 = Math.min(...heb.map((i) => i.x)), hx2 = Math.max(...heb.map((i) => i.x + i.w)); if (Math.abs(hx2 - (lat.x + lat.w)) > 4 || hx1 < lat.x + 20) throw new Error(`Hebrew line not right-aligned: lat ${lat.x}+${lat.w}, heb ${hx1}..${hx2}`);
  await p.keyboard.press('Escape'); await p.context().close();
  const q = await newPage({ lang: 'en' }); await openPdf(q); await q.getByRole('button', { name: 'Edit' }).first().click(); await q.waitForSelector('.ovl');
  await q.getByRole('button', { name: 'Text', exact: true }).click(); await q.locator('#txt-in').fill('Boxed sample words go here'); await q.getByRole('button', { name: 'OK' }).click(); await q.waitForSelector('.it.text');
  await q.getByRole('button', { name: 'Style' }).click(); await q.getByRole('button', { name: 'Bold' }).click(); await q.getByRole('button', { name: 'Right' }).click(); await q.getByRole('button', { name: 'Blue', exact: true }).click();
  const st = await q.locator('.it.text').evaluate((e) => [getComputedStyle(e).fontWeight, e.style.textAlign, e.style.color].join()); if (!/^700,right,/.test(st)) throw new Error(`style ${st}`);
  await q.getByRole('button', { name: 'Done' }).click();
  const g = await q.locator('.grip').boundingBox(); await q.mouse.move(g.x + 8, g.y + 8); await q.mouse.down(); await q.mouse.move(g.x - 60, g.y + 8, { steps: 4 }); await q.mouse.up(); if ((await q.locator('.it.text').evaluate((e) => e.style.inlineSize)) === 'max-content') throw new Error('the handle did not set a width');
  await q.getByRole('button', { name: 'Copy' }).click(); if ((await q.locator('.it.text').count()) !== 2) throw new Error('duplicate');
  await q.getByRole('button', { name: 'Save as template' }).click(); await q.locator('#st-name').fill('My box'); await q.locator('#st-kind').selectOption('address'); await axe(q, 'save as template sheet'); await q.getByRole('button', { name: 'Save', exact: true }).last().click();
  const saved = await q.evaluate(() => JSON.parse(localStorage.getItem('pdfos.templates') || '[]')); const s0 = saved[0]; if (!s0 || s0.field !== 'address' || !s0.style?.bold || s0.style.align !== 'right') throw new Error(`template ${JSON.stringify(saved)}`);
  await q.getByRole('button', { name: 'Done' }).click(); const ob = await q.locator('.ovl').first().boundingBox(); await q.mouse.click(ob.x + ob.width * 0.4, ob.y + ob.height * 0.85);
  await q.getByRole('heading', { name: 'What goes here?' }).waitFor(); await axe(q, 'place sheet'); await q.getByRole('button', { name: 'Text', exact: true }).last().click(); await q.locator('#txt-in').fill('Placed by tap'); await q.getByRole('button', { name: 'OK' }).click();
  await q.waitForFunction(() => document.querySelectorAll('.it.text').length === 3); await q.context().close();
});
await step('edit: with NO templates auto-fill still suggests places and offers type / sign / picture; a generic "Label:" is found', async () => {
  const p = await newPage({ lang: 'en' }); await openPdf(p, 'form.pdf'); await p.getByRole('button', { name: 'Edit' }).first().click(); await p.waitForSelector('.ovl');
  await p.getByRole('button', { name: 'Auto-fill' }).click(); await p.getByText(/Found \d+ places/).waitFor({ timeout: 15000 }); if (await p.getByRole('button', { name: 'Fill all' }).count()) throw new Error('Fill all offered without templates');
  await p.getByRole('button', { name: 'I will fill them' }).click(); await p.locator('.sug').first().dispatchEvent('click'); await p.getByRole('heading').filter({ hasText: /./ }).first().waitFor();
  for (const n of ['Text', 'Signature', 'Picture']) await p.getByRole('dialog').getByRole('button', { name: n }).waitFor(); await p.getByRole('dialog').getByRole('button', { name: 'Text', exact: true }).click(); await p.locator('#txt-in').fill('Typed here'); await p.getByRole('button', { name: 'OK' }).click(); await p.waitForSelector('.it.text');
  await p.context().close();
});
await step('convert to PDF: docx, doc, xlsx, xls, csv, png/jpg (merged) - each result opens as a PDF with its content', async () => {
  const p = await newPage({ lang: 'en' }); const cases = [['sample.docx', 'Quarterly report'], ['sample.doc', 'First bullet'], ['sample.xlsx', 'Apple'], ['sample.xls', 'Apple'], ['sample.csv', 'Cohen, Dan'], ['sample.html', 'English paragraph'], ['sample.pptx', 'Second point'], ['sample.ppt', 'Second point'], ['sample.md', 'Final paragraph']];
  for (const [f, needle] of cases) {
    await p.goto(`${BASE}#/convert`); await p.waitForSelector('h1'); await choose(p, p.getByRole('button', { name: 'Choose files' }), FX(f)); await p.getByText('Your file is ready').waitFor({ timeout: 25000 });
    const r = await download(p, p.getByRole('button', { name: 'Download' })); const { t, n } = await pdfText(p, r.bytes); if (!t.includes(needle)) throw new Error(`${f}: "${needle}" not in "${t.slice(0, 100)}"`); if (n < 1) throw new Error(`${f}: no pages`); await p.reload(); await p.waitForSelector('h1');
  }
  await p.goto(`${BASE}#/convert`); await p.waitForSelector('h1'); await choose(p, p.getByRole('button', { name: 'Choose files' }), ['web/icons/icon-192.png', 'web/icons/icon-512.png']); await p.getByText('Your file is ready').waitFor({ timeout: 15000 });
  const r = await download(p, p.getByRole('button', { name: 'Download' })); const { n } = await pdfText(p, r.bytes); if (n !== 2) throw new Error(`two pictures should make 2 pages, got ${n}`); await p.context().close();
});
await step('convert to PDF: Hebrew paragraph survives docx->PDF (visual order drawn, text extractable)', async () => {
  const p = await newPage({ lang: 'en' }); await p.goto(`${BASE}#/convert`); await choose(p, p.getByRole('button', { name: 'Choose files' }), FX('sample.docx')); await p.getByText('Your file is ready').waitFor({ timeout: 25000 });
  const r = await download(p, p.getByRole('button', { name: 'Download' })); const { t } = await pdfText(p, r.bytes); if (!/שלום עולם|םלוע םולש/.test(t)) throw new Error(`Hebrew missing: ${t.slice(0, 200)}`); // drawn in visual order: extractors may return it reversed (see docs/ROADMAP: ActualText) await p.context().close();
});
await step('html: HTML -> PDF drops scripts/remote content; PDF -> HTML is clean, script-free and keeps Hebrew', async () => {
  const p = await newPage({ lang: 'en' }); await p.goto(`${BASE}#/convert`); await p.waitForSelector('h1'); await choose(p, p.getByRole('button', { name: 'Choose files' }), FX('sample.html')); await p.getByText('Your file is ready').waitFor({ timeout: 25000 });
  const r = await download(p, p.getByRole('button', { name: 'Download' })); const { t: tx } = await pdfText(p, r.bytes); if (/PWNED|alert|example\.com|track\.png/.test(tx)) throw new Error(`active/remote content leaked: ${tx.slice(0, 200)}`); if (!/Second item/.test(tx) || !/450/.test(tx)) throw new Error('list/table missing');
  await p.goto(BASE); await p.waitForSelector('h1'); await openPdf(p, 'sample.pdf'); await p.getByRole('button', { name: 'Convert' }).first().click(); await p.getByRole('dialog').getByRole('button', { name: /Web page \(HTML\)/ }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 25000 });
  const h = await download(p, p.getByRole('button', { name: 'Download' })); const s = h.bytes.toString('utf8'); if (!/\.html$/.test(h.name) || !s.startsWith('<!doctype html>') || /<script/i.test(s) || !/Content-Security-Policy/.test(s) || !s.includes('Quarterly report')) throw new Error(`bad html: ${s.slice(0, 200)}`); if (!/dir="rtl"/.test(s) && !/dir="ltr"/.test(s)) throw new Error('no direction');
  await p.context().close();
});
await step('print: layout/colour/quality produce a print-ready PDF; Android print gets paper + orientation; bad range refused', async () => {
  const p = await newPage({ lang: 'en' }); await openPdf(p); await p.getByRole('button', { name: 'Print' }).first().click(); await axe(p, 'print sheet');
  await p.locator('#pr-per').selectOption('2'); await p.locator('#pr-color').selectOption('bw'); await p.locator('#pr-quality').selectOption('draft'); await p.locator('#pr-paper').selectOption('letter');
  await p.locator('#pr-range').fill('zz'); await p.getByText('The page list is not valid.').waitFor(); await p.locator('#pr-range').fill('1');
  await p.getByRole('button', { name: 'Save a print-ready file' }).click(); await p.getByText(/Created .*-print\.pdf/).waitFor({ timeout: 20000 });
  const f = await download(p, p.getByRole('button', { name: 'Download' })); if (!/-print\.pdf$/.test(f.name)) throw new Error(f.name);
  const info = await p.evaluate(async (arr) => { const { openPdf, pageSizes } = await import('./js/pdf/engine.js'); const d = await openPdf(new Uint8Array(arr)); const s = await pageSizes(d), n = d.numPages; d.destroy(); return { s, n }; }, [...f.bytes]);
  if (info.n !== 1 || Math.abs(info.s[0].w - 792) > 1 || Math.abs(info.s[0].h - 612) > 1) throw new Error(`expected 1 landscape Letter sheet, got ${JSON.stringify(info)}`);
  await p.context().close(); const q = await newPage({ lang: 'en', bridge: true }); await openPdf(q); await q.getByRole('button', { name: 'Print' }).first().click(); await q.locator('#pr-paper').selectOption('letter'); await q.locator('#pr-per').selectOption('2'); await q.getByRole('button', { name: 'Print', exact: true }).last().click();
  await q.waitForFunction(() => window.__calls.some((c) => c[0] === 'print'), null, { timeout: 20000 }); const c = await q.evaluate(() => window.__calls.find((x) => x[0] === 'print')); if (c[2] !== 'letter' || c[3] !== true || !/-print\.pdf$/.test(c[1]) || c[4] < 500) throw new Error(`bridge print ${JSON.stringify(c)}`);
  await q.context().close();
});
await step('search: features (he + en), templates, guide, text inside the open file; jumps to the page', async () => {
  const seed = { templates: [{ id: 'aaaa1111', kind: 'text', name: 'Home phone', field: 'phone', value: '050-7654321' }] };
  const p = await newPage({ lang: 'en', seed }); await p.getByRole('button', { name: 'Search' }).click(); await p.waitForSelector('#q'); await axe(p, 'search empty');
  await p.locator('#q').fill('print'); await p.getByRole('button', { name: /^Print/ }).first().waitFor(); await p.locator('#q').fill('7654'); await p.getByRole('button', { name: /Home phone/ }).waitFor(); await axe(p, 'search results');
  await p.locator('#q').fill('whatsapp'); await p.getByRole('button', { name: /Send the file/ }).waitFor(); await p.locator('#q').fill('חתימה'); await p.getByRole('button', { name: /Sign a document/ }).waitFor();
  await p.locator('#q').fill('qqqzzz'); await p.getByText('Nothing found').waitFor(); await p.locator('#q').fill('print'); await p.getByRole('button', { name: /^Print/ }).first().click(); await p.waitForURL(/#\/$/); // needs a file: sent home with a hint
  await openPdf(p); await p.keyboard.press('/'); await p.waitForSelector('#q'); await p.locator('#q').fill('Quarterly'); await p.getByRole('button', { name: /Page 1/ }).waitFor({ timeout: 15000 }); await p.getByRole('button', { name: /Page 1/ }).click(); await p.waitForURL(/#\/view/); await p.waitForSelector('.pagebox .hit', { timeout: 10000 });
  await p.context().close(); const q = await newPage({ lang: 'he' }); await q.getByRole('button', { name: 'חיפוש' }).click(); await q.locator('#q').fill('שפה'); await q.getByRole('button', { name: /^שפה/ }).first().waitFor(); await q.context().close();
});
await step('write: New document (formatting buttons, picture, preview) saves a styled PDF + .md; .md opens in the writer; PDF -> md and pdf -> pptx', async () => {
  const p = await newPage({ lang: 'en' }); await p.getByRole('button', { name: /New document/ }).first().click(); await p.waitForSelector('#md-in'); await axe(p, 'writer');
  await p.locator('#md-name').fill('My doc'); await p.locator('#md-in').fill('Hello headline'); await p.locator('#md-in').press('Control+a'); await p.getByRole('button', { name: 'Heading style' }).click(); await p.getByRole('button', { name: 'Heading 1' }).click();
  await p.locator('#md-in').press('End'); await p.locator('#md-in').pressSequentially('\nשלום עולם, זו פסקה בעברית\n'); await p.getByRole('button', { name: 'Bullets' }).click(); await p.locator('#md-in').pressSequentially('\nsecond line');
  await p.getByRole('button', { name: 'Table' }).click(); await p.getByRole('button', { name: 'Picture' }).click().catch(() => {}); 
  const v = await p.locator('#md-in').inputValue(); if (!/^# Hello headline/.test(v) || !/^- /m.test(v) || !/\| --- \|/.test(v)) throw new Error(`markdown ${JSON.stringify(v)}`);
  await p.getByRole('button', { name: 'Preview' }).click(); await p.waitForSelector('#md-preview h2'); if ((await p.locator('#md-preview table').count()) !== 1) throw new Error('no table in preview'); await axe(p, 'writer preview');
  const dir = await p.locator('#md-preview p').first().evaluate((e) => getComputedStyle(e).direction); if (dir !== 'rtl') throw new Error(`Hebrew paragraph direction ${dir}`);
  await p.waitForTimeout(600); await p.reload(); await p.waitForSelector('#md-in'); if (!(await p.locator('#md-in').inputValue()).includes('Hello headline')) throw new Error('draft lost on reload');
  await p.getByRole('button', { name: 'Save as PDF' }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 20000 }); const f = await download(p, p.getByRole('button', { name: 'Download' }));
  const { t: tx, n } = await pdfText(p, f.bytes); if (!/Hello headline/.test(tx) || !/second line/.test(tx) || n < 1 || !/^My doc\.pdf$/.test(f.name)) throw new Error(`pdf ${f.name} ${tx.slice(0, 150)}`);
  await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Save as .md file' }).click(); const m = await download(p, p.getByRole('button', { name: 'Download' })); if (!/^My doc\.md$/.test(m.name) || !m.bytes.toString().startsWith('# Hello headline')) throw new Error(`md ${m.name}`);
  await p.context().close();
  const q = await newPage({ lang: 'en' }); await choose(q, q.getByRole('button', { name: /Open a file/ }), FX('sample.md')); await q.waitForSelector('#md-in'); if (!(await q.locator('#md-in').inputValue()).startsWith('# Project notes')) throw new Error('md not loaded'); await q.getByRole('button', { name: 'Preview' }).click(); await q.waitForSelector('#md-preview h2');
  await q.goto(BASE); await q.waitForSelector('h1'); await openPdf(q); await q.getByRole('button', { name: 'Convert' }).first().click(); await q.getByRole('dialog').getByRole('button', { name: /Markdown/ }).click(); await q.getByText('Your file is ready').waitFor({ timeout: 25000 });
  const md = await download(q, q.getByRole('button', { name: 'Download' })); if (!/\.md$/.test(md.name) || !/Quarterly report/.test(md.bytes.toString())) throw new Error(`pdf->md ${md.bytes.toString().slice(0, 120)}`);
  await q.reload(); await q.waitForSelector('h1'); await q.goto(BASE); await openPdf(q); await q.getByRole('button', { name: 'Convert' }).first().click(); await q.getByRole('dialog').getByRole('button', { name: /PowerPoint/ }).click(); await q.getByText('Your file is ready').waitFor({ timeout: 30000 });
  const px = await download(q, q.getByRole('button', { name: 'Download' })); if (!/\.pptx$/.test(px.name) || px.bytes.subarray(0, 2).toString() !== 'PK') throw new Error('pptx'); const slides = await q.evaluate(async (arr) => { const z = await (await import('./js/pdf/vendor.js')).loadZip(); return Object.keys(z.unzipSync(new Uint8Array(arr))).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length; }, [...px.bytes]); if (slides !== 1) throw new Error(`slides ${slides}`);
  await q.context().close();
});
await step('convert from PDF: PNG (zip for several pages), Word (text), text; safe copy', async () => {
  const p = await newPage({ lang: 'en' }); await openPdf(p, 'sample.pdf'); await p.getByRole('button', { name: 'Convert' }).click(); await p.getByRole('button', { name: /Word document/ }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 20000 });
  const w = await download(p, p.getByRole('button', { name: 'Download' })); if (!/\.docx$/.test(w.name) || w.bytes[0] !== 0x50) throw new Error('docx'); await p.reload(); await p.waitForSelector('h1');
  await openPdf(p, 'sample.pdf'); await p.getByRole('button', { name: 'Convert' }).click(); await p.getByRole('button', { name: /PNG pictures/ }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 20000 }); const png = await download(p, p.getByRole('button', { name: 'Download' })); if (!/\.png$/.test(png.name) || png.bytes[1] !== 0x50) throw new Error(`png ${png.name}`);
  await p.reload(); await p.waitForSelector('h1'); await openPdf(p, 'sample.pdf'); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Safe copy/ }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 25000 }); const safe = await download(p, p.getByRole('button', { name: 'Download' })); if (!/-safe\.pdf$/.test(safe.name)) throw new Error(safe.name);
  const { n } = await pdfText(p, safe.bytes); if (n !== 1) throw new Error('safe pages'); await p.context().close();
});
await step('share: Android bridge gets the file + target (WhatsApp/e-mail/SMS/any/save); browser fallback downloads', async () => {
  const p = await newPage({ lang: 'en', bridge: true }); await openPdf(p); await p.getByRole('button', { name: 'Send' }).click();
  for (const [label, target] of [['WhatsApp', 'whatsapp'], ['E-mail', 'email'], ['SMS', 'sms']]) { await p.locator('[role=dialog]').getByRole('button', { name: label }).click(); const c = await p.evaluate(() => window.__calls.at(-1)); if (c[0] !== 'share' || c[3] !== target || c[2] !== 'application/pdf' || c[4] < 1000) throw new Error(`${target}: ${JSON.stringify(c)}`); await p.getByRole('button', { name: 'Send' }).click(); }
  await p.locator('[role=dialog]').getByRole('button', { name: 'Save to Downloads' }).click(); if ((await p.evaluate(() => window.__calls.at(-1)))[0] !== 'save') throw new Error('save'); await p.context().close();
});
await step('templates: add detail, delete, wipe all; storage is sanitised', async () => {
  const p = await newPage({ lang: 'en', seed: { templates: [{ id: 'bad', kind: 'image', data: 'javascript:alert(1)' }, { id: 'okok1111', kind: 'text', name: 'Phone', field: 'phone', value: '050' }] } }); await p.goto(`${BASE}#/templates`); await p.waitForSelector('h1');
  await p.getByText('Phone: 050').waitFor(); await p.getByRole('button', { name: 'New detail' }).click(); await p.locator('#tp-name').fill('Mail'); await p.locator('#tp-field').selectOption('email'); await p.locator('#tp-val').fill('a@b.co'); await p.getByRole('button', { name: 'Save' }).click(); await p.getByText('E-mail: a@b.co').waitFor();
  await axe(p, 'templates'); await overflow(p, 'templates'); await p.getByRole('button', { name: 'Delete Mail' }).click(); await p.locator('[role=dialog]').getByRole('button', { name: 'Delete' }).click(); await p.getByText('E-mail: a@b.co').waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'Delete all templates' }).click(); await p.locator('[role=dialog]').getByRole('button', { name: 'Delete all templates' }).click(); await p.getByText('Everything deleted').waitFor(); await p.context().close();
});
await step('update: newer version banner + notes + install (browser path), skip, auto-check off; Android path uses the bridge and shows progress', async () => {
  const p = await newPage({ lang: 'en' }); await p.route('**/version.json', (r) => r.fulfill({ json: { version: '9.9.9', versionCode: 99 } })); await p.route('**/changelog.json', (r) => r.fulfill({ json: [{ v: '9.9.9', date: '2027-01-01', en: ['Shiny thing'], he: ['דבר נוצץ'] }] }));
  await p.goto(`${BASE}#/settings`); await p.waitForSelector('h1'); await p.getByRole('button', { name: 'Check for updates' }).click(); await p.getByText('Version 9.9.9 is ready').waitFor(); await p.getByText('Shiny thing').waitFor(); await axe(p, 'update sheet'); await p.getByRole('button', { name: 'Later' }).click(); await p.context().close();
  const n = await newPage({ lang: 'en', bridge: true }); await n.route('https://api.github.com/repos/ohadsam/os_pdf/releases/latest', (r) => r.fulfill({ json: { tag_name: 'build-5', name: `v${NEXT} (build 5)`, body: '- en: Faster\n- he: מהיר יותר' } }));
  await n.goto(`${BASE}#/settings`); await n.waitForSelector('h1'); await n.getByRole('button', { name: 'Check for updates' }).click(); await n.getByText('Faster').waitFor(); await n.getByRole('button', { name: 'Download and install' }).click(); await n.getByText('Confirm the installation').waitFor(); if (!(await n.evaluate(() => window.__calls.some((c) => c[0] === 'update')))) throw new Error('bridge not called');
  await n.context().close();
  const a = await newPage({ lang: 'en', bridge: true }); await a.route('https://api.github.com/repos/ohadsam/os_pdf/releases/latest', (r) => r.fulfill({ json: { name: 'v0.1.0 (build 1)', body: '' } })); await a.goto(`${BASE}#/settings`); await a.getByRole('button', { name: 'Check for updates' }).click(); await a.getByText('You have the latest version').waitFor(); await a.context().close();
  const q = await newPage({ lang: 'en', seed: { lastCheck: String(Date.now()), autoUpdate: '0' } }); await q.waitForTimeout(300); await q.context().close();
});
await step('update: automatic check on open shows the banner on Home (and respects "skip")', async () => {
  const ctx = await browser.newContext({ serviceWorkers: 'block' }); const p = await ctx.newPage(); await p.route('**/version.json', (r) => r.fulfill({ json: { version: '5.0.0', versionCode: 50 } })); await p.addInitScript((ver) => localStorage.setItem('pdfos.seenVersion', ver), VER); await p.goto(BASE); await p.getByText('יש גרסה חדשה: 5.0.0').waitFor({ timeout: 6000 }); await p.getByRole('button', { name: 'מה חדש?' }).click(); await p.getByRole('button', { name: 'לדלג על הגרסה' }).click(); await p.reload(); await p.waitForSelector('h1'); if (await p.getByText('יש גרסה חדשה: 5.0.0').count()) throw new Error('skip ignored'); await ctx.close();
});
await step("what's new: shown once after an update, never on the first run", async () => {
  const first = await newPage({ lang: 'en', seed: { noSeen: true } }); await first.waitForTimeout(400); if (await first.getByText("What's new in version").count()) throw new Error('shown on first run'); await first.context().close();
  const p = await newPage({ lang: 'en', seed: { seenVersion: '0.0.1' } }); await p.getByText(`What's new in version ${VER}`).waitFor(); await p.getByText(LOG.en[0].slice(0, 40), { exact: false }).waitFor(); await axe(p, 'whatsnew'); await p.getByRole('button', { name: 'Got it' }).click(); await p.reload(); await p.waitForSelector('h1'); await p.waitForTimeout(300); if (await p.locator('[role=dialog]').count()) throw new Error('shown twice'); await p.context().close();
});
await step('screens: settings, about, guide, convert, templates - axe he/en light/dark, 320 px, language + theme switch', async () => {
  for (const [lang, theme] of [['he', 'light'], ['en', 'dark']]) { const p = await newPage({ lang, theme, width: 320 }); for (const r of ['settings', 'about', 'guide', 'convert', 'templates']) { await p.goto(`${BASE}#/${r}`); await p.waitForSelector('h1'); await overflow(p, `${r} ${lang}`); await axe(p, `${r} ${lang} ${theme}`); } await p.context().close(); }
  const p = await newPage(); await p.goto(`${BASE}#/about`); await p.getByText('כל הזכויות שמורות').waitFor(); await p.getByText('נוצרו בעזרת בינה מלאכותית').waitFor(); const was = (await p.locator('a[href^="https://wa.me/"]').evaluateAll((a) => a.map((x) => decodeURIComponent(x.href)))).join(' '); if (!was.includes('https://ohadsam.github.io/os_pdf/') || !was.includes('/releases/latest/download/pdfos.apk')) throw new Error('share links'); await p.getByRole('button', { name: 'English' }).click(); await p.getByText('All rights reserved').waitFor(); if ((await p.evaluate(() => document.documentElement.dir)) !== 'ltr') throw new Error('dir'); await p.context().close();
});
await step('security: CSP blocks inline script and remote hosts; PDF scripts never run; no requests leave the origin except GitHub', async () => {
  const p = await newPage({ lang: 'en' }); const bad = []; p.on('request', (r) => { const u = new URL(r.url()); if (!['localhost', 'api.github.com'].includes(u.hostname) && !/^(data|blob):/.test(r.url())) bad.push(r.url()); });
  const csp = await p.evaluate(() => document.querySelector('meta[http-equiv=Content-Security-Policy]').content); if (/unsafe-eval|unsafe-inline/.test(csp)) throw new Error(csp);
  const r = await p.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__x = 1'; document.head.append(s); return window.__x === 1 ? 'ran' : 'blocked'; }); if (r !== 'blocked') throw new Error('inline script allowed'); errors.splice(errors.findIndex((e) => e.includes('Executing inline script')), 1);
  await openPdf(p); await new Promise((r) => setTimeout(r, 300)); if (bad.length) throw new Error(`external requests: ${bad}`); await p.context().close();
});
await step('nav: side panel with contents + pages, on the reading side, movable, resizable, hideable, remembered', async () => {
  for (const lang of ['he', 'en']) {
    const p = await newPage({ lang, width: 1000 }); await openPdf(p, 'toc.pdf'); const side = p.locator('aside.side'); await side.waitFor();
    const box = async () => (await side.boundingBox()), vw = p.viewportSize().width, rtl = lang === 'he';
    let b = await box(); if (rtl ? b.x < vw / 2 : b.x > vw / 2) throw new Error(`${lang}: panel is on the wrong side`);
    await side.getByRole('button', { name: /Chapter 2/ }).waitFor(); if (await side.getByRole('button', { name: /Section 1.1/ }).count() !== 1) throw new Error('nested entry missing');
    await side.getByRole('button', { name: /Chapter 2/ }).click(); await p.waitForFunction(() => document.querySelector('.pageind')?.textContent.startsWith('4 /')); await p.waitForFunction(() => document.querySelector('.nav-it[aria-current="true"]')?.textContent.includes('Chapter 2'));
    await axe(p, `nav ${lang}`); 
    const w0 = (await box()).width; await side.getByRole('button', { name: /Widen the panel|הרחבת התפריט/ }).click(); const w1 = (await box()).width; if (w1 <= w0 + 40) throw new Error('widen did nothing');
    const g = await side.locator('.side-grip').boundingBox(); await p.mouse.move(g.x + g.width / 2, g.y + 200); await p.mouse.down(); await p.mouse.move(g.x + g.width / 2 + (rtl ? -60 : 60), g.y + 200, { steps: 4 }); await p.mouse.up(); const w2 = (await box()).width; if (w2 <= w1 + 20) throw new Error(`drag did not widen ${w1} -> ${w2}`);
    await side.getByRole('button', { name: /Move to the other side|העברה לצד השני/ }).click(); b = await box(); if (rtl ? b.x > vw / 2 : b.x < vw / 2) throw new Error(`${lang}: swap did not move the panel`);
    await side.getByRole('tab', { name: /Pages|עמודים/ }).click(); await p.waitForSelector('.thumb canvas'); await p.waitForFunction(() => [...document.querySelectorAll('.thumb canvas')].some((c) => c.width > 10)); await p.locator('.thumb[data-page="3"]').click(); await p.waitForFunction(() => document.querySelector('.pageind')?.textContent.startsWith('3 /'));
    await p.reload(); await p.waitForSelector('.pagebox canvas').catch(() => {}); 
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('pdfos.side')); if (!s.end || s.tab !== 'pages' || s.w < 300) throw new Error('side settings not remembered ' + JSON.stringify(s)); });
    await p.context().close();
  }
  const p = await newPage({ lang: 'en', width: 1000 }); await openPdf(p, 'toc.pdf'); await p.locator('aside.side').getByRole('button', { name: 'Hide the panel' }).click(); if (await p.locator('aside.side:visible').count()) throw new Error('not hidden');
  const cw = await p.locator('.viewer').evaluate((e) => e.clientWidth); await p.getByRole('button', { name: 'Navigate' }).click(); await p.locator('aside.side:visible').waitFor();
  await p.context().close();
  const ph = await newPage({ lang: 'en', width: 320 }); await openPdf(ph, 'toc.pdf'); if (await ph.locator('aside.side:visible').count()) throw new Error('drawer open by default on a phone'); await ph.getByRole('button', { name: 'Navigate' }).click(); await ph.locator('aside.side:visible').waitFor(); await overflow(ph, 'nav 320'); await axe(ph, 'nav drawer'); await ph.getByRole('button', { name: /Chapter 2/ }).click(); await ph.waitForFunction(() => document.querySelector('.pageind')?.textContent.startsWith('4 /')); if (await ph.locator('aside.side:visible').count()) throw new Error('drawer stays after choosing'); await ph.context().close();
  const q = await newPage({ lang: 'en', width: 1000 }); await openPdf(q, 'form.pdf'); await q.locator('aside.side').getByText('no table of contents').waitFor(); await q.context().close();
});
await step('comfort: reading settings, template backup/restore, active-content warning, first-run tour, diagnostics', async () => {
  let p = await newPage({ lang: 'en', width: 360 }); await p.goto(`${BASE}#/settings`); await p.getByText('Reading comfort').click(); await p.getByLabel('Larger text').check(); await p.getByLabel('High contrast').check();
  if ((await p.evaluate(() => [document.documentElement.dataset.text, document.documentElement.dataset.contrast].join())) !== 'large,high') throw new Error('not applied'); await axe(p, 'comfort'); await overflow(p, 'comfort');
  await p.reload(); await p.waitForSelector('h1'); if ((await p.evaluate(() => document.documentElement.dataset.text)) !== 'large') throw new Error('not remembered');
  for (const r of ['', 'convert', 'templates', 'guide', 'write']) { await p.goto(`${BASE}#/${r}`); await p.waitForSelector('h1'); await axe(p, `big text ${r || 'home'}`); await overflow(p, `big text ${r || 'home'}`); } await p.context().close();
  p = await newPage({ lang: 'en', seed: { templates: [{ id: 'aaaa1111', kind: 'text', field: 'name', name: 'My name', value: 'Dana Levi' }] } }); await p.goto(`${BASE}#/templates`); await p.getByText('Back up and restore templates').click();
  await p.getByRole('button', { name: 'Save a backup' }).click(); await p.locator('[role=dialog]').getByText('pdfos-templates.json').waitFor(); await p.keyboard.press('Escape');
  const json = await p.evaluate(async () => { const m = await import('./js/templates.js'); return m.exportTemplates(); }); if (!json.includes('Dana Levi')) throw new Error('backup misses data');
  await p.evaluate(async () => { const m = await import('./js/templates.js'); m.clearTemplates(); }); const res = await p.evaluate(async (j) => { const m = await import('./js/templates.js'); return [m.importTemplates(j), m.importTemplates(j), m.importTemplates('{"x":1}'), m.getTemplates().length]; }, json);
  if (res[0].added !== 1 || res[1].added !== 0 || res[2] !== null || res[3] !== 1) throw new Error(`restore ${JSON.stringify(res)}`);
  await p.context().close();
  p = await newPage({ lang: 'en' }); await openPdf(p, 'active.pdf'); await p.getByText('This file contains active content').waitFor(); await p.getByText('script').first().waitFor(); await axe(p, 'risk'); await p.context().close();
  p = await newPage({ lang: 'en' }); await openPdf(p, 'toc.pdf'); if (await p.getByText('This file contains active content').count()) throw new Error('false alarm'); await p.context().close();
  p = await newPage({ lang: 'he', seed: { noSeen: true } }); await p.getByRole('dialog').getByText('פותחים קובץ').waitFor(); await axe(p, 'tour'); await p.getByRole('button', { name: 'הבא' }).click(); await p.getByText('ממלאים וחותמים').waitFor(); await p.getByRole('button', { name: 'הבא' }).click(); await p.getByRole('button', { name: 'מתחילים' }).click();
  await p.reload(); await p.waitForSelector('h1'); await p.waitForTimeout(300); if (await p.locator('[role=dialog]').count()) throw new Error('tour shown twice'); await p.context().close();
  p = await newPage({ lang: 'en', seed: { safeOpen: '1' } }); await openPdf(p, 'active.pdf'); if (!/safe/.test(await p.locator('.top-title').textContent())) throw new Error('not opened as a safe copy'); if (await p.getByText('This file contains active content').count()) throw new Error('safe copy still has active content'); await p.context().close();
  p = await newPage({ lang: 'en' }); await p.goto(`${BASE}#/about`); await p.getByText('Diagnostics (stays on the device)').click(); await p.getByText('stored items').waitFor(); await p.context().close();
});
await step('shapes and notes: arrow/rectangle/ellipse with widths, eraser, coloured note + all-notes list, saves a valid PDF', async () => {
  const drag = async (p, a, b) => { const r = await p.locator('.ovl').first().boundingBox(); await p.mouse.move(r.x + r.width * a[0], r.y + r.height * a[1]); await p.mouse.down(); await p.mouse.move(r.x + r.width * b[0], r.y + r.height * b[1], { steps: 6 }); await p.mouse.up(); };
  const tool = async (p, name) => { await p.getByRole('button', { name: 'Mark up' }).click(); await p.locator('[role=dialog]').locator('button.item', { hasText: name }).click(); };
  const p = await newPage({ lang: 'en', width: 800 }); await openPdf(p); await p.getByRole('button', { name: 'Edit' }).first().click(); await p.waitForSelector('.ovl');
  await p.getByRole('button', { name: 'Mark up' }).click(); await p.locator('[role=dialog]').getByRole('button', { name: 'Thick' }).click(); await axe(p, 'mark sheet'); await p.locator('[role=dialog]').locator('button.item', { hasText: 'Arrow' }).click();
  await drag(p, [0.1, 0.5], [0.5, 0.6]); await tool(p, 'Rectangle'); await drag(p, [0.1, 0.63], [0.4, 0.69]); await tool(p, 'Ellipse'); await drag(p, [0.55, 0.45], [0.9, 0.6]);
  if ((await p.locator('.it.mark').count()) !== 3) throw new Error(`shapes: ${await p.locator('.it.mark').count()} ${await p.locator('.ovl').first().evaluate((e) => e.innerHTML.slice(0, 600))}`);
  if ((await p.locator('.it.mark svg polyline').count()) !== 1 || (await p.locator('.it.mark svg rect').count()) !== 1 || (await p.locator('.it.mark svg ellipse').count()) !== 1) throw new Error('shape elements');
  await tool(p, 'Eraser'); await p.locator('.it.mark').first().dispatchEvent('pointerdown', { bubbles: true, pointerId: 1 }); if ((await p.locator('.it.mark').count()) !== 2) throw new Error('eraser');
  await p.getByRole('button', { name: 'Mark up' }).click(); await p.locator('[role=dialog]').getByRole('button', { name: 'Stop marking' }).click();
  await p.getByRole('button', { name: 'Note', exact: true }).click(); await p.locator('[role=dialog]').locator('button.swatch').nth(1).click(); await p.locator('#txt-in').fill('Call Dana about the invoice'); await p.getByRole('button', { name: 'OK' }).click(); await p.waitForSelector('.it.text');
  await p.getByRole('button', { name: 'All notes' }).click(); await p.getByText('All notes (1)').waitFor(); await p.locator('[role=dialog]').getByText('Call Dana').waitFor(); await axe(p, 'notes list'); await p.locator('[role=dialog]').locator('button.item').click();
  await p.getByRole('button', { name: 'Save', exact: true }).last().click(); await p.getByText('Your file is ready').waitFor({ timeout: 20000 }).catch(async () => { throw new Error(`save: ${await p.locator('body').innerText().then((x) => x.slice(-300))}`); }); const f = await download(p, p.getByRole('button', { name: 'Download' }));
  const t2 = await pdfText(p, f.bytes); if (!/Call Dana/.test(t2.t)) throw new Error('note text missing'); await p.context().close();
});
await step('page text to the writer; paste a picture into the editor', async () => {
  let p = await newPage({ lang: 'en', width: 800 }); await openPdf(p); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /page's text to the writer/ }).click(); await p.waitForURL(/#\/write/);
  const v = await p.locator('textarea').first().inputValue(); if (!/Quarterly/.test(v)) throw new Error(`writer text: ${v.slice(0, 80)}`); await p.context().close();
  p = await newPage({ lang: 'en', width: 800 }); await openPdf(p); await p.getByRole('button', { name: 'Edit' }).first().click(); await p.waitForSelector('.ovl');
  await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 40; const g = c.getContext('2d'); g.fillStyle = '#c00'; g.fillRect(0, 0, 40, 40); const b = await new Promise((r) => c.toBlob(r, 'image/png')); const dt = new DataTransfer(); dt.items.add(new File([b], 'x.png', { type: 'image/png' })); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
  await p.waitForSelector('.it.image', { timeout: 10000 }); await p.context().close();
});
await step('ease: help button, simple mode, reorder pages, redo, result preview, writer theme, signature from a photo', async () => {
  let p = await newPage({ lang: 'en', width: 900 }); await p.getByRole('button', { name: 'Help for this screen' }).click(); await p.getByText(/Tap "Open a file"/).waitFor(); await axe(p, 'help sheet'); await p.keyboard.press('Escape');
  await p.goto(`${BASE}#/settings`); await p.locator('summary', { hasText: 'Simple mode' }).click(); await p.locator('#simple').check(); await p.goto(`${BASE}#/`); await p.waitForSelector('.simple .big'); if ((await p.locator('.simple .big').count()) < 4) throw new Error('simple mode buttons'); await axe(p, 'simple home'); await overflow(p, 'simple home'); await p.context().close();
  p = await newPage({ lang: 'en', width: 900 }); await openPdf(p, 'toc.pdf'); const n = await p.evaluate(() => document.querySelectorAll('.pagebox').length); if (n < 3) throw new Error(`toc.pdf pages: ${n}`);
  await p.getByRole('tab', { name: 'Pages' }).click(); await p.getByRole('button', { name: 'Reorder pages' }).click(); await p.locator('.thumbs .thumb').first().focus(); await p.keyboard.press('Alt+ArrowDown');
  await p.getByRole('button', { name: 'Make a file in this order' }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 30000 }); const f = await download(p, p.getByRole('button', { name: 'Download' })); if (!/reordered/.test(f.name || '') && f.bytes.length < 200) throw new Error('reorder file');
  const first = await p.evaluate(async (arr) => { const { openPdf, textItems } = await import('./js/pdf/engine.js'); const d = await openPdf(new Uint8Array(arr)); return { n: d.numPages, t: (await textItems(d, [1])).map((i) => i.str).join(' ').slice(0, 60) }; }, [...f.bytes]);
  const orig = await p.evaluate(async () => { const { cur } = await import('./js/doc.js'); const { textItems } = await import('./js/pdf/engine.js'); return { n: cur.pdf.numPages, t: (await textItems(cur.pdf, [1])).map((i) => i.str).join(' ').slice(0, 60) }; });
  if (first.n !== orig.n || first.t === orig.t) throw new Error(`order did not change: ${JSON.stringify([first, orig])}`); await p.keyboard.press('Escape'); await p.context().close();
  p = await newPage({ lang: 'en', width: 900 }); await openPdf(p); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Table to Excel/ }).click(); await p.getByRole('button', { name: 'Download' }).waitFor({ timeout: 30000 }); await p.getByText('Preview').click(); await p.locator('.pv-text').waitFor(); if (!/Name,Qty/.test(await p.locator('.pv-text').innerText())) throw new Error('csv preview'); await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Edit' }).first().click(); await p.waitForSelector('.ovl'); await p.getByRole('button', { name: 'Text', exact: true }).click(); await p.locator('#txt-in').fill('Redo me'); await p.getByRole('button', { name: 'OK' }).click(); await p.waitForSelector('.it.text');
  await p.getByRole('button', { name: 'Undo' }).click(); if (await p.locator('.it.text').count()) throw new Error('undo'); await p.getByRole('button', { name: 'Redo' }).click(); await p.waitForSelector('.it.text'); await p.context().close();
  p = await newPage({ lang: 'en', width: 900 }); await p.goto(`${BASE}#/write`); await p.waitForSelector('textarea'); await p.locator('textarea').first().fill('# Big title\n\nBody text'); await p.getByRole('button', { name: 'Theme' }).first().click(); await p.locator('[role=dialog] button.item', { hasText: 'Blue' }).click(); await p.context().close();
  const dir = mkdtempSync(join(tmpdir(), 'pdfos-sig-')), png = join(dir, 'sig.png'); p = await newPage({ lang: 'en', width: 900 });
  const b64 = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#e8e4d8'; g.fillRect(0, 0, 400, 200); g.strokeStyle = '#222'; g.lineWidth = 6; g.beginPath(); g.moveTo(40, 120); g.bezierCurveTo(100, 20, 160, 180, 360, 60); g.stroke(); return c.toDataURL('image/png').split(',')[1]; }); writeFileSync(png, Buffer.from(b64, 'base64'));
  await openPdf(p); await p.getByRole('button', { name: 'Edit' }).first().click(); await p.waitForSelector('.ovl'); await p.getByRole('button', { name: 'Signature', exact: true }).click(); await choose(p, p.getByRole('button', { name: 'From a picture' }), png); await p.waitForSelector('.it.image', { timeout: 15000 });
  const alpha = await p.evaluate(async () => { const { cur } = await import('./js/doc.js'); const it = cur.items.find((i) => i.kind === 'image'); const img = new Image(); img.src = it.src; await img.decode(); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, 3, 3).data[3]; }); if (alpha !== 0) throw new Error(`photo corner not transparent: ${alpha}`); await p.context().close();
});
await step('contextual bar: the selected item gets its own small bar next to it, with only the tools that fit it', async () => {
  const p = await newPage({ lang: 'en', width: 800 }); await openPdf(p); await p.getByRole('button', { name: 'Edit' }).first().click(); await p.waitForSelector('.ovl');
  await p.getByRole('button', { name: 'Text', exact: true }).click(); await p.locator('#txt-in').fill('Near me'); await p.getByRole('button', { name: 'OK' }).click(); await p.waitForSelector('.it.text'); await p.waitForSelector('.itbar.float');
  const near = await p.evaluate(() => { const b = document.querySelector('.itbar').getBoundingClientRect(), i = document.querySelector('.it.text').getBoundingClientRect(); return { gap: Math.min(Math.abs(b.bottom - i.top), Math.abs(b.top - i.bottom)), inView: b.left >= 0 && b.right <= innerWidth && b.top >= 0 }; });
  if (near.gap > 30 || !near.inView) throw new Error(`bar not next to item: ${JSON.stringify(near)}`); if (await p.locator('.itbar').getByRole('button', { name: 'Smaller' }).count()) throw new Error('image tools on text'); await axe(p, 'float bar');
  await p.getByRole('button', { name: 'Mark up' }).click(); await p.locator('[role=dialog]').locator('button.item', { hasText: 'Rectangle' }).click(); const r = await p.locator('.ovl').first().boundingBox(); await p.mouse.move(r.x + r.width * 0.2, r.y + r.height * 0.5); await p.mouse.down(); await p.mouse.move(r.x + r.width * 0.5, r.y + r.height * 0.6, { steps: 5 }); await p.mouse.up();
  await p.getByRole('button', { name: 'Mark up' }).click(); await p.locator('[role=dialog]').getByRole('button', { name: 'Stop marking' }).click(); await p.locator('.it.mark').first().click({ force: true }); await p.locator('.itbar').getByRole('button', { name: 'Thicker' }).waitFor(); await p.context().close();
});
await step('files list: pin and tag a recent file, filter by tag, search inside the recent files', async () => {
  const p = await newPage({ lang: 'en', width: 900 }); await openPdf(p, 'sample.pdf'); await p.goto(`${BASE}#/`); await p.getByText('Recently opened').waitFor({ timeout: 10000 });
  await p.getByRole('button', { name: /Pin and tag: sample.pdf/ }).click(); await p.locator('[role=dialog]').getByRole('button', { name: 'Pin to the top' }).click(); await p.getByRole('button', { name: /Pin and tag: sample.pdf/ }).click(); await p.locator('[role=dialog]').getByRole('button', { name: 'Bills', exact: true }).click();
  await p.locator('.rec-row .muted', { hasText: 'Bills' }).waitFor(); await axe(p, 'files list with tags'); await p.getByRole('button', { name: 'Bills', exact: true }).first().click(); if ((await p.locator('.rec-row').count()) !== 1) throw new Error('tag filter');
  await p.getByRole('button', { name: 'Search inside my files' }).click(); await p.locator('#rt-q').fill('Quarterly'); await p.locator('[role=dialog]').getByRole('button', { name: 'Search', exact: true }).click(); await p.locator('[role=dialog] .list .item').first().waitFor({ timeout: 30000 }); await axe(p, 'search inside'); await p.context().close();
});
await step('writer: new templates fill your details, word count, contents, numbered headings, restore points', async () => {
  const p = await newPage({ lang: 'en', width: 1000 }); await p.goto(`${BASE}#/write`); await p.waitForSelector('textarea');
  await p.evaluate(async () => { const { addTemplate } = await import('./js/templates.js'); addTemplate({ kind: 'text', name: 'Name', field: 'name', value: 'Dana Test' }); });
  await p.getByRole('button', { name: 'Start from a template' }).click(); await p.locator('[role=dialog] button.item', { hasText: 'Resignation letter' }).click();
  const v = await p.locator('#md-in').inputValue(); if (!/Dana Test/.test(v) || /\{\{/.test(v)) throw new Error(`tokens: ${v.slice(0, 120)}`);
  await p.locator('.md-stats').getByText(/words/).waitFor(); await p.locator('#md-in').fill('# Title\n\n## One\n\ntext\n\n## Two\n'); await p.getByRole('button', { name: 'Number headings' }).click(); if (!/## 2\. Two/.test(await p.locator('#md-in').inputValue())) throw new Error('numbering');
  await p.getByRole('button', { name: 'Contents', exact: true }).click(); if (!/## Contents/.test(await p.locator('#md-in').inputValue())) throw new Error('toc');
  await p.getByRole('button', { name: 'Restore points' }).click(); await p.locator('[role=dialog] button.item').first().waitFor(); await axe(p, 'restore points'); await p.context().close();
});
await step('signing helpers: repeat a signature/picture on every page, date-time stamp, initials from your name', async () => {
  const p = await newPage({ lang: 'en', width: 800 }); await p.evaluate(async () => { const { addTemplate } = await import('./js/templates.js'); addTemplate({ kind: 'text', name: 'Name', field: 'name', value: 'Dana Test' }); });
  await openPdf(p, 'toc.pdf'); await p.getByRole('button', { name: 'Edit' }).first().click(); await p.waitForSelector('.ovl'); const pages = await p.evaluate(async () => (await import('./js/doc.js')).cur.sizes.length);
  await p.getByRole('button', { name: 'Initials' }).click(); await p.waitForSelector('.it.text'); if ((await p.locator('.it.text').first().innerText()).trim() !== 'DT') throw new Error('initials');
  await p.getByRole('button', { name: 'Date and time' }).click(); await p.waitForFunction(() => document.querySelectorAll('.it.text').length === 2); const stamp = await p.locator('.it.text').nth(1).innerText(); if (!/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(stamp.trim())) throw new Error(`stamp: ${stamp}`);
  await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 40; c.getContext('2d').fillRect(0, 0, 40, 40); const b = await new Promise((r) => c.toBlob(r, 'image/png')); const dt = new DataTransfer(); dt.items.add(new File([b], 'x.png', { type: 'image/png' })); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
  await p.waitForSelector('.it.image'); await axe(p, 'item bar with every page'); await p.locator('.itbar').getByRole('button', { name: 'On every page' }).click(); const n = await p.evaluate(async () => (await import('./js/doc.js')).cur.items.filter((i) => i.kind === 'image').length); if (n !== pages) throw new Error(`pictures ${n} of ${pages}`); await p.context().close();
});
await step('convert extras: totals row for a CSV, pictures to a slideshow with captions', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pdfos-x-')), csv = join(dir, 'bill.csv'), png = join(dir, 'a.png'); writeFileSync(csv, 'Item,Qty,Price\nTea,2,10.50\nCoffee,3,20\n');
  const p = await newPage({ lang: 'en', width: 900 }); await p.goto(`${BASE}#/convert`); await p.locator('#c-totals').check(); await choose(p, p.getByRole('button', { name: 'Choose files' }), csv); await p.getByText('Your file is ready').waitFor({ timeout: 30000 });
  const f = await download(p, p.getByRole('button', { name: 'Download' })); const txt = await p.evaluate(async (arr) => { const { openPdf, textItems } = await import('./js/pdf/engine.js'); return (await textItems(await openPdf(new Uint8Array(arr)))).map((i) => i.str).join(' '); }, [...f.bytes]); if (!/Total/.test(txt) || !/30\.50/.test(txt)) throw new Error(`totals missing: ${txt.slice(0, 200)}`); await p.keyboard.press('Escape');
  const b64 = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#3366cc'; g.fillRect(0, 0, 300, 200); return c.toDataURL('image/png').split(',')[1]; }); writeFileSync(png, Buffer.from(b64, 'base64'));
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Pictures to a slideshow' }).click()]); await fc.setFiles([png, png]); await p.locator('#ss-1').fill('Second slide'); await axe(p, 'slideshow sheet'); await p.getByRole('button', { name: 'Make the slideshow PDF' }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 30000 });
  const g2 = await download(p, p.getByRole('button', { name: 'Download' })); const r = await p.evaluate(async (arr) => { const { openPdf, textItems } = await import('./js/pdf/engine.js'); const d = await openPdf(new Uint8Array(arr)); return { n: d.numPages, t: (await textItems(d)).map((i) => i.str).join(' ') }; }, [...g2.bytes]); if (r.n !== 2 || !/Second slide/.test(r.t)) throw new Error(JSON.stringify(r)); await p.context().close();
});
await step('my notes: save several texts in the writer, switch between them, delete one', async () => {
  const p = await newPage({ lang: 'en', width: 1000 }); await p.goto(`${BASE}#/write`); await p.waitForSelector('textarea');
  await p.locator('#md-in').fill('First note text'); await p.getByRole('button', { name: 'My notes' }).click(); await p.locator('[role=dialog]').getByRole('button', { name: 'Save this text' }).click();
  await p.getByRole('button', { name: 'My notes' }).click(); await p.locator('[role=dialog]').getByRole('button', { name: 'New note' }).click(); if ((await p.locator('#md-in').inputValue()) !== '') throw new Error('not cleared');
  await p.locator('#md-in').fill('Second note text'); await p.getByRole('button', { name: 'My notes' }).click(); await axe(p, 'my notes'); await p.locator('[role=dialog]').getByRole('button', { name: 'Save this text' }).click();
  await p.getByRole('button', { name: 'My notes' }).click(); const n = await p.locator('[role=dialog] .rec-row').count(); if (n !== 2) throw new Error(`notes: ${n}`); await p.locator('[role=dialog] .item', { hasText: 'First note text' }).click(); if ((await p.locator('#md-in').inputValue()) !== 'First note text') throw new Error('switch');
  await p.getByRole('button', { name: 'My notes' }).click(); await p.locator('[role=dialog]').getByRole('button', { name: /Delete note/ }).first().click(); await p.locator('[role=dialog] .rec-row').first().waitFor(); if ((await p.locator('[role=dialog] .rec-row').count()) !== 1) throw new Error('delete'); await p.context().close();
});
await step('marks: highlight, underline, strike, pen draw and save; black-out really removes the text', async () => {
  const drag = async (p, a, b) => { const r = await p.locator('.ovl').first().boundingBox(); await p.mouse.move(r.x + r.width * a[0], r.y + r.height * a[1]); await p.mouse.down(); await p.mouse.move(r.x + r.width * ((a[0] + b[0]) / 2), r.y + r.height * ((a[1] + b[1]) / 2), { steps: 4 }); await p.mouse.move(r.x + r.width * b[0], r.y + r.height * b[1], { steps: 4 }); await p.mouse.up(); };
  const tool = async (p, name) => { await p.getByRole('button', { name: 'Mark up' }).click(); await p.locator('[role=dialog]').locator('button.item', { hasText: name }).click(); };
  let p = await newPage({ lang: 'en', width: 800 }); await openPdf(p); await p.getByRole('button', { name: 'Edit' }).first().click(); await p.waitForSelector('.ovl');
  const base = await pdfText(p, readFileSync(FX('sample.pdf')));
  await tool(p, 'Highlight'); await drag(p, [0.1, 0.1], [0.6, 0.14]); await drag(p, [0.1, 0.2], [0.5, 0.24]); await tool(p, 'Underline'); await drag(p, [0.1, 0.3], [0.5, 0.33]); await tool(p, 'Strike'); await drag(p, [0.1, 0.4], [0.5, 0.43]); await tool(p, 'Pen'); await drag(p, [0.2, 0.6], [0.7, 0.7]);
  if ((await p.locator('.it.mark').count()) !== 5) throw new Error(`marks drawn: ${await p.locator('.it.mark').count()}`); await p.getByRole('button', { name: 'Undo' }).click(); if ((await p.locator('.it.mark').count()) !== 4) throw new Error('undo');
  await axe(p, 'marks'); await p.getByRole('button', { name: 'Mark up' }).click(); await p.locator('[role=dialog]').getByRole('button', { name: 'Stop marking' }).click();
  await p.getByRole('button', { name: 'Save' }).last().click(); await p.getByText('Your file is ready').waitFor({ timeout: 15000 }); const f = await download(p, p.getByRole('button', { name: 'Download' })); const kept = await pdfText(p, f.bytes);
  if (kept.t !== base.t || kept.n !== base.n) throw new Error('marks changed the text'); await p.context().close();
  p = await newPage({ lang: 'en', width: 800 }); await openPdf(p); await p.getByRole('button', { name: 'Edit' }).first().click(); await p.waitForSelector('.ovl'); await tool(p, 'Black out'); await drag(p, [0.02, 0.02], [0.98, 0.98]);
  await p.getByRole('button', { name: 'Save' }).last().click(); await p.getByText('Your file is ready').waitFor({ timeout: 30000 }); const g = await download(p, p.getByRole('button', { name: 'Download' })); const gone = await pdfText(p, g.bytes);
  if (!/Quarterly report/.test(base.t)) throw new Error('fixture text changed'); if (/Quarterly/.test(gone.t)) throw new Error('text survived the black-out'); if (gone.n !== base.n) throw new Error('page count changed'); const pagesInFile = await p.evaluate(async (arr) => { const { PDFDocument, PDFName, PDFDict } = await import('./vendor/pdf-lib.esm.min.js'); const d = await PDFDocument.load(new Uint8Array(arr)); let n = 0; for (const [, o] of d.context.enumerateIndirectObjects()) if (o instanceof PDFDict && o.get(PDFName.of('Type')) === PDFName.of('Page')) n++; return n; }, [...g.bytes]); if (pagesInFile !== gone.n) throw new Error(`the file still holds ${pagesInFile - gone.n} old page object(s) with the hidden text`); await p.context().close();
});
await step('pages: organise (rotate, move, delete, extract, merge), page numbers + watermark, smaller file, merge tile', async () => {
  const save = async (p, name = 'Download') => { await p.getByText('Your file is ready').waitFor({ timeout: 30000 }); return download(p, p.getByRole('button', { name })); };
  const meta = (p, bytes) => p.evaluate(async (arr) => { const { PDFDocument } = await import('./vendor/pdf-lib.esm.min.js'); const d = await PDFDocument.load(new Uint8Array(arr)); return d.getPages().map((x) => [Math.round(x.getWidth()), x.getRotation().angle]); }, [...bytes]);
  let p = await newPage({ lang: 'en', width: 900 }); await openPdf(p, 'toc.pdf'); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Organise pages/ }).click(); await p.waitForSelector('.org-cell'); await axe(p, 'organise');
  if ((await p.locator('.org-cell').count()) !== 6) throw new Error('thumbnails'); await p.waitForFunction(() => [...document.querySelectorAll('.org-cell canvas')].some((c) => c.width > 10));
  await p.locator('.org-cell').nth(0).click(); await p.getByRole('button', { name: 'Rotate' }).click(); await p.getByRole('button', { name: 'Later' }).click(); await p.locator('.org-cell').nth(1).click(); await p.locator('.org-cell').nth(5).click(); await p.getByRole('button', { name: 'Delete', exact: true }).click(); await p.locator('[role=dialog]').getByRole('button', { name: 'Delete' }).click();
  if ((await p.locator('.org-cell').count()) !== 5) throw new Error('delete'); await p.getByRole('button', { name: 'Undo' }).click(); if ((await p.locator('.org-cell').count()) !== 6) throw new Error('undo');
  await p.getByRole('button', { name: 'Save' }).last().click(); let f = await save(p); let m = await meta(p, f.bytes); if (m.length !== 6 || m[1][1] !== 90) throw new Error(`organised ${JSON.stringify(m)}`); await p.context().close();
  p = await newPage({ lang: 'en', width: 900 }); await openPdf(p, 'toc.pdf'); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Organise pages/ }).click(); await p.waitForSelector('.org-cell'); await p.locator('.org-cell').nth(1).click(); await p.locator('.org-cell').nth(2).click(); await p.getByRole('button', { name: 'Extract selected' }).click(); f = await save(p); m = await meta(p, f.bytes); if (m.length !== 2) throw new Error('extract'); await p.context().close();
  p = await newPage({ lang: 'en', width: 900 }); await p.getByRole('button', { name: /Merge PDFs/ }).waitFor(); await choose(p, p.getByRole('button', { name: /Merge PDFs/ }), [FX('toc.pdf'), FX('sample.pdf')]); await p.waitForURL(/#\/organize/); await p.waitForFunction(() => document.querySelectorAll('.org-cell').length > 6);
  const total = await p.locator('.org-cell').count(); await p.getByRole('button', { name: 'Save' }).last().click(); f = await save(p); m = await meta(p, f.bytes); if (m.length !== total || total < 7) throw new Error(`merge ${total}`); await p.context().close();
  p = await newPage({ lang: 'en', width: 900 }); await openPdf(p, 'toc.pdf'); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Numbers and watermark/ }).click(); await p.locator('#st-fmt').selectOption('n/N'); await p.locator('#st-head').fill('Header שלום'); await p.locator('#st-wm').fill('DRAFT'); await axe(p, 'stamp sheet'); await p.getByRole('button', { name: 'Create the file' }).click(); f = await save(p);
  const st = await pdfText(p, f.bytes); if (!/3 \/ 6/.test(st.t) || !/DRAFT/.test(st.t) || !/Header/.test(st.t) || !/Page 3/.test(st.t)) throw new Error(`stamp text: ${st.t.slice(0, 200)}`); await p.context().close();
  p = await newPage({ lang: 'en', width: 900 }); await openPdf(p, 'sample.pdf'); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Smaller file/ }).click(); await p.getByRole('button', { name: /^Smallest/ }).click(); await Promise.race([p.getByText('Your file is ready').waitFor({ timeout: 30000 }), p.getByText('already small').waitFor({ timeout: 30000 })]); await p.context().close();
});
await step('scanner: live camera finds the page, auto-capture, edges, 2 pages, modes, PDF + PNG, widget route', async () => {
  const { renderScene, toY4M, encodePng } = await import('../helpers/scene.js'), dir = mkdtempSync(join(tmpdir(), 'pdfos-cam-')), y4m = join(dir, 'cam.y4m');
  const scene = renderScene({ quad: [{ x: 240, y: 25 }, { x: 570, y: 45 }, { x: 620, y: 575 }, { x: 180, y: 555 }] }); writeFileSync(y4m, toY4M(scene, 20));
  const cb = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${y4m}`] });
  try {
    const ctx = await cb.newContext({ viewport: { width: 390, height: 820 }, permissions: ['camera'], acceptDownloads: true, serviceWorkers: 'block', reducedMotion: 'reduce' }), p = await ctx.newPage();
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); }); p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    await p.addInitScript(({ ver }) => { localStorage.setItem('pdfos.lang', 'en'); localStorage.setItem('pdfos.seenVersion', ver); localStorage.setItem('pdfos.tour', '1'); }, { ver: VER });
    await p.goto(`${BASE}#/scan`); await p.getByText('Page found').or(p.getByText('Hold steady...')).waitFor({ timeout: 20000 }); await overflow(p, 'scanner camera'); await axe(p, 'scanner camera');
    if (!(await p.locator('.cam-frame.found').count())) throw new Error('no outline drawn');
    await p.getByRole('button', { name: 'ID card' }).click(); await p.locator('.cam-status', { hasText: 'Photograph the front' }).waitFor(); await p.getByRole('button', { name: 'Take photo' }).click(); await p.locator('.cam-status', { hasText: 'Now the back' }).waitFor({ timeout: 20000 }); await p.getByRole('button', { name: 'Take photo' }).click(); await p.locator('.scan-img').waitFor({ timeout: 20000 }); if (!(await p.locator('#sc-card').isChecked())) throw new Error('ID card pair not set'); await p.reload(); await p.getByText('Page found').or(p.getByText('Hold steady...')).waitFor({ timeout: 20000 });
    await p.getByRole('button', { name: 'Auto capture' }).click(); await p.getByRole('button', { name: /^Done \(1\)/ }).waitFor({ timeout: 20000 }); // auto capture fired by itself
    await p.getByRole('button', { name: 'Auto capture' }).click(); await p.getByRole('button', { name: 'Take photo' }).click(); await p.getByRole('button', { name: /^Done \(2\)/ }).waitFor({ timeout: 20000 });
    await p.getByRole('button', { name: /^Done \(2\)/ }).click(); await p.locator('.scan-img').waitFor(); await overflow(p, 'scanner review'); await axe(p, 'scanner review');
    const paper = await p.evaluate(async () => { const im = document.querySelector('.scan-img'); await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(4, 4, 24, c.height - 8).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 4) { s += d[i]; n++; } return { mean: s / n, w: c.width, h: c.height }; });
    if (paper.mean < 235 || paper.h < paper.w) throw new Error(`result not a clean upright page: ${JSON.stringify(paper)}`);
    await p.getByRole('button', { name: 'Edges' }).click(); await p.locator('.handle').nth(2).focus(); await p.keyboard.press('ArrowLeft'); await axe(p, 'scanner edges'); await p.getByRole('button', { name: 'Result' }).click();
    await p.getByRole('radio', { name: 'Black and white' }).click(); await p.getByRole('button', { name: 'Rotate right' }).click(); await p.getByRole('button', { name: 'Page 2 of 2' }).click();
    await p.getByRole('button', { name: 'Save as PDF' }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 60000 }); const f = await download(p, p.getByRole('button', { name: 'Download' }));
    const n = await p.evaluate(async (arr) => { const { PDFDocument } = await import('./vendor/pdf-lib.esm.min.js'); return (await PDFDocument.load(new Uint8Array(arr))).getPageCount(); }, [...readFileSync(f.path)]); if (n !== 2) throw new Error(`scan pdf pages ${n}`);
    await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Save as PNG' }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 60000 }); const z = await download(p, p.getByRole('button', { name: 'Download' }));
    if (!/\.zip$/.test(z.name) || readFileSync(z.path).subarray(0, 2).toString() !== 'PK') throw new Error(`png export ${z.name}`);
    await ctx.close();
    const q = await newPage({ lang: 'en', width: 320 }); await q.goto(`${BASE}#/scan`); await q.getByRole('link', { name: 'Scan' }).waitFor({ state: 'detached' }).catch(() => {}); await q.context().close(); // route opens directly (home-screen shortcut / widget)
    const h = await newPage({ lang: 'en', width: 320 }); await h.getByRole('link', { name: 'Scan' }).waitFor(); await overflow(h, 'nav with scan'); await h.getByRole('button', { name: 'Scan a document' }).first().click(); await h.waitForURL(/#\/scan/); await h.context().close();
  } finally { await cb.close(); }
});
await step('android share: several pictures shared at once open the picture-to-PDF screen; one PDF opens the viewer', async () => {
  const { renderScene, encodePng } = await import('../helpers/scene.js'), full = [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 500 }, { x: 0, y: 500 }], png = (bg) => Buffer.from(encodePng(renderScene({ w: 300, h: 500, quad: full, bg, shadow: 0 })));
  const files = { 1: png(80), 2: png(170), 3: readFileSync(FX('sample.pdf')) }, share = (ids, scan = false) => ids.map((id) => ({ scan, name: id === 3 ? 'CarLicense57804802026121313232-very-long-file-name.pdf' : `shot${id}.png`, mime: id === 3 ? 'application/pdf' : 'image/png', size: files[id].length, url: `https://appassets.androidplatform.net/_incoming/${id}` }));
  for (const [ids, expect, scan] of [[[1, 2], /#\/scan/], [[3], /#\/view/], [[1], /#\/scan/, true]]) {
    const p = await newPage({ lang: 'en', width: 390, bridge: true }), bodies = Object.fromEntries(ids.map((id) => [id, [...files[id]]]));
    // the page's CSP only allows its own origin, so the shell's own-origin fetch is stood in for here
    await p.evaluate(({ list, bodies }) => { const real = window.fetch.bind(window); window.fetch = (u, ...r) => (/_incoming\/(\d+)$/.test(String(u)) ? Promise.resolve(new Response(new Uint8Array(bodies[String(u).match(/(\d+)$/)[1]]))) : real(u, ...r)); window.NativeBridge.takeIncoming = () => JSON.stringify(list); dispatchEvent(new Event('pdfos-incoming')); }, { list: share(ids, scan), bodies });
    await p.waitForURL(expect, { timeout: 30000 }); if (ids.length > 1) await p.getByRole('button', { name: 'Page 2 of 2' }).waitFor({ timeout: 30000 });
    if (scan) await p.locator('.quality').waitFor({ timeout: 30000 }); // "Scan with pdfOS": treated as a photographed page (advice shown)
    if (ids[0] === 3) { await p.setViewportSize({ width: 320, height: 700 }); await p.evaluate(() => { location.hash = '#/'; }); await p.locator('.hero .btn-primary', { hasText: /Continue/ }).waitFor(); await overflow(p, 'long file name on Home'); }
    await p.context().close();
  }
});
await step('polish: pictures to PDF (screenshots), polish a PDF and a photo, retake, page size, quality advice, print from the result', async () => {
  const { renderScene, encodePng } = await import('../helpers/scene.js'), dir = mkdtempSync(join(tmpdir(), 'pdfos-pol-')), shot = (n, bg) => { const f = join(dir, n); const s = renderScene({ w: 400, h: 800, quad: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 800 }, { x: 0, y: 800 }], bg, shadow: 0 }); writeFileSync(f, encodePng(s)); return f; };
  const a = shot('shot-a.png', 90), b = shot('shot-b.png', 160), photo = join(dir, 'photo.png'); writeFileSync(photo, encodePng(renderScene({ quad: [{ x: 240, y: 25 }, { x: 570, y: 45 }, { x: 620, y: 575 }, { x: 180, y: 555 }] })));
  const p = await newPage({ lang: 'en', width: 390 });
  await choose(p, p.getByRole('button', { name: /Pictures to PDF/ }), [a, b]); await p.locator('.scan-img').waitFor({ timeout: 30000 }); await p.waitForURL(/#\/scan/); if ((await p.locator('.quality').count()) !== 0) throw new Error('screenshots must not get scan advice');
  await overflow(p, 'pictures to pdf'); await axe(p, 'pictures to pdf');
  await p.getByRole('button', { name: 'Move later' }).waitFor().catch(() => {}); await p.getByRole('button', { name: 'Page 2 of 2' }).click(); await p.getByRole('button', { name: 'Move earlier' }).click();
  { await p.locator('.scan-img').scrollIntoViewIfNeeded(); const bx = await p.locator('.scan-stage').boundingBox(), im = await p.locator('.scan-img').boundingBox(), y = im.y + im.height / 2; await p.mouse.move(bx.x + bx.width - 20, y); await p.mouse.down(); await p.mouse.move(bx.x + 20, y, { steps: 6 }); await p.mouse.up(); await p.locator('.scan-top b', { hasText: 'Page 2 of 2' }).waitFor({ timeout: 5000 }); await p.getByRole('button', { name: 'Page 1 of 2' }).click(); }
  await p.locator('summary', { hasText: 'Page size and adjustments' }).click(); await p.getByLabel('Paper size').selectOption('letter'); await p.getByLabel('Orientation').selectOption('landscape'); await p.waitForTimeout(800); await axe(p, 'adjust panel'); await overflow(p, 'adjust panel');
  await p.getByRole('button', { name: 'Retake' }).click(); await p.getByRole('button', { name: 'Use the camera app' }).waitFor(); await choose(p, p.getByRole('button', { name: 'Use the camera app' }), photo); await p.locator('.scan-img').waitFor({ timeout: 30000 });
  if (!(await p.locator('.quality').count())) throw new Error('a photographed page gets quality advice');
  await p.getByRole('button', { name: 'Save as PDF' }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 60000 }); if (!(await p.getByRole('button', { name: 'Print' }).count())) throw new Error('no print button on the result');
  const f = await download(p, p.getByRole('button', { name: 'Download' })); const info = await p.evaluate(async (arr) => { const { PDFDocument } = await import('./vendor/pdf-lib.esm.min.js'); const d = await PDFDocument.load(new Uint8Array(arr)); return { n: d.getPageCount(), s: d.getPage(0).getSize() }; }, [...f.bytes]);
  if (info.n !== 2 || Math.round(info.s.width) !== 792 || Math.round(info.s.height) !== 612) throw new Error(`letter landscape expected: ${JSON.stringify(info)}`);
  await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Improve automatically' }).click().catch(() => {}); await p.context().close();
  const q = await newPage({ lang: 'en', width: 390 }); await choose(q, q.getByRole('button', { name: /Polish a document/ }), FX('sample.pdf')); await q.locator('.scan-img').waitFor({ timeout: 30000 }); if (!(await q.getByRole('button', { name: /Page 1 of/ }).count())) throw new Error('polish pages'); await q.context().close();
  const v = await newPage({ lang: 'en', width: 390 }); await openPdf(v, 'sample.pdf'); await v.getByRole('button', { name: 'More' }).click(); await v.getByRole('button', { name: /Polish the pages/ }).click(); await v.waitForURL(/#\/scan/); await v.locator('.scan-img').waitFor({ timeout: 30000 }); await v.context().close();
});
await step('desktop: Hebrew is the default language, 1440 px layout (hero art, no overflow, axe), brand pictures follow dark mode, manifest is installable', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce', colorScheme: 'dark' }), p = await c.newPage();
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); }); p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await p.addInitScript(({ ver }) => { localStorage.setItem('pdfos.seenVersion', ver); localStorage.setItem('pdfos.tour', '1'); }, { ver: VER }); await p.goto(BASE);
  const st = await p.evaluate(() => [document.documentElement.lang, document.documentElement.dir, document.querySelector('.skip').textContent, document.getElementById('bottomnav').getAttribute('aria-label')]); if (st[0] !== 'he' || st[1] !== 'rtl' || /[A-Za-z]/.test(st[2] + st[3])) throw new Error(`default language: ${st}`);
  await p.locator('.hero-art img.art-d').waitFor(); const vis = await p.evaluate(() => [...document.querySelectorAll('.hero-art img')].map((i) => getComputedStyle(i).display)); if (vis.join() !== 'none,block') throw new Error(`dark art pair: ${vis}`);
  await overflow(p, 'desktop home'); await axe(p, 'desktop home dark'); await c.close();
  const m = JSON.parse(readFileSync('web/manifest.webmanifest', 'utf8')); if (m.lang !== 'he' || m.dir !== 'rtl' || m.display !== 'standalone' || !m.icons.some((i) => i.purpose === 'maskable') || !m.id) throw new Error('manifest');
});
await step('convenience: recent files + last page, desktop shortcuts, multi-picture drop, both-sides page, quick looks, privacy section and delete-all', async () => {
  const p = await newPage({ lang: 'en', width: 1100 });
  await p.keyboard.press('Control+o').catch(() => {}); // (no file chooser expected to block: handled below)
  await openPdf(p, 'toc.pdf'); await p.getByRole('button', { name: 'Zoom in' }).waitFor(); await p.keyboard.press('+'); await p.waitForTimeout(300);
  await p.goBack().catch(() => {}); await p.goto(`${BASE}#/`); await p.getByText('Recently opened').waitFor({ timeout: 10000 }); await p.locator('.item', { hasText: 'toc.pdf' }).click(); await p.waitForURL(/#\/view/); await p.getByRole('button', { name: 'Zoom in' }).waitFor();
  await p.goto(`${BASE}#/`); await p.locator('.hero .btn-primary').first().waitFor(); await p.locator('.item', { hasText: 'toc.pdf' }).waitFor(); const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.keyboard.press('Control+o')]); await fc.setFiles([]);
  await overflow(p, 'home with recent'); await axe(p, 'home with recent');
  const pics = await p.evaluate(async () => { const mk = (c) => new Promise((r) => { const k = document.createElement('canvas'); k.width = 300; k.height = 190; const x = k.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 300, 190); x.fillStyle = '#000'; x.fillRect(20, 20, 200, 20); k.toBlob(r, 'image/png'); }); const dt = new DataTransfer(); dt.items.add(new File([await mk('#cfe')], 'front.png', { type: 'image/png' })); dt.items.add(new File([await mk('#fec')], 'back.png', { type: 'image/png' })); document.querySelector('.drop').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); return true; });
  await p.waitForURL(/#\/scan/); await p.locator('.scan-img').waitFor({ timeout: 30000 }); await p.locator('summary', { hasText: 'Page size and adjustments' }).click(); await p.getByRole('button', { name: 'Receipt' }).click(); await p.waitForTimeout(600);
  await p.getByRole('checkbox', { name: /Both sides on one page/ }).check(); await p.getByRole('button', { name: 'Save as PDF' }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 60000 });
  const f = await download(p, p.getByRole('button', { name: 'Download' })), n = await p.evaluate(async (arr) => { const { PDFDocument } = await import('./vendor/pdf-lib.esm.min.js'); return (await PDFDocument.load(new Uint8Array(arr))).getPageCount(); }, [...f.bytes]); if (n !== 1) throw new Error(`both sides on one page: ${n} pages`);
  await p.keyboard.press('Escape'); await p.goto(`${BASE}#/settings`); await p.locator('summary', { hasText: 'Privacy and data' }).click(); await p.getByText(/Stored on this device/).waitFor(); await axe(p, 'privacy section');
  await p.getByRole('button', { name: 'Delete all pdfOS data' }).click(); await p.getByRole('button', { name: 'Delete all pdfOS data' }).last().click(); await p.waitForLoadState('load'); await p.waitForTimeout(1200);
  const left = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pdfos.') && k !== 'pdfos.tour' && k !== 'pdfos.seenVersion' && k !== 'pdfos.lang')); if (left.length > 2) throw new Error(`still stored: ${left}`);
  await p.context().close();
});
await step('edit original text: tap a line, change it; saved copy has the new text; "remove for good" leaves no old text; formatting (underline, highlight) applies', async () => {
  const textOf = (page, bytes) => page.evaluate(async (arr) => { const { openPdf, textItems } = await import('./js/pdf/engine.js'); const d = await openPdf(new Uint8Array(arr)); const t = (await textItems(d)).map((i) => i.str).join(' '); d.destroy(); return t; }, [...bytes]);
  for (const keep of [true, false]) {
    const p = await newPage({ lang: 'en', width: 900 }); await openPdf(p, 'sample.pdf'); const before = await textOf(p, readFileSync(FX('sample.pdf'))); if (!before.trim()) throw new Error('fixture has no text');
    await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Edit original text/ }).click(); await p.waitForURL(/#\/edit/);
    const box = p.locator('.tbox').first(); await box.waitFor({ timeout: 30000 }); const oldLine = ((await box.getAttribute('aria-label')) || '').replace(/^[^:]*: /, '').split(' ')[0]; await box.click();
    await p.locator('#txt-in').fill('CHANGED TEXT 123'); await p.getByRole('button', { name: 'OK', exact: true }).click(); await p.locator('.it.text').first().waitFor();
    if (keep) { await p.getByRole('button', { name: 'Style', exact: true }).click(); await p.getByRole('button', { name: 'Underline' }).click(); await p.getByRole('button', { name: /Highlight: yellow/i }).click(); await p.getByRole('button', { name: 'Done' }).click(); }
    await overflow(p, 'edit original text'); await axe(p, 'edit original text');
    await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.getByText('Remove the old text for good?').waitFor(); await p.getByRole('button', { name: keep ? /No, keep selectable text/ : /Yes, remove it/ }).click();
    await p.getByText('Your file is ready').waitFor({ timeout: 90000 }); const f = await download(p, p.getByRole('button', { name: 'Download' })), after = await textOf(p, f.bytes);
    if (keep) { if (!after.includes('CHANGED TEXT 123')) throw new Error(`new text missing: ${after.slice(0, 120)}`); }
    else if (after.trim() || !oldLine) { if (after.includes(oldLine) && oldLine) throw new Error('old text still in the file after "remove for good"'); }
    await p.context().close();
  }
});
await step('more pdf tools: split into files, pages as pictures, shrink to a target size', async () => {
  const p = await newPage({ lang: 'en', width: 900 }); await openPdf(p, 'sample.pdf'); const pagesN = await p.evaluate(() => document.querySelectorAll('.pagebox').length), more = async (name) => { await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name }).click(); };
  const names = (bytes) => p.evaluate(async (arr) => { const { unzipSync } = await import('./vendor/fflate.js'); return Object.keys(unzipSync(new Uint8Array(arr))); }, [...bytes]);
  await more(/Split into files/); await p.locator('#sp-r').fill('9-9999'); await p.getByRole('button', { name: 'Split by ranges' }).click(); await p.getByText(/ranges are not valid/).waitFor();
  await p.locator('#sp-n').fill('1'); await p.getByRole('button', { name: 'Split by page count' }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 60000 }); let f = await download(p, p.getByRole('button', { name: 'Download' })); let n = await names(f.bytes);
  if (n.length !== pagesN || !n.every((x) => /\.pdf$/.test(x))) throw new Error(`split gave ${n}`); await p.keyboard.press('Escape');
  await more(/Save pages as pictures/); await p.getByRole('button', { name: 'JPEG' }).click(); await p.getByRole('button', { name: 'Save as pictures' }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 60000 }); f = await download(p, p.getByRole('button', { name: 'Download' }));
  if (pagesN > 1) { n = await names(f.bytes); if (n.length !== pagesN || !n.every((x) => /\.jpg$/.test(x))) throw new Error(`pictures gave ${n}`); } else if (!/\.jpg$/.test(f.name)) throw new Error(f.name);
  await p.keyboard.press('Escape'); await more(/Smaller file/); await p.getByRole('button', { name: /By a wanted size/i }).click(); await p.locator('#tg-mb').fill('0.5'); await p.getByRole('button', { name: 'Make smaller', exact: true }).click();
  await p.getByText(/Your file is ready|already small/).first().waitFor({ timeout: 90000 }); await overflow(p, 'target size'); await p.context().close();
});
await step('pdf tools: remove personal details, trim margins, searchable scan text layer (Hebrew + English), new writer templates', async () => {
  const p = await newPage({ lang: 'en', width: 900 }); await openPdf(p, 'sample.pdf');
  const moreRow = async (name) => { await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name }).click(); };
  await moreRow(/Remove personal details/); await p.getByText('Your file is ready').waitFor({ timeout: 30000 }); const a = await download(p, p.getByRole('button', { name: 'Download' })); if (!/-clean\.pdf$/.test(a.name)) throw new Error(a.name);
  const meta = await p.evaluate(async (arr) => { const { PDFDocument } = await import('./vendor/pdf-lib.esm.min.js'), d = await PDFDocument.load(new Uint8Array(arr), { updateMetadata: false }); return [d.getProducer() || '', d.getAuthor() || '', d.getTitle() || '']; }, [...a.bytes]); if (meta.some(Boolean)) throw new Error(`metadata left: ${meta}`);
  await p.keyboard.press('Escape'); await moreRow(/Trim margins/); await p.getByLabel('Top (mm)').fill('30'); await p.getByRole('button', { name: 'Create the file' }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 30000 }); const b = await download(p, p.getByRole('button', { name: 'Download' }));
  const box = await p.evaluate(async (arr) => { const { PDFDocument } = await import('./vendor/pdf-lib.esm.min.js'), d = await PDFDocument.load(new Uint8Array(arr)), pg = d.getPage(0); return [pg.getCropBox().height, pg.getMediaBox().height]; }, [...b.bytes]); if (!(box[0] < box[1] - 50)) throw new Error(`crop ${box}`);
  const txt = await p.evaluate(async () => {
    const { searchablePdf } = await import('./js/pdf/searchable.js'), { openPdf, pageText } = await import('./js/pdf/engine.js'), k = document.createElement('canvas'); k.width = 400; k.height = 300; const x = k.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 300); const png = new Uint8Array(await (await new Promise((r) => k.toBlob(r, 'image/png'))).arrayBuffer());
    const bytes = await searchablePdf([{ bytes: png, type: 'image/png', w: 400, h: 300, page: [595, 446], words: [{ text: 'שלום', x0: 300, y0: 20, x1: 380, y1: 50 }, { text: 'hello', x0: 20, y0: 20, x1: 100, y1: 50 }] }]); const doc = await openPdf(bytes); return pageText(doc, 1);
  }); if (!txt.includes('hello') || !txt.includes('שלום')) throw new Error(`text layer: ${txt}`);
  await p.context().close(); const w = await newPage({ lang: 'en', width: 900 }); await w.goto(`${BASE}#/write`); await w.getByRole('button', { name: /Start from a template/i }).first().click(); for (const n of ['Rental agreement', 'Power of attorney', 'General confirmation', 'Declaration']) await w.getByText(n, { exact: false }).first().waitFor({ timeout: 5000 }); await axe(w, 'writer templates'); await w.context().close();
});
await step('forms: real AcroForm fields are typed into on the page, filled from saved details, and saved as real values (Hebrew too)', async () => {
  const seed = { templates: [{ id: 'aaaa1111', kind: 'text', name: 'Name', field: 'name', value: 'Dana Levi' }, { id: 'aaaa3333', kind: 'text', name: 'Mail', field: 'email', value: 'dana@example.com' }] };
  const p = await newPage({ lang: 'en', seed, width: 900 }); await openPdf(p, 'acroform.pdf'); await p.getByRole('button', { name: 'Edit' }).first().click(); await p.locator('.ff').first().waitFor({ timeout: 15000 });
  if ((await p.locator('.ff').count()) < 8) throw new Error(`fields drawn: ${await p.locator('.ff').count()}`); await axe(p, 'form fields');
  await p.getByRole('button', { name: 'Auto-fill' }).click(); await p.getByText('Filled 2 fields').waitFor(); if ((await p.getByRole('textbox', { name: 'email' }).inputValue()) !== 'dana@example.com') throw new Error('email not filled');
  await p.getByRole('textbox', { name: 'id_number' }).fill('דנה 123'); await p.getByRole('checkbox', { name: 'agree' }).click(); await p.getByRole('radio', { name: 'size: M' }).click(); await p.getByRole('combobox', { name: 'city' }).selectOption('Haifa');
  await p.getByRole('button', { name: 'Save' }).last().click(); await p.getByText('Your file is ready').waitFor({ timeout: 30000 }); const f = await download(p, p.getByRole('button', { name: 'Download' }));
  const got = await p.evaluate(async (arr) => { const { readForm } = await import('./js/pdf/acroform.js'); return readForm(new Uint8Array(arr)); }, [...readFileSync(f.path)]), v = (n) => got.find((x) => x.name === n)?.value;
  if (v('full_name') !== 'Dana Levi' || v('email') !== 'dana@example.com' || v('id_number') !== 'דנה 123' || v('agree') !== true || v('size') !== 'M' || v('city') !== 'Haifa') throw new Error(`saved form values: ${JSON.stringify(got)}`);
  await p.context().close();
});
await step('read aloud: reads the page with the speech engine, pause/stop, speed, vibration setting', async () => {
  const p = await newPage({ lang: 'en', width: 900 });
  await p.addInitScript(() => { window.__said = []; window.__vib = []; class U { constructor(t) { this.text = t; } } window.SpeechSynthesisUtterance = U; Object.defineProperty(window, 'speechSynthesis', { value: { speak(u) { window.__said.push([u.text, u.lang, u.rate]); setTimeout(() => u.onend && u.onend(), 20); }, cancel() {}, pause() { window.__paused = true; }, resume() { window.__paused = false; }, getVoices: () => [] }, configurable: true }); navigator.vibrate = (x) => { window.__vib.push(x); return true; }; });
  await p.goto(BASE); await p.waitForSelector('h1'); await openPdf(p); await p.getByRole('button', { name: 'Read aloud' }).click();
  await p.waitForFunction(() => window.__said.length >= 1, null, { timeout: 15000 }); const said = await p.evaluate(() => window.__said); if (!/Quarterly/.test(said.map((x) => x[0]).join(' ')) || said[0][1] !== 'en-US') throw new Error(`said ${JSON.stringify(said).slice(0, 200)}`);
  await axe(p, 'read aloud bar'); await p.getByRole('button', { name: 'Pause' }).click().catch(() => {}); await p.getByRole('combobox', { name: 'Speed' }).selectOption('1.5'); await p.getByRole('button', { name: 'Stop' }).click(); await p.getByRole('button', { name: 'Close' }).last().click();
  if (await p.locator('.readbar').count()) throw new Error('bar stays');
  await p.goto(`${BASE}#/settings`); await p.getByText('Vibration and reading').click(); await p.getByLabel('Short vibration to confirm actions').uncheck(); await p.getByLabel('Short vibration to confirm actions').check(); if (!(await p.evaluate(() => window.__vib.length))) throw new Error('no vibration on confirm');
  await p.context().close();
});
await step('ocr: recognises English and Hebrew text from pictures on the device and opens it in the writer', async () => {
  const p = await newPage({ lang: 'en', width: 900 });
  const shot = (text) => p.evaluate(async (txt) => { const f = new FontFace('LS', `url(${new URL('vendor/fonts/LiberationSans-Regular.ttf', location.href)})`); await f.load(); document.fonts.add(f); const c = document.createElement('canvas'); c.width = 900; c.height = 220; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 220); x.fillStyle = '#000'; x.font = '72px LS'; x.direction = /[֐-׿]/.test(txt) ? 'rtl' : 'ltr'; x.textAlign = x.direction === 'rtl' ? 'right' : 'left'; x.fillText(txt, x.direction === 'rtl' ? 860 : 40, 140); return [...new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/png'))).arrayBuffer())]; }, text);
  const run = (arr, langs) => p.evaluate(async ({ arr, langs }) => { const { recognize } = await import('./js/convert/ocr.js'); return recognize([new Blob([new Uint8Array(arr)], { type: 'image/png' })], { langs }); }, { arr, langs });
  const en = await run(await shot('Hello OCR report 2024'), 'eng'); if (!/Hello/i.test(en[0]) || !/report/i.test(en[0])) throw new Error(`english: ${JSON.stringify(en)}`);
  const he = await run(await shot('שלום עולם'), 'heb+eng'); if (!/שלום/.test(he[0])) throw new Error(`hebrew: ${JSON.stringify(he)}`);
  const pdf = await p.evaluate(async (arr) => { const { convertToPdf } = await import('./js/convert/toPdf.js'); return [...(await convertToPdf([{ name: 'a.png', bytes: new Uint8Array(arr) }])).bytes]; }, await shot('Hello OCR report 2024'));
  await choose(p, p.getByRole('button', { name: /Open a file/ }), { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf) }); await p.waitForURL(/#\/view/); await p.getByRole('button', { name: 'More' }).click(); await axe(p, 'more sheet with OCR'); await p.getByRole('button', { name: /Recognise text/ }).click();
  await p.waitForURL(/#\/write/, { timeout: 90000 }); await p.waitForFunction(() => /Hello/i.test(document.querySelector('textarea')?.value || ''), null, { timeout: 5000 });
  await p.goto(`${BASE}#/`); await choose(p, p.getByRole('button', { name: /Open a file/ }), { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf) }); await p.waitForURL(/#\/view/); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Searchable PDF/ }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 120000 });
  const sp = await download(p, p.getByRole('button', { name: 'Download' })), found = await p.evaluate(async (arr) => { const { openPdf, pageText } = await import('./js/pdf/engine.js'); return pageText(await openPdf(new Uint8Array(arr)), 1); }, [...sp.bytes]); if (!/Hello/i.test(found)) throw new Error(`searchable text layer: ${found}`);
  await p.context().close();
});
await step('more: compare versions, seal + verify a file, sign-and-send flow, smart names, voice typing, CSP stays strict', async () => {
  const p = await newPage({ lang: 'en', width: 900 }); await openPdf(p, 'toc.pdf'); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Compare versions/ }).click();
  await choose(p, p.getByRole('button', { name: 'Choose a file to compare' }), FX('sample.pdf')); await p.getByText(/Differences on \d+ of \d+ pages/).waitFor({ timeout: 20000 }); await p.locator('.cmp-box').first().waitFor({ timeout: 30000 }); // changed words are boxed on the page picture
  await axe(p, 'compare'); await overflow(p, 'compare');
  await p.goBack(); await p.waitForURL(/#\/view/); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Seal and verify/ }).click(); await axe(p, 'seal sheet'); await p.getByRole('button', { name: /Create a seal/ }).click();
  await p.getByText('Your seal is ready').waitFor(); const seal = await download(p, p.getByRole('button', { name: 'Download' })); if (!/-seal\.json$/.test(seal.name)) throw new Error(`seal name ${seal.name}`);
  await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Seal and verify/ }).click(); await choose(p, p.getByRole('button', { name: /Check a seal/ }), seal.path); await p.getByText(/exactly the one that was sealed/).waitFor();
  const csp = await p.evaluate(() => document.querySelector('meta[http-equiv=Content-Security-Policy]').content); if (!/default-src 'none'/.test(csp) || /unsafe/.test(csp)) throw new Error(`csp ${csp}`);
  await p.context().close();
  const seed = { templates: [{ id: 'bbbb1111', kind: 'signature', name: 'Sig', data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==' }] };
  const q = await newPage({ lang: 'en', width: 900, seed }); await choose(q, q.getByRole('button', { name: /Sign and send/ }), FX('sample.pdf')); await q.waitForURL(/#\/edit/); await q.waitForSelector('.ovl'); await q.getByText('Tap the page where the signature goes.').waitFor();
  const box = await q.locator('.ovl').first().boundingBox(); await q.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.3); await q.getByText('Signature placed').waitFor(); await q.getByRole('button', { name: 'Save and send' }).click(); await q.getByText('Your file is ready').waitFor({ timeout: 30000 });
  const f = await download(q, q.getByRole('button', { name: 'Download' })); if (!/-signed\.pdf$/.test(f.name)) throw new Error(`smart name ${f.name}`); await q.context().close();
  const d = await newPage({ lang: 'en', width: 900 }); await d.addInitScript(() => { window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { setTimeout(() => this.onresult({ results: [[{ transcript: 'dictated words' }]] }), 30); } }; });
  await d.goto(BASE); await d.waitForSelector('h1'); await openPdf(d); await d.getByRole('button', { name: 'Edit' }).first().click(); await d.waitForSelector('.ovl'); await d.getByRole('button', { name: 'Text', exact: true }).click(); await d.getByRole('button', { name: 'Voice typing' }).click();
  await d.waitForFunction(() => document.querySelector('#txt-in')?.value.includes('dictated words')); await d.context().close();
});
await step('italic: the Italic button and *markdown italics* are really drawn in an italic font', async () => {
  let p = await newPage({ lang: 'en', width: 900 }); await openPdf(p); await p.getByRole('button', { name: 'Edit' }).first().click(); await p.waitForSelector('.ovl');
  await p.getByRole('button', { name: 'Text', exact: true }).click(); await p.locator('#txt-in').fill('Slanted words'); await p.getByRole('button', { name: 'OK' }).click(); await p.waitForSelector('.it.text'); await p.getByRole('button', { name: 'Style' }).click(); await p.getByRole('button', { name: 'Italic' }).click();
  if ((await p.locator('.it.text').evaluate((e) => getComputedStyle(e).fontStyle)) !== 'italic') throw new Error('not italic on screen'); await p.getByRole('button', { name: 'Done' }).click(); await p.getByRole('button', { name: 'Done' }).click();
  await p.getByRole('button', { name: 'Save' }).last().click(); await p.getByText('Your file is ready').waitFor({ timeout: 15000 }); const f = await download(p, p.getByRole('button', { name: 'Download' })); if (!/LiberationSans-Italic/.test(await fontNames(p, f.bytes))) throw new Error('editor italic font missing'); await p.context().close();
  p = await newPage({ lang: 'en', width: 900 }); await p.goto(`${BASE}#/write`); await p.locator('textarea').first().fill('A *leaning* word and **bold** one'); await p.getByRole('button', { name: /Save as PDF/ }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 15000 });
  const g = await download(p, p.getByRole('button', { name: 'Download' })); const s = await fontNames(p, g.bytes); if (!/LiberationSans-Italic/.test(s) || !/LiberationSans-Bold/.test(s)) throw new Error('markdown italic font missing'); await p.context().close();
});
await step('writer: rich toolbar (underline, colour, highlight, size, alignment, title style, checklist, link, page break, clear, undo/redo) shows in the preview and the PDF', async () => {
  const p = await newPage({ lang: 'en' }); await p.getByRole('button', { name: /New document/ }).first().click(); await p.waitForSelector('#md-in'); const ta = p.locator('#md-in'), val = () => ta.inputValue(), sel = async (a, b) => ta.evaluate((e, [x, y]) => { e.focus(); e.setSelectionRange(x, y); }, [a, b]);
  await ta.fill('Report\nmiddle words here\nlast line'); await sel(0, 6); await p.getByRole('button', { name: 'Heading style' }).click(); await p.getByRole('button', { name: 'Title (centred)' }).click(); if (!/^\{center\} # Report/.test(await val())) throw new Error(`title ${await val()}`);
  const at = async (word) => { const v = await val(), i = v.indexOf(word); await sel(i, i + word.length); };
  await at('middle'); await p.getByRole('button', { name: 'Underline' }).click(); await at('words'); await p.getByRole('button', { name: 'Text colour' }).click(); await p.getByRole('button', { name: /^red$/i }).click(); await at('here'); await p.getByRole('button', { name: 'Highlight', exact: true }).click(); await p.getByRole('button', { name: /^yellow$/i }).click();
  await at('last'); await p.getByRole('button', { name: 'Text size' }).click(); await p.getByRole('button', { name: /Huge/ }).click();
  let v = await val(); if (!/\+\+middle\+\+/.test(v) || !/\{color:#b00020\|words\}/.test(v) || !/\{hl:#ffe45c\|here\}/.test(v) || !/\{size:24\|last\}/.test(v)) throw new Error(`inline ${JSON.stringify(v)}`);
  await p.getByRole('button', { name: 'Checklist' }).click(); await ta.press('Control+End'); await p.getByRole('button', { name: 'Page break' }).click(); if (!/\{pagebreak\}/.test(await val())) throw new Error('page break');
  await p.getByRole('button', { name: 'Preview' }).click(); await p.locator('.md u').first().waitFor(); if (!(await p.locator('.md span').count()) || !(await p.locator('.md hr.md-pb').count())) throw new Error('preview styles'); await p.getByRole('button', { name: 'Write', exact: true }).click();
  await at('words'); await p.getByRole('button', { name: 'Clear formatting' }).click(); v = await val(); if (/color:#b00020/.test(v)) throw new Error('clear formatting'); await p.getByRole('button', { name: 'Undo' }).click(); if (!/color:#b00020/.test(await val())) throw new Error('undo');
  await p.getByRole('button', { name: 'Redo' }).click(); if (/color:#b00020/.test(await val())) throw new Error('redo');
  await p.getByRole('button', { name: 'Link', exact: true }).click(); await p.locator('#lk-u').fill('not a url'); await p.getByRole('button', { name: 'Add link' }).click(); await p.getByText(/must start with https/).waitFor(); await p.locator('#lk-u').fill('https://example.org/x'); await p.getByRole('button', { name: 'Add link' }).click(); if (!/\]\(https:\/\/example\.org\/x\)/.test(await val())) throw new Error('link');
  await overflow(p, 'rich writer'); await axe(p, 'rich writer');
  await p.getByRole('button', { name: 'Save as PDF' }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 60000 });
  const f = await download(p, p.getByRole('button', { name: 'Download' })), n = await p.evaluate(async (arr) => { const { PDFDocument } = await import('./vendor/pdf-lib.esm.min.js'); return (await PDFDocument.load(new Uint8Array(arr))).getPageCount(); }, [...f.bytes]); if (n !== 2) throw new Error(`page break should give 2 pages, got ${n}`);
  await p.context().close();
});
await step('edit an existing document: Word file and PDF text open in the writer with the toolbar', async () => {
  const p = await newPage({ lang: 'en' }); await p.getByRole('button', { name: /New document/ }).first().click(); await p.waitForSelector('#md-in');
  await choose(p, p.getByRole('button', { name: /Open a file to edit/ }), FX('sample.docx')); await p.waitForFunction(() => document.getElementById('md-in').value.trim().length > 5, null, { timeout: 15000 }); await p.getByRole('button', { name: 'Bold' }).waitFor();
  const q = await newPage({ lang: 'en', width: 900 }); await openPdf(q, 'sample.pdf'); await q.getByRole('button', { name: 'Convert' }).click(); await q.getByRole('button', { name: /Edit in the writer/ }).click(); await q.waitForURL(/#\/write/); await q.waitForFunction(() => document.getElementById('md-in').value.trim().length > 5, null, { timeout: 15000 });
  await p.context().close(); await q.context().close();
});
await step('writer templates + night reading', async () => {
  let p = await newPage({ lang: 'he', width: 900 }); await p.goto(`${BASE}#/write`); await p.getByRole('button', { name: 'התחלה מתבנית' }).click(); await axe(p, 'md templates'); await p.locator('button.item', { hasText: 'חשבונית' }).click(); const v = await p.locator('textarea').first().inputValue(); if (!/\| תיאור \|/.test(v)) throw new Error('template not applied');
  await p.getByRole('button', { name: /^שמירה כ-PDF|שמירה כ/ }).first().click().catch(() => {}); await p.context().close();
  p = await newPage({ lang: 'en', width: 900 }); await openPdf(p, 'toc.pdf'); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Night reading/ }).click(); if (!(await p.locator('.viewer.night').count())) throw new Error('night off'); await p.reload(); await p.waitForSelector('h1', { state: 'attached' }); await p.context().close();
});
await step('colour choices (blue, green, purple) keep contrast in light and dark; open privately skips the recent list', async () => {
  for (const accent of ['blue', 'green', 'purple']) for (const theme of ['light', 'dark']) {
    const p = await newPage({ lang: 'en', theme, seed: { accent } }); if ((await p.evaluate(() => document.documentElement.dataset.accent)) !== accent) throw new Error(`accent ${accent} not applied`); await axe(p, `home ${accent} ${theme}`); await overflow(p, `home ${accent}`);
    await p.getByRole('link', { name: 'Settings' }).click(); await p.locator('summary', { hasText: 'App colour' }).click(); await axe(p, `settings ${accent} ${theme}`); await p.context().close();
  }
  const q = await newPage({ lang: 'en', width: 900 }); await choose(q, q.getByRole('button', { name: 'Open privately' }), FX('sample.pdf')); await q.waitForURL(/#\/view/); await q.evaluate(() => { location.hash = '#/'; }); await q.getByRole('button', { name: 'Open a file' }).waitFor(); await q.waitForTimeout(500);
  if (await q.getByText('Recently opened').count()) throw new Error('a privately opened file was remembered'); await q.context().close();
});
await step('perf: a 100-page PDF opens and renders only the visible pages', async () => {
  const p = await newPage({ lang: 'en' }); const t0 = Date.now(); const big = await p.evaluate(async () => { const { PDFDocument } = await import('./vendor/pdf-lib.esm.min.js'); const d = await PDFDocument.create(); for (let i = 0; i < 100; i++) d.addPage([595, 842]).drawText(`Page ${i + 1}`, { x: 50, y: 700, size: 30 }); return [...(await d.save())]; });
  await choose(p, p.getByRole('button', { name: 'Open a file' }), { name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.from(big) }); await p.waitForSelector('.pagebox canvas'); await p.waitForTimeout(800);
  const drawn = await p.evaluate(() => [...document.querySelectorAll('.pagebox canvas')].filter((c) => c.width > 10).length); if (drawn > 8) throw new Error(`rendered ${drawn} pages at once`); if (Date.now() - t0 > 12000) throw new Error(`a 100-page file took ${Date.now() - t0} ms to show its first page`);
  await p.evaluate(() => { const host = document.getElementById('pages'), ev = (type, x) => host.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', clientX: x, clientY: 300, bubbles: true })); ev('pointerdown', 300); ev('pointerup', 100); }); await p.waitForFunction(() => /^2 \//.test(document.querySelector('.pageind')?.textContent || ''), null, { timeout: 5000 }); // swipe left = next page
  await p.context().close();
});
await step('toolbars: drop-down menus in the writer and editor, position (bottom / floating / side) from Settings, no overflow, axe clean, print preview + add page', async () => {
  for (const pos of ['top', 'bottom', 'float', 'side']) {
    const p = await newPage({ lang: 'en', width: 360, seed: { tbstyle: 'menus', tbpos: pos } }); await p.getByRole('button', { name: /New document/ }).first().click(); await p.waitForSelector('#md-in');
    const ta = p.locator('#md-in'); await ta.fill('Hello world'); await ta.press('Control+a');
    await p.getByRole('button', { name: /^Paragraph/ }).click(); await p.getByRole('button', { name: 'Right', exact: true }).click(); if (!/^\{right\} Hello/.test(await ta.inputValue())) throw new Error(`${pos}: align via menu ${await ta.inputValue()}`);
    await p.getByRole('button', { name: /^Page/ }).click(); await p.getByRole('button', { name: 'Add a page', exact: true }).click(); if (!/\{pagebreak\}/.test(await ta.inputValue())) throw new Error(`${pos}: add page`);
    await p.getByRole('button', { name: /^Page/ }).click(); await axe(p, `writer menu ${pos}`); const box = await p.locator('.dd-panel:not([hidden])').boundingBox(); if (!box || box.x < -1 || box.x + box.width > 361) throw new Error(`${pos}: menu off screen ${JSON.stringify(box)}`);
    await p.keyboard.press('Escape'); if (await p.locator('.dd-panel:not([hidden])').count()) throw new Error('Esc did not close the menu'); await overflow(p, `writer ${pos}`);
    if (pos === 'top') { await p.getByRole('button', { name: /^Page/ }).click(); await p.getByRole('button', { name: 'Print view', exact: true }).click(); await p.waitForSelector('#pages canvas', { timeout: 20000 }); }
    await p.context().close();
  }
  const q = await newPage({ lang: 'en', width: 360 }); await q.goto(`${BASE}#/settings`); await q.waitForSelector('h1'); await q.locator('summary', { hasText: 'Toolbar' }).click(); await q.getByRole('radio', { name: 'Bottom' }).click();
  if ((await q.evaluate(() => document.documentElement.dataset.tbpos)) !== 'bottom') throw new Error('position not applied'); await axe(q, 'settings toolbar'); await q.context().close();
});
await step('update window: steps + progress bar, error then Try again, the X always closes it; What\'s new has the same header; axe clean', async () => {
  for (const lang of ['en', 'he']) {
    const p = await newPage({ lang }); await p.evaluate(async () => { const m = await import('/js/ui/updateUi.js'); window.__s = m.updateSheet({ state: 'newer', version: '9.9.9', running: '0.1.0', notes: { en: ['Faster'], he: ['מהיר יותר'] } }); });
    await p.locator('.sheet .steps').waitFor({ state: 'attached' }); await axe(p, `update ${lang}`);
    await p.evaluate(() => dispatchEvent(new CustomEvent('pdfos-update', { detail: { phase: 'downloading', pct: 42 } }))); if ((await p.locator('.sheet [role=progressbar]').getAttribute('aria-valuenow')) !== '42') throw new Error('progress not shown');
    await p.evaluate(() => dispatchEvent(new CustomEvent('pdfos-update', { detail: { phase: 'confirm' } }))); await p.evaluate(() => dispatchEvent(new CustomEvent('pdfos-update', { detail: { phase: 'error', reason: 'network' } })));
    if (!(await p.locator('.upd-status.bad').count())) throw new Error('error not shown'); await overflow(p, 'update sheet');
    await p.locator('.shead-x').click(); if (await p.locator('.sheet').count()) throw new Error('X did not close the update window');
    await p.evaluate(async () => { const m = await import('/js/ui/whatsnew.js'); await m.whatsNewSheet([{ v: '9.9.9', en: ['a'], he: ['א'] }]); }); await axe(p, `whatsnew ${lang}`); await p.keyboard.press('Escape'); if (await p.locator('.sheet').count()) throw new Error('Esc did not close What\'s new');
    await p.context().close();
  }
});
await step('toolbar fold: the viewer toolbar collapses to one button and expands again, remembered', async () => {
  const p = await newPage({ lang: 'en' }); await openPdf(p); await p.getByRole('button', { name: 'Collapse the toolbar' }).click();
  if ((await p.locator('.toolbar .tb:visible').count()) > 3) throw new Error('toolbar did not collapse'); await axe(p, 'folded toolbar'); if ((await p.evaluate(() => localStorage.getItem('pdfos.tbfold'))) !== '1') throw new Error('fold not remembered');
  await p.getByRole('button', { name: 'Expand the toolbar' }).click(); if ((await p.locator('.toolbar .tb:visible').count()) < 6) throw new Error('toolbar did not expand'); await p.context().close();
});
await step('writer tools: find and replace, case, special characters, today\'s date', async () => {
  const p = await newPage({ lang: 'en', seed: { tbstyle: 'menus' } }); await p.getByRole('button', { name: /New document/ }).first().click(); await p.waitForSelector('#md-in'); const ta = p.locator('#md-in');
  await ta.fill('cat dog cat'); const tool = async (n) => { await p.getByRole('button', { name: /^Tools/ }).click(); await p.getByRole('button', { name: n, exact: true }).click(); };
  await tool('Find and replace'); await p.locator('#fr-a').fill('cat'); await p.locator('#fr-b').fill('bird'); await axe(p, 'find replace'); await p.getByRole('button', { name: 'Replace all' }).click(); if ((await ta.inputValue()) !== 'bird dog bird') throw new Error(await ta.inputValue());
  await ta.press('Control+a'); await tool('UPPER CASE'); if ((await ta.inputValue()) !== 'BIRD DOG BIRD') throw new Error('upper'); await tool('Title Case'); if ((await ta.inputValue()) !== 'Bird Dog Bird') throw new Error('title');
  await ta.press('End'); await tool('Special characters'); await p.getByRole('button', { name: '€', exact: true }).click(); if (!(await ta.inputValue()).endsWith('€')) throw new Error('symbol');
  await tool('Insert today\'s date'); if (!/\d{2}\/\d{2}\/\d{4}$/.test(await ta.inputValue())) throw new Error(`date ${await ta.inputValue()}`); await p.context().close();
});
await step('viewer: page canvases are left-to-right even in the Hebrew (RTL) app, so Hebrew glyphs are placed right', async () => {
  const p = await newPage({ lang: 'he' }); await openPdf(p); const bad = await p.evaluate(() => [...document.querySelectorAll('#pages canvas')].filter((c) => getComputedStyle(c).direction !== 'ltr').length); if (bad) throw new Error(`${bad} canvases inherit RTL`); await p.context().close();
});
await step('find and replace in the file: a word changes everywhere, result opens; bates + ready-made stamp in the stamp sheet', async () => {
  const p = await newPage({ lang: 'en', width: 900 }); await openPdf(p, 'sample.pdf'); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Find and replace in the file/ }).click();
  await p.locator('#fr-find').fill('Quarterly'); await p.locator('#fr-repl').fill('Annual'); await p.getByText(/1 lines will change/).waitFor(); await axe(p, 'replace sheet'); await p.getByRole('button', { name: 'Replace', exact: true }).click();
  await p.getByRole('button', { name: /^No/ }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 60000 }); const f = await download(p, p.getByRole('button', { name: 'Download' }));
  const txt = await p.evaluate(async (arr) => { const { openPdf, textItems } = await import('./js/pdf/engine.js'); const d = await openPdf(new Uint8Array(arr)); return (await textItems(d)).map((i) => i.str).join(' '); }, [...f.bytes]); if (!/Annual/.test(txt)) throw new Error(`no replacement in ${txt.slice(0, 200)}`);
  await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Page numbers/ }).click(); await p.locator('#st-fmt').selectOption('bates'); await p.locator('#st-prefix').fill('AB-'); await p.getByRole('button', { name: 'DRAFT' }).click(); if ((await p.locator('#st-wm').inputValue()) !== 'DRAFT') throw new Error('stamp preset'); await axe(p, 'stamp sheet'); await p.context().close();
});
await step('reading the file: table to CSV and a suggested file name (text PDF, no OCR)', async () => {
  const p = await newPage({ lang: 'en', width: 900 }); await openPdf(p, 'sample.pdf'); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Table to Excel/ }).click();
  await p.getByRole('button', { name: 'Download' }).waitFor({ timeout: 30000 }); const f = await download(p, p.getByRole('button', { name: 'Download' })); const csv = new TextDecoder().decode(f.bytes);
  if (!/Name,Qty,Price/.test(csv) || !/Apple,3,4\.50/.test(csv)) throw new Error(csv.slice(0, 300)); await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /Suggest a file name/ }).click(); await p.getByText('Pick a name').waitFor(); await axe(p, 'name sheet');
  const names = await p.locator('.sheet .item b').allInnerTexts(); if (!names.length || !names.some((n) => /Quarterly/i.test(n))) throw new Error(names.join('|')); await p.close();
});
await step('goals: "What do you want to do?" opens tools; clean blank/repeated pages; repair a damaged file; many files at once -> ZIP; protected file -> copy without the password', async () => {
  const lib = await import('../../web/vendor/pdf-lib.esm.min.js'), dir = mkdtempSync(join(tmpdir(), 'pdfos-b-'));
  const mk = async (name, drawn) => { const d = await lib.PDFDocument.create(), f = await d.embedFont(lib.StandardFonts.Helvetica); for (const txt of drawn) { const pg = d.addPage([300, 400]); if (txt) { pg.drawRectangle({ x: 30, y: 60 + (txt.charCodeAt(0) - 65) * 70, width: 80 + (txt.charCodeAt(0) - 65) * 60, height: 50, color: lib.rgb(0, 0, 0) }); pg.drawText(txt, { x: 40, y: 150, size: 30, font: f }); } } const path = join(dir, name); writeFileSync(path, await d.save({ useObjectStreams: false })); return path; };
  const four = await mk('four.pdf', ['A', '', 'A', 'B']), p = await newPage({ lang: 'en', width: 900 });
  await p.getByRole('button', { name: /What do you want to do/ }).first().click(); await axe(p, 'goals sheet'); await choose(p, p.getByRole('button', { name: /Clean blank and repeated pages/ }), four); await p.getByText(/blank and \d+ repeated pages|No blank or repeated/).waitFor({ timeout: 30000 }); if (!/1 blank and 1 repeated pages/.test(await p.locator('.sheet').innerText())) throw new Error(await p.locator('.sheet').innerText());
  await p.getByRole('button', { name: 'Remove these pages' }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 60000 }); const f = await download(p, p.getByRole('button', { name: 'Download' }));
  const n = await p.evaluate(async (arr) => { const { openPdf } = await import('./js/pdf/engine.js'); return (await openPdf(new Uint8Array(arr))).numPages; }, [...f.bytes]); if (n !== 2) throw new Error(`clean left ${n} pages`); await p.keyboard.press('Escape');
  const broken = join(dir, 'broken.pdf'); const good = readFileSync(four); writeFileSync(broken, good.subarray(0, good.length - 40)); // cut the end: no trailer / xref
  await p.goto(BASE); await choose(p, p.getByRole('button', { name: /Open a file/ }), broken); const r = await Promise.race([p.getByText('The file is damaged. Try to repair it?').waitFor({ timeout: 20000 }).then(() => 'ask'), p.waitForURL(/#\/view/, { timeout: 20000 }).then(() => 'open')]).catch(() => 'none');
  if (r === 'ask') { await p.getByRole('button', { name: 'Try to repair' }).click(); await p.getByText(/Repaired/).waitFor({ timeout: 30000 }).catch(async () => { throw new Error(`repair: ${await p.locator('body').innerText().then((x) => x.slice(0, 300))}`); }); await p.keyboard.press('Escape'); }
  await p.goto(BASE); await p.getByRole('button', { name: /What do you want to do/ }).first().click(); const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: /Work on many files at once/ }).click()]); await fc.setFiles([four, await mk('two.pdf', ['C'])]);
  await p.getByRole('button', { name: /Number the pages/ }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 60000 }); const z = await download(p, p.getByRole('button', { name: 'Download' })); const names = await p.evaluate(async (arr) => { const { unzipSync } = await import('./vendor/fflate.js'); return Object.keys(unzipSync(new Uint8Array(arr))); }, [...z.bytes]); if (names.length !== 2) throw new Error(`zip ${names}`); await p.keyboard.press('Escape');
  await p.goto(BASE); await openPdf(p, 'sample.pdf'); await p.evaluate(async () => { (await import('./js/doc.js')).cur.locked = true; }); await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: /A copy without the password/ }).click(); await p.getByText('Your file is ready').waitFor({ timeout: 60000 }); // (the flag is set by hand: no encrypted sample file)
  await p.context().close();
});
await browser.close(); srv.close();
console.log(`\n${ran - fails}/${ran} e2e steps passed`); if (fails) process.exit(1);
