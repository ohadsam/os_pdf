// Screenshots of every screen in he + en (from the real app on the sample files). Usage: node tests/e2e/journey.mjs <dir>
// GUIDE_DIR=web/art/guide also writes the compact JPEGs the in-app guide shows (<lang>-<step>.jpg). Never edited by hand.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderScene, toY4M } from '../helpers/scene.js';
import { serve } from '../../scripts/serve.mjs';
const out = process.argv[2] || '.tmp/journey', guide = process.env.GUIDE_DIR; mkdirSync(out, { recursive: true }); if (guide) mkdirSync(guide, { recursive: true });
const srv = await serve('web', 8741), browser = await chromium.launch(), BASE = 'http://localhost:8741/';
const y4m = join(mkdtempSync(join(tmpdir(), 'pdfos-cam-')), 'cam.y4m'); writeFileSync(y4m, toY4M(renderScene({ quad: [{ x: 240, y: 25 }, { x: 570, y: 45 }, { x: 620, y: 575 }, { x: 180, y: 555 }] }), 20));
const camBrowser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${y4m}`] });
const SIG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const seed = { templates: [{ id: 'aaaa1111', kind: 'text', name: 'Name', field: 'name', value: 'Dana Levi' }, { id: 'aaaa2222', kind: 'text', name: 'Phone', field: 'phone', value: '050-1234567' }, { id: 'aaaa3333', kind: 'text', name: 'Mail', field: 'email', value: 'dana@example.com' }, { id: 'aaaa4444', kind: 'date', name: 'Date', field: 'date' }, { id: 'aaaa5555', kind: 'signature', name: 'Sig', data: SIG }] };
for (const lang of ['he', 'en']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 760 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), p = await ctx.newPage();
  await ctx.route('https://api.github.com/**', (r) => r.fulfill({ json: { name: 'v0.1.0 (build 1)', body: '' } }));
  await p.addInitScript(({ lang, seed, ver }) => { if (!localStorage.getItem('pdfos.lang')) { localStorage.setItem('pdfos.lang', lang); localStorage.setItem('pdfos.seenVersion', ver); localStorage.setItem('pdfos.theme', 'light'); localStorage.setItem('pdfos.templates', JSON.stringify(seed.templates)); } }, { lang, seed, ver: JSON.parse(readFileSync('web/version.json', 'utf8')).version });
  const shot = async (name, gid) => { await p.waitForTimeout(450); await p.screenshot({ path: `${out}/${lang}-${name}.png` }); if (guide && gid) await p.screenshot({ path: `${guide}/${lang}-${gid}.jpg`, type: 'jpeg', quality: 72 }); };
  const L = (he, en) => (lang === 'he' ? he : en), choose = async (btn, f) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]); await fc.setFiles(f); };
  await p.goto(BASE); await p.waitForSelector('h1'); await shot('01-home', 'open');
  await choose(p.getByRole('button', { name: L('פתיחת קובץ', 'Open a file') }), 'tests/fixtures/sample.pdf'); await p.waitForSelector('.pagebox canvas'); await p.waitForTimeout(500); await shot('02-viewer', 'read');
  await p.getByRole('button', { name: L('עריכה', 'Edit') }).first().click(); await p.waitForSelector('.ovl');
  await p.getByRole('button', { name: L('טקסט', 'Text') }).click(); await p.locator('#txt-in').fill(L('שלום, כאן אני', 'Hello, it is me')); await shot('03-text-sheet'); await p.getByRole('button', { name: L('אישור', 'OK') }).click(); await p.waitForSelector('.it.text'); await shot('04-editor', 'edit');
  await p.getByRole('button', { name: L('סיום', 'Done') }).click(); await p.getByRole('button', { name: L('חתימה', 'Signature') }).first().click(); await shot('05-signature-sheet'); await p.keyboard.press('Escape');
  await p.getByRole('button', { name: L('שמירה', 'Save') }).last().click(); await p.getByText(L('הקובץ מוכן', 'Your file is ready')).waitFor({ timeout: 15000 }); await shot('06-result', 'send'); await p.keyboard.press('Escape');
  await p.goto(`${BASE}#/convert`); await shot('07-convert', 'convert');
  await p.goto(`${BASE}#/templates`); await p.waitForSelector('h1'); await shot('08-templates', 'sign');
  await p.goto(BASE); await p.waitForSelector('h1'); await choose(p.getByRole('button', { name: L('פתיחת קובץ', 'Open a file') }), 'tests/fixtures/form.pdf'); await p.waitForSelector('.pagebox canvas');
  await p.getByRole('button', { name: L('עריכה', 'Edit') }).first().click(); await p.waitForSelector('.ovl'); await p.getByRole('button', { name: L('מילוי אוטומטי', 'Auto-fill') }).click(); await p.locator('.sug').first().waitFor({ timeout: 15000 }); await shot('09-autofill', 'templates');
  await p.keyboard.press('Escape'); await p.goto(`${BASE}#/settings`); await shot('10-settings', 'update'); await p.goto(`${BASE}#/about`); await shot('11-about'); await p.goto(`${BASE}#/guide`); await shot('12-guide');
  await p.goto(BASE); await p.waitForSelector('h1'); await choose(p.getByRole('button', { name: L('פתיחת קובץ', 'Open a file') }), 'tests/fixtures/sample.pdf'); await p.waitForSelector('.pagebox canvas'); await p.waitForTimeout(400);
  await p.getByRole('button', { name: L('הדפסה', 'Print') }).first().click(); await p.locator('#pr-per').selectOption('4'); await p.locator('#pr-color').selectOption('gray'); await shot('13-print', 'print'); await p.keyboard.press('Escape');
  await p.goto(`${BASE}#/search`); await p.locator('#q').fill(L('חתימה', 'sign')); await p.waitForTimeout(500); await shot('14-search', 'search');
  await p.goto(`${BASE}#/view`); await p.getByRole('button', { name: L('עריכה', 'Edit') }).first().click(); await p.waitForSelector('.ovl'); await p.getByRole('button', { name: L('טקסט', 'Text') }).click(); await p.locator('#txt-in').fill(L('שלום עולם\nHello', 'Hello world\nשלום')); await p.getByRole('button', { name: L('אישור', 'OK') }).click(); await p.waitForSelector('.it.text');
  await p.getByRole('button', { name: L('עיצוב', 'Style') }).click(); await p.getByRole('button', { name: L('מודגש', 'Bold') }).click(); await shot('15-style', 'style');
  await p.goto(BASE); await p.waitForSelector('h1'); await choose(p.getByRole('button', { name: L('פתיחת קובץ', 'Open a file') }), 'tests/fixtures/toc.pdf'); await p.waitForSelector('.pagebox canvas'); await p.getByRole('button', { name: L('ניווט', 'Navigate') }).click(); await p.waitForTimeout(400); await shot('16-nav', 'nav');
  await p.getByRole('button', { name: L('ניווט', 'Navigate') }).click(); await p.getByRole('button', { name: L('עוד', 'More') }).click(); await p.getByRole('button', { name: L('סידור עמודים', 'Organise pages') }).click(); await p.waitForSelector('.org-cell canvas'); await p.waitForTimeout(600); await shot('17-organize', 'pages');
  await p.goto(BASE); await p.waitForSelector('h1'); await choose(p.getByRole('button', { name: L('פתיחת קובץ', 'Open a file') }), 'tests/fixtures/sample.pdf'); await p.waitForSelector('.pagebox canvas'); await p.getByRole('button', { name: L('עריכה', 'Edit') }).first().click(); await p.waitForSelector('.ovl'); await p.getByRole('button', { name: L('סימון', 'Mark up') }).click(); await shot('18-mark', 'mark'); await p.keyboard.press('Escape');
  await p.goto(BASE); await p.waitForSelector('h1'); await choose(p.getByRole('button', { name: L('פתיחת קובץ', 'Open a file') }), 'tests/fixtures/acroform.pdf'); await p.waitForSelector('.pagebox canvas'); await p.getByRole('button', { name: L('עריכה', 'Edit') }).first().click(); await p.locator('.ff').first().waitFor(); await p.getByRole('textbox', { name: 'full_name' }).fill(L('דנה לוי', 'Dana Levi')); await p.getByRole('checkbox', { name: 'agree' }).click(); await shot('20-forms', 'forms');
  const cctx = await camBrowser.newContext({ viewport: { width: 390, height: 760 }, reducedMotion: 'reduce', serviceWorkers: 'block', permissions: ['camera'] }), c = await cctx.newPage();
  await c.addInitScript(({ lang, ver }) => { localStorage.setItem('pdfos.lang', lang); localStorage.setItem('pdfos.seenVersion', ver); localStorage.setItem('pdfos.theme', 'light'); localStorage.setItem('pdfos.tour', '1'); }, { lang, ver: JSON.parse(readFileSync('web/version.json', 'utf8')).version });
  await c.goto(`${BASE}#/scan`); await c.locator('.cam-frame.found').waitFor({ timeout: 20000 }); await c.waitForTimeout(600); await c.screenshot({ path: `${out}/${lang}-19-scan.png` }); if (guide) await c.screenshot({ path: `${guide}/${lang}-scan.jpg`, type: 'jpeg', quality: 72 });
  await c.locator('.shoot').click(); await c.getByRole('button', { name: /\(1\)/ }).click(); await c.locator('.scan-img').waitFor(); await c.waitForTimeout(500); await c.screenshot({ path: `${out}/${lang}-21-scan-result.png` }); await cctx.close();
  await ctx.close();
}
await browser.close(); await camBrowser.close(); srv.close(); console.log(`screens written to ${out}${guide ? ` and guide images to ${guide}` : ''}`);
