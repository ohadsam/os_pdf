// Smarter ways to cut a file into parts: where bookmarks start, or at blank separator pages, and how to interleave front / back scans. Pure: page numbers are 1-based.
/** @param {number} total @param {number[]} starts pages where a new part begins @returns {string} ranges like "1-3, 4-9" ('' when there is only one part) */
export function startsToRanges(total, starts) {
  const s = [...new Set([1, ...starts.map(Math.floor).filter((n) => n >= 1 && n <= total)])].sort((a, b) => a - b); if (s.length < 2) return '';
  return s.map((a, i) => { const b = (s[i + 1] ?? total + 1) - 1; return a === b ? `${a}` : `${a}-${b}`; }).join(', ');
}
/** Pages where bookmarks of the given level (0 = top) begin. */
export const bookmarkStarts = (outline, level = 0) => (Array.isArray(outline) ? outline.filter((o) => o.level <= level && o.page > 0).map((o) => o.page) : []);
/** Runs of non-blank pages as ranges; the blank separator pages are left out. @param {number} total @param {number[]} blank0 blank pages, 0-based */
export function rangesBetweenBlanks(total, blank0) {
  const blank = new Set(blank0.map((i) => i + 1)), runs = []; let a = 0;
  for (let p = 1; p <= total + 1; p++) { if (p <= total && !blank.has(p)) { if (!a) a = p; } else if (a) { runs.push(a === p - 1 ? `${a}` : `${a}-${p - 1}`); a = 0; } }
  return runs.length > 1 ? runs.join(', ') : '';
}
/** Order for merging a stack of fronts with a stack of backs: A1, B?, A2, ... Backs scanned from the same stack come out in reverse, so reverseBack turns them round first. Extra pages (different lengths) are appended and reported. */
export function interleavePlan(nA, nB, reverseBack = true) {
  const entries = [], m = Math.min(nA, nB);
  for (let i = 0; i < m; i++) { entries.push({ src: 0, n: i + 1 }); entries.push({ src: 1, n: reverseBack ? nB - i : i + 1 }); }
  for (let i = m; i < nA; i++) entries.push({ src: 0, n: i + 1 });
  if (nB > m) for (let i = m; i < nB; i++) entries.push({ src: 1, n: reverseBack ? nB - i : i + 1 });
  return { entries, mismatch: nA !== nB };
}
