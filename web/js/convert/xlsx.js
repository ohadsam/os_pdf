// Pure: .xlsx bytes -> [{name, rows}] (cached values, shared strings, dates/percent by cell format). Zip size-bounded. No DOM.
import { parseXml, kids, kid, walk } from './xml.js';
import { BUILTIN_FMT, colIndex, rowIndex, isDateFormat, fmtDate, fmtNumber, trimSheet } from './sheet.js';
const MAX_UNZIPPED = 60 * 1024 * 1024, MAX_CELLS = 400000;
const dec = (u8) => new TextDecoder('utf-8').decode(u8);
export function readXlsx(files) { // files: {path: Uint8Array} (already unzipped, bounded)
  const need = (p) => { if (!files[p]) throw new Error('bad-xlsx'); return parseXml(dec(files[p])); };
  const wb = need('xl/workbook.xml'), rels = files['xl/_rels/workbook.xml.rels'] ? parseXml(dec(files['xl/_rels/workbook.xml.rels'])) : null;
  const target = {}; for (const r of kids(rels, 'Relationship')) target[r.attrs.Id] = r.attrs.Target;
  const date1904 = kid(wb, 'workbookPr')?.attrs.date1904 === '1';
  const sst = []; if (files['xl/sharedStrings.xml']) for (const si of kids(parseXml(dec(files['xl/sharedStrings.xml'])), 'si')) sst.push([...walk(si)].filter((e) => e.name === 't' && true).filter((t) => !isPhonetic(t, si)).map((t) => t.text).join(''));
  const fmts = {}, xfFmt = []; // numFmtId -> code; xf index -> numFmtId
  if (files['xl/styles.xml']) { const st = parseXml(dec(files['xl/styles.xml'])); for (const f of kids(kid(st, 'numFmts'), 'numFmt')) fmts[f.attrs.numFmtId] = f.attrs.formatCode; for (const x of kids(kid(st, 'cellXfs'), 'xf')) xfFmt.push(+x.attrs.numFmtId || 0); }
  const sheets = []; let cells = 0;
  for (const s of kids(kid(wb, 'sheets'), 'sheet')) {
    const path = 'xl/' + String(target[s.attrs.id] || '').replace(/^\/?(xl\/)?/, ''); if (!files[path]) continue;
    const rows = [];
    for (const c of walk(parseXml(dec(files[path])))) {
      if (c.name !== 'c') continue; if (++cells > MAX_CELLS) throw new Error('too-big');
      const r = rowIndex(c.attrs.r), col = colIndex(c.attrs.r); if (r < 0 || col < 0 || r > 20000 || col > 200) continue;
      const v = kid(c, 'v')?.text ?? '', t = c.attrs.t; let out = '';
      if (t === 's') out = sst[+v] ?? ''; else if (t === 'inlineStr') out = kid(c, 'is')?.text ?? ''; else if (t === 'str' || t === 'e') out = v;
      else if (t === 'b') out = v === '1' ? 'TRUE' : 'FALSE';
      else if (v !== '') { const id = xfFmt[+c.attrs.s || 0] ?? 0, code = fmts[id] ?? BUILTIN_FMT[id], n = Number(v); out = isDateFormat(id, code) ? fmtDate(n, date1904) : fmtNumber(n, code || 'General'); }
      (rows[r] ||= [])[col] = out;
    }
    sheets.push({ name: s.attrs.name || `Sheet${sheets.length + 1}`, rows: trimSheet(Array.from(rows, (r) => r || [])) });
  }
  return sheets.filter((s) => s.rows.length);
}
const isPhonetic = (t, si) => kids(si).some((k) => k.name === 'rPh' && [...walk(k)].includes(t));
export { MAX_UNZIPPED };
