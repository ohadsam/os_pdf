// Pure: shared spreadsheet helpers - number/date display for cells, a column-letter parser, and the common sheet model {name, rows:string[][]}.
export const colIndex = (ref) => { const m = /^([A-Z]+)(\d+)$/.exec(ref); if (!m) return -1; let n = 0; for (const c of m[1]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
export const rowIndex = (ref) => { const m = /(\d+)$/.exec(ref); return m ? +m[1] - 1 : -1; };
export const BUILTIN_FMT = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%' };
const BUILTIN_DATE = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
export const isDateFormat = (id, code) => (code ? /[ymdhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '').replace(/General|E[+-]/gi, '')) && !/^[#0,.%\s]*$/.test(code) : BUILTIN_DATE.has(id));
/** Excel serial -> "DD/MM/YYYY" (+ " HH:MM" when there is a time part). */
export function fmtDate(serial, date1904 = false) {
  const ms = Math.round((serial - (date1904 ? 24107 : 25569)) * 86400000), d = new Date(ms), p = (n) => String(n).padStart(2, '0');
  if (Number.isNaN(d.getTime())) return String(serial);
  const day = `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  return serial % 1 ? `${day} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}` : day;
}
/** Display a number with the decimals/percent of its format code (best effort; General = up to 10 significant digits). */
export function fmtNumber(n, code = 'General') {
  if (!Number.isFinite(n)) return String(n);
  const pct = code.includes('%'), dec = /\.(0+)/.exec(code)?.[1].length ?? (code === 'General' || !/0/.test(code) ? null : 0);
  const v = pct ? n * 100 : n;
  let s = dec == null ? String(Number(v.toPrecision(10))) : v.toFixed(dec);
  if (/#,##0|,#/.test(code)) { const [i, f] = s.split('.'); s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (f ? `.${f}` : ''); }
  return pct ? `${s}%` : s;
}
/** Drop trailing empty rows/columns so a sheet prints only what has content. */
export function trimSheet(rows) {
  while (rows.length && rows[rows.length - 1].every((c) => !c)) rows.pop();
  const w = rows.reduce((m, r) => { let k = r.length; while (k && !r[k - 1]) k--; return Math.max(m, k); }, 0);
  return rows.map((r) => Array.from({ length: w }, (_, i) => r[i] ?? ''));
}
