// Loads the vendored PDF libraries on demand (pdf.js to read, pdf-lib + fontkit to write, fflate for zip) - none is fetched from the network.
let pdfjs, lib, fk, zip;
export async function loadPdfjs() {
  if (!pdfjs) { pdfjs = await import('../../vendor/pdfjs/pdf.min.js'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdfjs/pdf.worker.min.js', import.meta.url).href; }
  return pdfjs;
}
export async function loadPdfLib() { return (lib ||= await import('../../vendor/pdf-lib.esm.min.js')); }
export async function loadFontkit() {
  if (fk) return fk;
  await new Promise((res, rej) => { const s = document.createElement('script'); s.src = new URL('../../vendor/fontkit.umd.min.js', import.meta.url).href; s.onload = res; s.onerror = rej; document.head.append(s); });
  fk = globalThis.fontkit;
  // fontkit reverses Hebrew/Arabic runs by itself (it expects logical text). Our drawing code already hands over VISUAL order (pdf/bidi.js), so make fontkit lay every run out left to right - otherwise every Hebrew line comes out mirrored.
  if (!fk.__ltr) { const create = fk.create; fk.create = (...a) => { const f = create.apply(fk, a), lay = f.layout; if (typeof lay === 'function') f.layout = function (str, feat, script, lang) { return lay.call(this, str, feat, script, lang, 'ltr'); }; return f; }; fk.__ltr = true; }
  return fk;
}
export async function loadZip() { return (zip ||= await import('../../vendor/fflate.js')); }
const fontCache = {};
/** family: 'sans' (all four styles) | 'serif' | 'mono' (regular and bold only: italic falls back to upright). */
export async function fontBytes(bold, italic = false, family = 'sans') {
  const fam = family === 'serif' ? 'Serif' : family === 'mono' ? 'Mono' : 'Sans', k = bold ? (italic && fam === 'Sans' ? 'BoldItalic' : 'Bold') : (italic && fam === 'Sans' ? 'Italic' : 'Regular'), key = `${fam}${k}`;
  return (fontCache[key] ||= new Uint8Array(await (await fetch(new URL(`../../vendor/fonts/Liberation${fam}-${k}.ttf`, import.meta.url))).arrayBuffer()));
}
