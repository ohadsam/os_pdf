// "Recognise text" for scanned pages: runs OCR on pictures, then opens the result as an editable document in the writer (from there: PDF, Word, HTML...). Shared by the viewer and the scanner.
import { h, toast } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { openSheet } from './sheet.js';
import { recognize, ocrToMarkdown } from '../convert/ocr.js';
import { setDraft } from './compose.js';
import { go } from '../router.js';
import { buzz } from '../haptic.js';
/** getBlobs(onProgress) -> Promise<Blob[]>; runs OCR with a progress sheet and a Cancel button, then opens the writer. */
export async function ocrFlow(name, getBlobs) {
  let stop = false; const bar = h('i'), label = h('p', { class: 'muted', role: 'status' }, t('ocr.preparing'));
  const s = openSheet((close) => [h('h2', null, t('ocr.title')), label, h('div', { class: 'progress', role: 'progressbar', 'aria-label': t('ocr.title') }, bar), h('p', { class: 'muted' }, t('ocr.slow')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { stop = true; close(); } }, t('cancel'))], { label: t('ocr.title') });
  try {
    const blobs = await getBlobs(), pages = await recognize(blobs, { langs: getLanguage() === 'he' ? 'heb+eng' : 'eng+heb', shouldStop: () => stop, onProgress: (i, n) => { bar.style.inlineSize = `${Math.round((i / n) * 100)}%`; label.textContent = t('ocr.page', { n: i, m: n }); } });
    s.close(); const text = ocrToMarkdown(pages); if (!text.trim()) { toast(t('ocr.none')); return; }
    setDraft({ name: `${name.replace(/\.[^.]+$/, '')} (OCR)`, text, images: {} }); buzz('ok'); go('/write');
  } catch (e) { s.close(); if (!stop && e.message !== 'cancelled') toast(t('ocr.fail')); }
}
