// PDF -> pictures (PNG/JPG, zipped when several), plain text, or a Word file (text only). The docx/zip builders are pure; rendering uses engine.js.
import { loadZip } from '../pdf/vendor.js';
import { pagesToBlobs, textItems } from '../pdf/engine.js';
import { isRtlText } from '../pdf/bidi.js';
import { baseName } from '../util.js';
import { buildHtml } from './html.js';
import { getLang } from '../store.js';
const esc = (s) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** pdf.js items -> paragraphs per page: [[{text, rtl}]]. Items on the same baseline form a line; close lines form a paragraph. */
export function groupParagraphs(items) {
  const pages = new Map(); for (const it of items) { if (!pages.has(it.page)) pages.set(it.page, []); pages.get(it.page).push(it); }
  return [...pages.keys()].sort((a, b) => a - b).map((p) => {
    const its = pages.get(p).sort((a, b) => a.y - b.y || a.x - b.x), lines = [];
    for (const it of its) { const l = lines.find((ln) => Math.abs(ln.y - it.y) < Math.max(2, it.h * 0.5)); if (l) l.items.push(it); else lines.push({ y: it.y, h: it.h || 10, items: [it] }); }
    const paras = []; let prev = null;
    for (const ln of lines.sort((a, b) => a.y - b.y)) {
      const probe = ln.items.map((i) => i.str).join(''), rtl = isRtlText(probe);
      ln.items.sort((a, b) => (rtl ? b.x - a.x : a.x - b.x));
      const text = ln.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim(); if (!text) continue;
      if (prev && ln.y - prev.y < prev.h * 1.7 && prev.rtl === rtl) { prev.text += ' ' + text; prev.y = ln.y; } else { prev = { text, rtl, y: ln.y, h: ln.h }; paras.push(prev); }
    }
    return paras.map(({ text, rtl }) => ({ text, rtl }));
  });
}
/** Minimal valid .docx (zip of 3 XML parts). zipSync from fflate. */
export function buildDocx(pages, zipSync) {
  const enc = (s) => new TextEncoder().encode(s), body = [];
  pages.forEach((paras, i) => {
    paras.forEach((p, k) => body.push(`<w:p><w:pPr>${p.rtl ? '<w:bidi/><w:jc w:val="left"/>' : ''}${i && !k ? '<w:pageBreakBefore/>' : ''}</w:pPr><w:r><w:rPr>${p.rtl ? '<w:rtl/>' : ''}</w:rPr><w:t xml:space="preserve">${esc(p.text)}</w:t></w:r></w:p>`));
    if (!paras.length) body.push('<w:p/>');
  });
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zipSync({
    '[Content_Types].xml': enc('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    '_rels/.rels': enc('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/document.xml': enc(doc),
  });
}
export async function pdfToDocx(doc, name) {
  const items = await textItems(doc); if (!items.length) throw new Error('no-text'); // scanned PDF: no text layer
  const { zipSync } = await loadZip(); return { bytes: buildDocx(groupParagraphs(items), zipSync), name: `${baseName(name)}.docx`, mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
}
export async function pdfToText(doc, name) {
  const items = await textItems(doc); if (!items.length) throw new Error('no-text');
  const text = groupParagraphs(items).map((p) => p.map((x) => x.text).join('\n')).join('\n\n');
  return { bytes: new TextEncoder().encode(text), name: `${baseName(name)}.txt`, mime: 'text/plain' };
}
export async function pdfToHtml(doc, name) {
  const items = await textItems(doc); if (!items.length) throw new Error('no-text');
  return { bytes: new TextEncoder().encode(buildHtml(groupParagraphs(items), baseName(name), getLang())), name: `${baseName(name)}.html`, mime: 'text/html' };
}
/** Pages -> one picture (single page) or a .zip of pictures. type: 'image/png' | 'image/jpeg'. */
export async function pdfToImages(doc, name, type, onProgress) {
  const png = type === 'image/png', pages = await pagesToBlobs(doc, { width: 1500, type, quality: 0.9, onProgress }), b = baseName(name), ext = png ? 'png' : 'jpg';
  const bytes = await Promise.all(pages.map(async (p) => new Uint8Array(await p.blob.arrayBuffer())));
  if (bytes.length === 1) return { bytes: bytes[0], name: `${b}.${ext}`, mime: type };
  const { zipSync } = await loadZip(), files = {}; bytes.forEach((u, i) => { files[`${b}-${String(i + 1).padStart(3, '0')}.${ext}`] = [u, { level: 0 }]; });
  return { bytes: zipSync(files), name: `${b}-images.zip`, mime: 'application/zip' };
}
/** Safe copy: every page re-drawn as a picture, so nothing active (scripts, launch actions, embedded files) can survive. */
export async function safeCopy(doc, name, onProgress) {
  const { flattenToPdf } = await import('../pdf/build.js'); const pages = await pagesToBlobs(doc, { width: 1400, type: 'image/jpeg', quality: 0.85, onProgress });
  const out = await Promise.all(pages.map(async (p) => ({ bytes: new Uint8Array(await p.blob.arrayBuffer()), w: p.w, h: p.h })));
  return { bytes: await flattenToPdf(out), name: `${baseName(name)}-safe.pdf`, mime: 'application/pdf' };
}
