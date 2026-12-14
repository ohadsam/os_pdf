// Recognise text in pictures of pages (OCR) with the vendored Tesseract engine (WebAssembly, in a Worker, language data shipped in the app: Hebrew + English). Nothing leaves the device.
/** Paragraph text from OCR output: lines of one paragraph are joined, paragraphs are separated by a blank line, pages by a rule when there are several. Pure. */
export function ocrToMarkdown(pages) {
  const one = (t) => String(t || '').replace(/\r/g, '').split(/\n\s*\n/).map((p) => p.split('\n').map((l) => l.trim()).filter(Boolean).join(' ')).filter(Boolean).join('\n\n');
  return pages.map(one).filter(Boolean).join('\n\n---\n\n');
}
const at = (p) => new URL(p, import.meta.url).href;
/** blobs: picture Blobs. langs: 'heb+eng' | 'eng' | 'heb'. onProgress(done, total). shouldStop() -> true cancels. Returns one text per picture. */
export async function recognize(blobs, { langs = 'heb+eng', onProgress, shouldStop } = {}) {
  const { createWorker } = (await import('../../vendor/tesseract/tesseract.esm.min.js')).default;
  const worker = await createWorker(langs, 1, { workerPath: at('../../vendor/tesseract/worker.min.js'), corePath: at('../../vendor/tesseract/core/'), langPath: at('../../vendor/tesseract/lang/'), workerBlobURL: false, cacheMethod: 'none', logger: () => {} });
  try {
    const out = [];
    for (let i = 0; i < blobs.length; i++) { if (shouldStop?.()) throw new Error('cancelled'); const { data } = await worker.recognize(blobs[i]); out.push(data.text || ''); onProgress?.(i + 1, blobs.length); }
    return out;
  } finally { await worker.terminate(); }
}
