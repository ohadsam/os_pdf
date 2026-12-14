// Screenshots of every screen in he + en (from the real app on the sample files). Usage: node tests/e2e/journey.mjs <dir>
// GUIDE_DIR=web/art/guide also writes the compact JPEGs the in-app guide shows (<lang>-<step>.jpg). Never edited by hand.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { serve } from '../../scripts/serve.mjs';
const out = process.argv[2] || '.tmp/journey', guide = process.env.GUIDE_DIR; mkdirSync(out, { recursive: true }); if (guide) mkdirSync(guide, { recursive: true });
const srv = await serve('web', 8741), browser = await chromium.launch(), BASE = 'http://localhost:8741/';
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
  await p.goto(BASE); await p.waitForSelector('h1'); await p.getByRole('button', { name: L('סריקה ל-PDF', 'Scan to PDF') }).click(); await shot('19-scan', 'scan'); await p.keyboard.press('Escape');
  await ctx.close();
}
await browser.close(); srv.close(); console.log(`screens written to ${out}${guide ? ` and guide images to ${guide}` : ''}`);
