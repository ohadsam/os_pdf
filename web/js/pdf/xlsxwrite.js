// Pure: rows of text -> a real .xlsx (numbers stay numbers, everything else is text so nothing can run as a formula). Hebrew sheets open right-to-left.
import { hasRtl } from './bidi.js';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
export const colName = (i) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
export const isNum = (s) => /^-?(0|[1-9]\d{0,14})(\.\d{1,10})?$/.test(String(s).trim());
const sheetName = (n, i) => (String(n || `Sheet${i + 1}`).replace(/[\[\]:*?/\\]/g, ' ').trim().slice(0, 31) || `Sheet${i + 1}`);
export function buildXlsx(zipSync, sheets) {
  if (!sheets.length) throw new Error('empty'); const enc = new TextEncoder(), f = {}, names = sheets.map((s, i) => sheetName(s.name, i));
  const xml = (s) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${s}`;
  f['[Content_Types].xml'] = enc.encode(xml(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`));
  f['_rels/.rels'] = enc.encode(xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'));
  f['xl/workbook.xml'] = enc.encode(xml(`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`));
  f['xl/_rels/workbook.xml.rels'] = enc.encode(xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`));
  sheets.forEach((s, si) => {
    const rtl = s.rows.some((r) => r.some((c) => hasRtl(c)));
    const rows = s.rows.slice(0, 1048576).map((r, ri) => `<row r="${ri + 1}">${r.slice(0, 16384).map((c, ci) => { if (c === '' || c == null) return ''; const ref = colName(ci) + (ri + 1); return isNum(c) ? `<c r="${ref}"><v>${String(c).trim()}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(c)}</t></is></c>`; }).join('')}</row>`).join('');
    f[`xl/worksheets/sheet${si + 1}.xml`] = enc.encode(xml(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${rtl ? ' rightToLeft="1"' : ''}/></sheetViews><sheetData>${rows}</sheetData></worksheet>`));
  });
  return zipSync(f);
}
