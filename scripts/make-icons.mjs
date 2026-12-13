// Renders web/icon.svg (+ icon-maskable.svg) to the PNG icons the manifest needs and the Android launcher mipmaps. Run after changing the SVGs.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const svgOf = (f) => readFileSync(f, 'utf8');
const browser = await chromium.launch(), page = await browser.newPage();
async function render(size, file, src) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px">${src.replace('<svg ', `<svg width="${size}" height="${size}" `)}</div></body>`);
  writeFileSync(file, await page.screenshot({ type: 'png', omitBackground: true })); console.log(file);
}
await render(192, 'web/icons/icon-192.png', svgOf('web/icon.svg')); await render(512, 'web/icons/icon-512.png', svgOf('web/icon.svg')); await render(512, 'web/icons/icon-maskable-512.png', svgOf('web/icon-maskable.svg'));
for (const [d, s] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) { mkdirSync(`android/app/src/main/res/mipmap-${d}`, { recursive: true }); await render(s, `android/app/src/main/res/mipmap-${d}/ic_launcher.png`, svgOf('web/icon.svg')); }
await browser.close();
