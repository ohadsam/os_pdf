// A quote / invoice / receipt made from a short form: rows of description x quantity x price, VAT, total. Pure: returns Markdown (the app turns it into a PDF like any written document) and the numbers.
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
/** @param {{desc:string,qty:number,price:number}[]} rows @param {number} vat percent @returns {{lines:{desc:string,qty:number,price:number,total:number}[], sub:number, vat:number, total:number}} */
export function quoteTotals(rows, vat = 0) {
  const lines = rows.filter((r) => String(r.desc ?? '').trim() || +r.price).slice(0, 40).map((r) => { const qty = Math.max(0, Number(r.qty) || 0), price = Math.max(0, Number(r.price) || 0); return { desc: String(r.desc ?? '').trim().slice(0, 120), qty, price, total: r2(qty * price) }; });
  const sub = r2(lines.reduce((s, l) => s + l.total, 0)), v = r2((sub * Math.max(0, Math.min(100, Number(vat) || 0))) / 100); return { lines, sub, vat: v, total: r2(sub + v) };
}
const esc = (s) => String(s).replace(/[|\\*_`<>]/g, ' ').replace(/\s+/g, ' ').trim();
/** @param {{title:string,number?:string,from?:string,to?:string,date?:string,cur?:string,vat?:number,notes?:string,rows:object[]}} o @param {Record<string,string>} L labels: item, qty, price, total, sub, vat, grand, from, to, date */
export function quoteMarkdown(o, L) {
  const q = quoteTotals(o.rows, o.vat), cur = esc(o.cur || ''), m = (n) => `${n.toFixed(2)} ${cur}`.trim(), out = [`# ${esc(o.title || '')}${o.number ? ` ${esc(o.number)}` : ''}`, ''];
  for (const [k, v] of [['from', o.from], ['to', o.to], ['date', o.date]]) if (v && esc(v)) out.push(`**${L[k]}:** ${esc(v)}`, '');
  out.push(`| ${L.item} | ${L.qty} | ${L.price} | ${L.total} |`, '|---|---|---|---|', ...q.lines.map((l) => `| ${esc(l.desc)} | ${l.qty} | ${m(l.price)} | ${m(l.total)} |`), '');
  out.push(`**${L.sub}:** ${m(q.sub)}`, '');
  if (Number(o.vat) > 0) out.push(`**${L.vat} ${Number(o.vat)}%:** ${m(q.vat)}`, '');
  out.push(`## ${L.grand}: ${m(q.total)}`, ''); if (o.notes && esc(o.notes)) out.push(esc(o.notes), '');
  return out.join('\n');
}
