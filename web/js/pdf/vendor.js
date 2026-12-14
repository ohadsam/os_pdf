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
  return (fk = globalThis.fontkit);
}
export async function loadZip() { return (zip ||= await import('../../vendor/fflate.js')); }
const fontCache = {};
export async function fontBytes(bold, italic = false) {
  const k = bold ? (italic ? 'BoldItalic' : 'Bold') : (italic ? 'Italic' : 'Regular');
  return (fontCache[k] ||= new Uint8Array(await (await fetch(new URL(`../../vendor/fonts/LiberationSans-${k}.ttf`, import.meta.url))).arrayBuffer()));
}
