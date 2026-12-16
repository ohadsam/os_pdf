// Small pure helpers for the writer: word count, reading time, table of contents, numbered headings.
const HEAD = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const plain = (s) => String(s).replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\{(?:color|hl|size):[^|}]{1,8}\|/g, '').replace(/[*_~`=+>#|\\[\](){}-]/g, ' ');
/** @returns {{words:number, minutes:number}} words in the text (Hebrew and Latin alike); minutes at ~200 words a minute, at least 1 when there is text. */
export function stats(text) { const words = (plain(text).match(/[\p{L}\p{N}]+/gu) || []).length; return { words, minutes: words ? Math.max(1, Math.round(words / 200)) : 0 }; }
/** Headings outside code blocks: [{level, text, line}] */
export function headings(text) { const out = []; let code = false; String(text).split('\n').forEach((l, i) => { if (/^\s*```/.test(l)) { code = !code; return; } const m = !code && HEAD.exec(l); if (m) out.push({ level: m[1].length, text: m[2], line: i }); }); return out; }
/** "1 / 1.1 / 1.2 / 2" style numbers per heading (restart per level). A single level-1 heading is the title: it gets '' and the rest count from level 2. */
export function numbers(hs) { const title = hs.filter((x) => x.level === 1).length === 1 && hs[0]?.level === 1, base = title ? 1 : 0, c = [0, 0, 0, 0, 0, 0]; return hs.map((x, i) => { if (title && i === 0) return ''; const lv = x.level - base; c[lv - 1]++; for (let k = lv; k < 6; k++) c[k] = 0; return c.slice(0, lv).join('.'); }); }
/** A Markdown list of the headings (the first level-1 heading is taken as the title and left out). */
export function toc(text, title = 'Contents') {
  let hs = headings(text); if (hs[0]?.level === 1) hs = hs.slice(1); if (!hs.length) return ''; const min = Math.min(...hs.map((x) => x.level));
  return `## ${title}\n\n${hs.map((x) => `${'  '.repeat(x.level - min)}- ${x.text.replace(/^\d+(\.\d+)*\.?\s+/, '')}`).join('\n')}\n`;
}
/** Adds numbers in front of the headings (and refreshes ones numbered before). */
export function numberHeadings(text) {
  const hs = headings(text), ns = numbers(hs), lines = String(text).split('\n'); hs.forEach((x, i) => { if (!ns[i]) return; const body = x.text.replace(/^\d+(\.\d+)*\.?\s+/, ''); lines[x.line] = `${'#'.repeat(x.level)} ${ns[i]}. ${body}`; }); return lines.join('\n');
}
/** Restore points: keeps the newest `max`, each capped, newest first. Pure. */
export function addPoint(points, text, at = Date.now(), max = 5, cap = 200000) {
  const list = Array.isArray(points) ? points.filter((p) => p && typeof p.text === 'string' && Number.isFinite(p.at)) : []; if (!String(text).trim()) return list.slice(0, max);
  if (list[0]?.text === text) return list.slice(0, max); return [{ at, text: String(text).slice(0, cap) }, ...list].slice(0, max);
}
