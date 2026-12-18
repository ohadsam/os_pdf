// "Check this device": runs the small capability checks on the phone itself (camera, share, voices, touch...) plus two heavier optional tests (draw a PDF page, read text with OCR) and shows a copyable result. Nothing leaves the device.
import { h, toast } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { openSheet } from './sheet.js';
import { checkList, runChecks } from '../pdf/devicecheck.js';
const heavy = async () => { // render a generated PDF page, then OCR a generated picture
  const out = []; const t0 = performance.now();
  try { const { blocksToPdf } = await import('../pdf/build.js'), { parseMd } = await import('../convert/markdown.js'), { openPdf, renderPage } = await import('../pdf/engine.js'), pdf = await openPdf(await blocksToPdf(parseMd('# Test\n\nHello pdfOS', {}))), c = document.createElement('canvas'); await renderPage(pdf, 1, c, 400, 1); out.push(['render', c.width > 10 ? `ok (${Math.round(performance.now() - t0)} ms)` : 'no']); pdf.destroy?.(); } catch { out.push(['render', 'no']); }
  const t1 = performance.now();
  try { const c = document.createElement('canvas'); c.width = 600; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 160); g.fillStyle = '#000'; g.font = 'bold 72px sans-serif'; g.fillText('Hello 2026', 30, 105); const blob = await new Promise((r) => c.toBlob(r, 'image/png')), { recognize } = await import('../convert/ocr.js'), txt = (await recognize([blob], { langs: 'eng' }))[0] || ''; out.push(['ocr', /hello/i.test(txt) ? `ok (${Math.round(performance.now() - t1)} ms)` : `read "${txt.trim().slice(0, 20)}"`]); } catch { out.push(['ocr', 'no']); }
  return out;
};
export async function deviceCheckSheet() {
  const list = h('dl', { class: 'kv', id: 'dc-list' }), note = h('p', { class: 'muted', role: 'status' }, t('dc.running')); let rows = [];
  const show = () => { while (list.firstChild) list.firstChild.remove(); for (const [k, v] of rows) list.append(h('dt', null, t(`dc.${k}`)), h('dd', { class: /^ok/.test(v) ? 'ok' : v === '?' ? '' : 'bad' }, `${/^ok/.test(v) ? '✓ ' : v === '?' ? '' : '✗ '}${v}`)); };
  const text = () => ['pdfOS device check', ...rows.map(([k, v]) => `${k}: ${v}`)].join('\n');
  openSheet((close) => [h('h2', null, t('dc.title')), h('p', { class: 'muted' }, t('dc.hint')), note, list, h('div', { class: 'actions' },
    h('button', { class: 'btn btn-ghost', type: 'button', id: 'dc-heavy', onclick: async (e) => { const btn = e.currentTarget; btn.disabled = true; note.textContent = t('dc.heavy'); rows = rows.filter(([k]) => k !== 'render' && k !== 'ocr').concat(await heavy()); show(); note.textContent = t('dc.done'); btn.disabled = false; } }, icon('wand'), t('dc.deep')),
    h('button', { class: 'btn btn-primary', type: 'button', id: 'dc-copy', onclick: async () => { try { await navigator.clipboard.writeText(text()); toast(t('hl.copied')); } catch { toast(t('pc.denied')); } } }, icon('copy'), t('hl.copy')),
    h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('dc.title') });
  rows = await runChecks(checkList()); show(); note.textContent = t('dc.done'); void getLanguage;
  window.__deviceCheck = () => text(); // read by the problem report
}
