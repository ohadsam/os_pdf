// A QR code for any text or link: put it on the page being edited (editor button) or make a ready-to-print page of it. Made on the device with our own generator.
import { h, toast } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { openSheet } from './sheet.js';
import { qrMatrix, drawQr } from '../qr.js';
/** @param {(dataUrl:string, text:string)=>void} onUse called with a PNG data URL of the code */
export function qrSheet(onUse, label = 'qrp.use') {
  const inp = h('textarea', { id: 'qrp-text', rows: 3, maxlength: 200, dir: 'ltr', 'aria-label': t('qrp.text'), placeholder: t('qrp.text') }), c = h('canvas', { class: 'qr', role: 'img', 'aria-label': t('qr.label') }); let ok = false;
  const paint = () => { const v = inp.value.trim(); ok = false; c.hidden = true; if (!v) return; try { drawQr(c, qrMatrix(v, 'M'), 8); c.hidden = false; ok = true; } catch { /* too long */ } };
  inp.addEventListener('input', paint);
  openSheet((close) => [h('h2', null, t('qrp.title')), h('p', { class: 'muted' }, t('qrp.hint')), h('label', { class: 'f', for: 'qrp-text' }, t('qrp.text'), inp), c, h('div', { class: 'actions' },
    h('button', { class: 'btn btn-primary', type: 'button', id: 'qrp-use', onclick: () => { if (!ok) { toast(t(inp.value.trim() ? 'qrp.long' : 'qrp.empty')); return; } close(); onUse(c.toDataURL('image/png'), inp.value.trim()); } }, icon('scan'), t(label)), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('qrp.title') });
}
/** Hub version: a print-ready A4 page with the code and its text under it. */
export function qrOnPageFlow() {
  qrSheet(async (url, text) => {
    const { run } = await import('./viewer.js'); run(t('mk.making'), async () => {
      const { imagesToPdf } = await import('../pdf/build.js'), c = document.createElement('canvas'); c.width = 1654; c.height = 2339; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; }); g.imageSmoothingEnabled = false; g.drawImage(im, 227, 400, 1200, 1200); g.fillStyle = '#111'; g.textAlign = 'center'; g.font = '56px sans-serif'; g.fillText(text.length > 60 ? `${text.slice(0, 57)}...` : text, c.width / 2, 1760, 1400);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png')); return { bytes: await imagesToPdf([{ bytes: new Uint8Array(await blob.arrayBuffer()), type: 'image/png', page: [595.28, 841.89] }]), name: `${t('qrp.name')}.pdf`, mime: 'application/pdf' };
    }, true);
  }, 'mk.make');
}
