// Reads a receipt's OCR text (pure): the total, the date and the shop. Always a guess, so the screen lets the person correct it.
const TOTAL = /(סה["״']?כ|סך הכל|סכום לתשלום|לתשלום|סה"כ לתשלום|total|amount due|grand total|balance due|sum)/i;
const NUM = /(\d{1,6}(?:[.,]\d{3})*[.,]\d{2}|\d{1,6})/g;
const toNum = (s) => { const t = String(s); const m = /^(.*)[.,](\d{2})$/.exec(t); const intPart = (m ? m[1] : t).replace(/[.,]/g, ''); return Number(`${intPart}${m ? '.' + m[2] : ''}`); };
/** @param {string} text @returns {{total:number|null, date:string, vendor:string}} date as YYYY-MM-DD ('' when none) */
export function parseReceipt(text) {
  const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean); let total = null;
  for (let i = 0; i < lines.length && total === null; i++) { if (!TOTAL.test(lines[i])) continue; const nums = (l) => [...String(l || '').matchAll(NUM)].map((m) => toNum(m[1])).filter((n) => n > 0 && n < 1e6), here = nums(lines[i].replace(TOTAL, ' ')), pick = here.length ? here : nums(lines[i + 1]); if (pick.length) total = Math.max(...pick); }
  if (total === null) { const money = [...String(text).matchAll(/\d{1,6}(?:[.,]\d{3})*[.,]\d{2}\b/g)].map((m) => toNum(m[0])).filter((n) => n > 0 && n < 1e6); if (money.length) total = Math.max(...money); }
  let date = ''; const d1 = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/.exec(text), d2 = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (d2) date = `${d2[1]}-${d2[2]}-${d2[3]}`; else if (d1) { const y = d1[3].length === 2 ? `20${d1[3]}` : d1[3], mo = +d1[2], dd = +d1[1]; if (mo >= 1 && mo <= 12 && dd >= 1 && dd <= 31) date = `${y}-${String(mo).padStart(2, '0')}-${String(dd).padStart(2, '0')}`; }
  const vendor = (lines.find((l) => /[\p{L}]{3,}/u.test(l) && !/\d{5,}/.test(l) && !TOTAL.test(l)) || '').slice(0, 40);
  return { total, date, vendor };
}
export const MAX_RECEIPTS = 300;
/** CSV text of the saved receipts (a spreadsheet opens it; a leading BOM keeps Hebrew readable). */
export function receiptsCsv(list) { const q = (s) => `"${String(s ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`; return `\ufeffdate,shop,total,note\n${list.map((r) => [r.date, q(r.vendor), r.total ?? '', q(r.note)].join(',')).join('\n')}\n`; }
