// Global search (pure): finds app features (Hebrew + English keywords), saved templates, guide steps and text inside the open PDF. No DOM, no storage.
const NIQQUD = /[֑-ׇ]/g;
export const norm = (s) => String(s ?? '').toLowerCase().replace(NIQQUD, '').replace(/["'`׳״’“”]/g, '').replace(/[-_.,:;!?()־]/g, ' ').replace(/\s+/g, ' ').trim();
const tokens = (q) => norm(q).split(' ').filter(Boolean).slice(0, 6);
/** 0 = no match; higher = better (every word of the query must appear; word starts and the first word of the text rank higher). */
export function score(query, text) {
  const qs = tokens(query); if (!qs.length) return 0; const hay = ` ${norm(text)}`; let s = 0;
  for (const q of qs) { const at = hay.indexOf(` ${q}`); if (at >= 0) s += at === 0 ? 5 : 4; else if (hay.includes(q)) s += 2; else return 0; }
  return s;
}
/** @param {{id:string,title:string,hint?:string,kw?:string}[]} list already translated (title/hint) + keywords in both languages */
export function searchList(query, list, limit = 12) {
  return list.map((f) => ({ f, s: Math.max(score(query, f.title) * 2, score(query, `${f.title} ${f.hint || ''} ${f.kw || ''}`)) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.f);
}
/** Saved templates by name, text value, or kind. */
export const searchTemplates = (query, templates, kindLabel = (k) => k) => searchList(query, templates.map((x) => ({ id: x.id, title: x.name, hint: `${x.value || ''} ${kindLabel(x.field || x.kind)}`, kw: x.kind, tpl: x })), 8).map((f) => f.tpl);
/** Text of the open PDF: items [{str,page}] -> [{page, snippet, count}] one row per page that contains every word. */
export function searchText(query, items, { limit = 40 } = {}) {
  const qs = tokens(query); if (!qs.length) return [];
  const byPage = new Map(); for (const it of items) { if (!byPage.has(it.page)) byPage.set(it.page, []); byPage.get(it.page).push(it.str); }
  const out = [];
  for (const [page, parts] of [...byPage].sort((a, b) => a[0] - b[0])) {
    const text = parts.join(' ').replace(/\s+/g, ' '), n = norm(text); if (!qs.every((q) => n.includes(q))) continue;
    const idx = Math.max(0, text.toLowerCase().indexOf(qs[0])), from = Math.max(0, idx - 30), snip = `${from ? '…' : ''}${text.slice(from, from + 110)}${from + 110 < text.length ? '…' : ''}`;
    out.push({ page, snippet: snip.trim(), count: n.split(qs[0]).length - 1 }); if (out.length >= limit) break;
  }
  return out;
}
