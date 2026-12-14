// Compare two versions of a file by their text: word-level differences per page. Pure (the page texts come from pdf/engine.js pageText()).
export const MAX_WORDS = 2500; // per page; more is compared up to here and flagged
const words = (s) => String(s || '').split(/\s+/).filter(Boolean);
/** Longest-common-subsequence diff of two word lists -> runs [{t:'same'|'add'|'del', text}]. */
export function diffWords(a, b) {
  const x = words(a).slice(0, MAX_WORDS), y = words(b).slice(0, MAX_WORDS), n = x.length, m = y.length, W = m + 1, L = new Uint16Array((n + 1) * W);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * W + j] = x[i] === y[j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
  const runs = [], push = (t, w) => { const l = runs[runs.length - 1]; if (l && l.t === t) l.text += ` ${w}`; else runs.push({ t, text: w }); };
  let i = 0, j = 0; while (i < n && j < m) { if (x[i] === y[j]) { push('same', x[i]); i++; j++; } else if (L[(i + 1) * W + j] >= L[i * W + j + 1]) push('del', x[i++]); else push('add', y[j++]); }
  while (i < n) push('del', x[i++]); while (j < m) push('add', y[j++]);
  return runs;
}
/** [{page, same:boolean, runs, added, removed}] for pages 1..max(countA,countB); a page missing on one side counts as entirely added/removed. */
export async function comparePages(textA, textB, countA, countB, onProgress) {
  const out = [], n = Math.max(countA, countB);
  for (let p = 1; p <= n; p++) {
    const runs = diffWords(p <= countA ? await textA(p) : '', p <= countB ? await textB(p) : ''), added = runs.filter((r) => r.t === 'add').reduce((s, r) => s + r.text.split(' ').length, 0), removed = runs.filter((r) => r.t === 'del').reduce((s, r) => s + r.text.split(' ').length, 0);
    out.push({ page: p, same: !added && !removed, runs, added, removed }); onProgress?.(p, n);
  }
  return out;
}
/** Shortens the unchanged stretches so only the changes (with a few words of context) are shown. */
export function withContext(runs, ctx = 6) {
  return runs.flatMap((r, i) => { if (r.t !== 'same') return [r]; const w = r.text.split(' '); if (w.length <= ctx * 2 + 1) return [r]; const head = i > 0 ? w.slice(0, ctx).join(' ') : '', tail = i < runs.length - 1 ? w.slice(-ctx).join(' ') : ''; return [head && { t: 'same', text: head }, { t: 'gap', text: '…' }, tail && { t: 'same', text: tail }].filter(Boolean); });
}
