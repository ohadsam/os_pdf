// "Save as a new file" sheet: file name + WhatsApp / e-mail / SMS / other app / save. Used by the editor and the converters. UI only.
import { h } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { openSheet } from './sheet.js';
import { sendFile } from '../share.js';
import { toast, announce, baseName, fmtSize } from '../util.js';
import { isNative } from '../native.js';
import { buzz } from '../haptic.js';
import { anim } from './art.js';
/** "Preview" fold-out: first page of a PDF, or the first lines of a text-like file (txt, csv, md, html). Nothing for formats a browser cannot show (Word, Excel...). */
function previewOf(result) {
  const isPdf = result.mime === 'application/pdf', isText = /^text\//.test(result.mime) || /\.(txt|csv|md|html?)$/i.test(result.name); if (!isPdf && !isText) return null;
  const box = h('div', { class: 'preview' }), d = h('details', { class: 'preview-wrap' }, h('summary', null, icon('fView'), t('pv.title')), box); let done = false;
  d.addEventListener('toggle', async () => {
    if (!d.open || done) return; done = true;
    try {
      if (isText) { box.append(h('pre', { class: 'pv-text', dir: 'auto', tabindex: '0', role: 'region', 'aria-label': t('pv.title') }, new TextDecoder().decode(result.bytes.subarray(0, 4000)).slice(0, 1500) + (result.bytes.length > 1500 ? '\n…' : ''))); return; }
      const { openPdf, renderPage } = await import('../pdf/engine.js'), pdf = await openPdf(result.bytes), c = h('canvas', { class: 'pv-page', role: 'img', 'aria-label': t('pv.page', { n: 1, m: pdf.numPages }) }); await renderPage(pdf, 1, c, 300, 1);
      if (result.before) { // "before / after": the old first page under the new one, a slider reveals more of either
        const pdf0 = await openPdf(result.before, async () => null), c0 = h('canvas', { class: 'pv-page', role: 'img', 'aria-label': t('ba.before') }); await renderPage(pdf0, 1, c0, 300, 1); pdf0.destroy?.(); c.setAttribute('aria-label', t('ba.after'));
        const wrap = h('div', { class: 'ba' }, c0, c), rng = h('input', { type: 'range', min: 0, max: 100, value: 50, id: 'ba-range', 'aria-label': t('ba.slide'), oninput: (e) => { c.style.clipPath = `inset(0 0 0 ${e.target.value}%)`; } }); c.style.clipPath = 'inset(0 0 0 50%)';
        box.append(wrap, h('div', { class: 'ba-row' }, h('span', { class: 'muted' }, t('ba.before')), rng, h('span', { class: 'muted' }, t('ba.after'))), h('p', { class: 'muted' }, t('pv.page', { n: 1, m: pdf.numPages }))); pdf.destroy?.(); return;
      }
      box.append(c, h('p', { class: 'muted' }, t('pv.page', { n: 1, m: pdf.numPages }))); pdf.destroy?.();
    } catch { box.append(h('p', { class: 'muted' }, t('pv.none'))); }
  });
  return d;
}
/** result = {bytes, name, mime}; opts.openable: offer "Open" (PDF only). */
export function resultSheet(result, { title = t('res.title'), onOpen, onPrint } = {}) {
  const ext = /\.[a-z0-9]+$/i.exec(result.name)?.[0] || '', nameIn = h('input', { type: 'text', value: baseName(result.name), id: 'res-name', 'aria-label': t('res.name'), autocomplete: 'off', maxlength: 80 });
  const cur = () => `${baseName(nameIn.value)}${ext}`;
  const go = async (target, close) => {
    const r = await sendFile({ name: cur(), mime: result.mime, bytes: result.bytes, target, subject: cur(), text: t('res.msg', { name: cur() }) });
    const m = { shared: 'res.shared', native: target === 'save' ? 'res.saved' : 'res.opened', saved: 'res.saved', downloaded: 'res.downloaded', failed: 'res.failed' }[r];
    toast(t(r === 'native' && target === 'save' ? 'res.saved' : m)); announce(t(m)); buzz(r === 'failed' ? 'warn' : 'ok'); if (r !== 'failed' && target !== 'save') close();
  };
  return openSheet((close) => [
    anim('sent-check'), h('h2', null, title), h('p', { class: 'note good' }, t('res.done', { name: result.name, size: fmtSize(result.bytes.length) })),
    previewOf(result), h('label', { class: 'f', for: 'res-name' }, t('res.name'), nameIn),
    h('div', { class: 'grid2', role: 'group', 'aria-label': t('res.send') },
      ...[['whatsapp', 'wa', 'res.wa'], ['email', 'mail', 'res.mail'], ['sms', 'sms', 'res.sms'], ['any', '', 'res.any']].map(([tg, c, k]) => h('button', { class: `gbtn ${c}`, type: 'button', onclick: () => go(tg, close) }, icon(tg === 'any' ? 'share' : tg === 'email' ? 'mail' : tg), t(k)))),
    result.mime === 'application/pdf' && h('div', { class: 'seg', role: 'group', 'aria-label': t('res.next') }, h('span', { class: 'muted' }, t('res.next')),
      ...[...(result.bytes.length > 3e5 ? [['download', 'cp.title', async (go2) => { const { shrinkSheet } = await import('./pagetools.js'); go2('/view'); setTimeout(shrinkSheet, 50); }]] : []), ['sign', 'e.sign', async (go2) => { const { cur: c } = await import('../doc.js'); c.signFlow = true; go2('/edit'); }]]
        .map(([ic, k, fn]) => h('button', { class: 'chip', type: 'button', onclick: async () => { close(); const { openDoc } = await import('../doc.js'), { go: go2 } = await import('../router.js'); try { await openDoc(cur(), result.bytes, async () => null); await fn(go2); } catch { toast(t('err.broken')); } } }, icon(ic), t(k)))),
    !isNative() && h('p', { class: 'muted' }, t('res.browserNote')),
    h('div', { class: 'actions' },
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => go('save', close) }, icon('download'), t(isNative() ? 'res.save' : 'res.download')),
      onOpen && h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => { close(); onOpen(cur()); } }, icon('open'), t('res.open')),
      onPrint && h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => { close(); onPrint(cur()); } }, icon('print'), t('res.print')),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close'))),
  ], { label: title });
}
