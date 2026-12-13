// PDF -> pictures (PNG/JPG, zipped when several), plain text, or a Word file (text only). The docx/zip builders are pure; rendering uses engine.js.
import { loadZip } from '../pdf/vendor.js';
import { pagesToBlobs, textItems } from '../pdf/engine.js';
import { isRtlText } from '../pdf/bidi.js';
import { baseName } from '../util.js';
import { buildHtml } from './html.js';
import { paragraphsToMd } from './markdown.js';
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
    return paras.map(({ text, rtl, h }) => ({ text, rtl, h }));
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
export async function pdfToMarkdown(doc, name) {
  const items = await textItems(doc); if (!items.length) throw new Error('no-text');
  return { bytes: new TextEncoder().encode(paragraphsToMd(groupParagraphs(items))), name: `${baseName(name)}.md`, mime: 'text/markdown' };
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

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', HDR = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const rels = (list) => `${HDR}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
const GROUP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>';
const THEME = `${HDR}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="pdfOS"><a:themeElements><a:clrScheme name="pdfOS"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F1F1F"/></a:dk2><a:lt2><a:srgbClr val="F2F2F2"/></a:lt2>${[1, 2, 3, 4, 5, 6].map((i) => `<a:accent${i}><a:srgbClr val="C42F21"/></a:accent${i}>`).join('')}<a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="pdfOS"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface="Arial"/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface="Arial"/></a:minorFont></a:fontScheme><a:fmtScheme name="pdfOS"><a:fillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${'<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
/** Minimal valid .pptx: one slide per page, the page picture centred on a white slide. images = [{bytes (jpeg), w, h}] (w/h = page size in points). Pure; zipSync from fflate. */
export function buildPptx(images, zipSync) {
  const enc = (s) => new TextEncoder().encode(s), CX = 12192000, CY = Math.min(12192000, Math.max(3429000, Math.round((CX * images[0].h) / images[0].w))), files = {};
  const ov = (part, type) => `<Override PartName="${part}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`;
  files['[Content_Types].xml'] = enc(`${HDR}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/>${ov('/ppt/presentation.xml', 'presentationml.presentation.main')}${ov('/ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster')}${ov('/ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout')}${ov('/ppt/theme/theme1.xml', 'theme')}${images.map((_, i) => ov(`/ppt/slides/slide${i + 1}.xml`, 'presentationml.slide')).join('')}</Types>`);
  files['_rels/.rels'] = enc(rels([['rId1', 'officeDocument', 'ppt/presentation.xml']]));
  files['ppt/presentation.xml'] = enc(`${HDR}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${images.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${CX}" cy="${CY}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  files['ppt/_rels/presentation.xml.rels'] = enc(rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml'], ...images.map((_, i) => [`rId${i + 3}`, 'slide', `slides/slide${i + 1}.xml`])]));
  files['ppt/theme/theme1.xml'] = enc(THEME);
  files['ppt/slideMasters/slideMaster1.xml'] = enc(`${HDR}<p:sldMaster ${NS}><p:cSld><p:spTree>${GROUP}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`);
  files['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = enc(rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]));
  files['ppt/slideLayouts/slideLayout1.xml'] = enc(`${HDR}<p:sldLayout ${NS} type="blank"><p:cSld name="Blank"><p:spTree>${GROUP}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
  files['ppt/slideLayouts/_rels/slideLayout1.xml.rels'] = enc(rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]));
  images.forEach((im, i) => {
    const k = Math.min(CX / im.w, CY / im.h), w = Math.round(im.w * k), h = Math.round(im.h * k), x = Math.round((CX - w) / 2), y = Math.round((CY - h) / 2);
    files[`ppt/slides/slide${i + 1}.xml`] = enc(`${HDR}<p:sld ${NS}><p:cSld><p:spTree>${GROUP}<p:pic><p:nvPicPr><p:cNvPr id="2" name="Page ${i + 1}" descr="Page ${i + 1}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = enc(rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'image', `../media/image${i + 1}.jpeg`]]));
    files[`ppt/media/image${i + 1}.jpeg`] = [im.bytes, { level: 0 }];
  });
  return zipSync(files);
}
/** PDF -> PowerPoint: every page becomes a slide holding the page as a picture (looks exactly like the PDF; the text is not editable). */
export async function pdfToPptx(doc, name, onProgress) {
  const pages = await pagesToBlobs(doc, { width: 1600, type: 'image/jpeg', quality: 0.88, onProgress }), imgs = await Promise.all(pages.map(async (p) => ({ bytes: new Uint8Array(await p.blob.arrayBuffer()), w: p.w, h: p.h })));
  const { zipSync } = await loadZip(); return { bytes: buildPptx(imgs, zipSync), name: `${baseName(name)}.pptx`, mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
}
