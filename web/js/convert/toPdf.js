// Any supported file -> PDF bytes. Detects the real type from the content (not just the extension). Errors: Error('unsupported'|'too-big'|'encrypted'|'broken').
import { loadZip } from '../pdf/vendor.js';
import { imagesToPdf, blocksToPdf, sheetsToPdf, slidesToPdf } from '../pdf/build.js';
import { readDocx, textToBlocks } from './docx.js';
import { readDoc } from './doc.js';
import { readXlsx } from './xlsx.js';
import { readXls } from './xls.js';
import { parseCsv, addTotals } from './csv.js';
import { htmlToBlocks } from './html.js';
import { parseMd } from './markdown.js';
import { readPptx } from './pptx.js';
import { readPpt } from './ppt.js';
import { rtfToParagraphs } from './rtf.js';
import { odtToParagraphs } from './odt.js';
import { isOle, readOle } from './ole.js';
import { baseName } from '../util.js';
export const ACCEPT = '.rtf,.odt,.pptx,.ppt,.md,.markdown,.html,.htm,.docx,.doc,.png,.jpg,.jpeg,.csv,.tsv,.txt,.xlsx,.xls,image/png,image/jpeg';
export const MAX_IN = 60 * 1024 * 1024;
const ext = (n) => (/\.([a-z0-9]+)$/i.exec(n || '')?.[1] || '').toLowerCase();
/** 'pdf'|'image'|'docx'|'doc'|'xlsx'|'xls'|'csv'|'txt'|'html'|'md'|'pptx'|'ppt'|null */
export function detectKind(name, b) {
  if (b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf';
  if ((b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0xff && b[1] === 0xd8)) return 'image';
  if (b[0] === 0x50 && b[1] === 0x4b) return ['docx', 'xlsx', 'pptx', 'odt'].includes(ext(name)) ? ext(name) : null; // refined after unzip
  if (isOle(b)) { try { const o = readOle(b); return o.names.includes('WordDocument') ? 'doc' : o.names.includes('PowerPoint Document') ? 'ppt' : o.names.includes('Workbook') || o.names.includes('Book') ? 'xls' : null; } catch { return null; } }
  if (/^\s*\{\\rtf/.test(new TextDecoder('latin1').decode(b.subarray(0, 16)))) return 'rtf';
  const e = ext(name); if (['md', 'markdown', 'mdown'].includes(e)) return 'md';
  if (['html', 'htm'].includes(e) || /^\s*(\ufeff)?<(!doctype html|html)/i.test(new TextDecoder().decode(b.subarray(0, 64)))) return 'html';
  return ['csv', 'tsv'].includes(e) ? 'csv' : e === 'txt' ? 'txt' : null;
}
export async function unzip(bytes) {
  const { unzipSync } = await loadZip(); let total = 0;
  try { return unzipSync(bytes, { filter: (f) => { total += f.originalSize; if (f.originalSize > 40e6 || total > 120e6) throw new Error('too-big'); return /^(word|xl|ppt)\/|^\[Content_Types\]|^content\.xml$/.test(f.name); } }); }
  catch (e) { throw new Error(e.message === 'too-big' ? 'too-big' : 'broken'); }
}
const decodeText = (b) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1255').decode(b); } };
/** @param {{name:string, bytes:Uint8Array}[]} files  @returns {Promise<{bytes:Uint8Array, name:string, kind:string}>} several images are merged into one PDF */
export async function convertToPdf(files, { totals = false, label = 'Total' } = {}) {
  const sheets2 = (sh) => sheetsToPdf(totals ? sh.map((x) => ({ ...x, rows: addTotals(x.rows, label) })) : sh);
  if (!files.length) throw new Error('unsupported');
  for (const f of files) if (f.bytes.length > MAX_IN) throw new Error('too-big');
  const kinds = files.map((f) => detectKind(f.name, f.bytes));
  if (kinds.every((k) => k === 'image')) {
    const images = files.map((f) => ({ bytes: f.bytes, type: f.bytes[0] === 0x89 ? 'image/png' : 'image/jpeg' }));
    return { bytes: await imagesToPdf(images), name: `${baseName(files[0].name)}.pdf`, kind: 'image' };
  }
  const f = files[0]; let kind = kinds[0]; if (!kind) throw new Error('unsupported');
  const name = `${baseName(f.name)}.pdf`;
  try {
    if (kind === 'rtf') return { bytes: await blocksToPdf(textToBlocks(rtfToParagraphs(new TextDecoder('latin1').decode(f.bytes)))), name, kind };
    if (kind === 'odt') { const z = await unzip(f.bytes); if (!z['content.xml']) throw new Error('unsupported'); return { bytes: await blocksToPdf(textToBlocks(odtToParagraphs(new TextDecoder().decode(z['content.xml'])))), name, kind }; }
    if (kind === 'docx' || kind === 'xlsx' || kind === 'pptx') { const z = await unzip(f.bytes); if (z['ppt/presentation.xml']) return { bytes: await slidesToPdf(readPptx(z)), name, kind: 'pptx' }; kind = z['word/document.xml'] ? 'docx' : z['xl/workbook.xml'] ? 'xlsx' : null; if (!kind) throw new Error('unsupported'); return { bytes: kind === 'docx' ? await blocksToPdf(readDocx(z)) : await sheets2(need(readXlsx(z))), name, kind }; }
    if (kind === 'ppt') return { bytes: await slidesToPdf(readPpt(f.bytes)), name, kind };
    if (kind === 'doc') return { bytes: await blocksToPdf(textToBlocks(readDoc(f.bytes))), name, kind };
    if (kind === 'xls') return { bytes: await sheets2(need(readXls(f.bytes))), name, kind };
    if (kind === 'csv') return { bytes: await sheets2(need([{ name: baseName(f.name), rows: parseCsv(decodeText(f.bytes)) }])), name, kind };
    if (kind === 'html') { const blocks = htmlToBlocks(decodeText(f.bytes).replace(/^\ufeff/, '')); if (!blocks.length) throw new Error('broken'); return { bytes: await blocksToPdf(blocks), name, kind }; }
    if (kind === 'md') { const blocks = parseMd(decodeText(f.bytes).replace(/^\ufeff/, '')); if (!blocks.length) throw new Error('broken'); return { bytes: await blocksToPdf(blocks), name, kind }; }
    if (kind === 'txt') return { bytes: await blocksToPdf(textToBlocks(decodeText(f.bytes).split(/\r?\n/))), name, kind };
  } catch (e) { if (['unsupported', 'too-big', 'encrypted'].includes(e.message)) throw e; throw new Error('broken'); }
  throw new Error('unsupported');
}
const need = (sheets) => { if (!sheets.length || !sheets.some((s) => s.rows.length)) throw new Error('broken'); return sheets; };
