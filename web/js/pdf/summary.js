// A short summary by picking the most representative sentences (no AI, no network): sentences are scored by how common their words are in the text. Hebrew and English.
const STOP = new Set('the a an and or of to in on for with is are was were be been it this that as at by from not but have has had will would can could של על את עם או גם כי לא זה זו הוא היא הם הן אני אנחנו יש היה היו אל מן כל אם אבל רק עוד כמו'.split(' '));
const words = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []).filter((w) => !STOP.has(w));
/** Splits into sentences (., !, ?, line ends). */
export function sentences(text) { return String(text).replace(/\s+/g, ' ').split(/(?<=[.!?…])\s+|\n+/).map((x) => x.trim()).filter((x) => x.length >= 25 && x.length <= 400); }
/** @returns {string[]} up to n sentences in their original order */
export function summarize(text, n = 3) {
  const ss = sentences(text); if (ss.length <= n) return ss; const freq = new Map(); for (const s of ss) for (const w of new Set(words(s))) freq.set(w, (freq.get(w) || 0) + 1);
  const scored = ss.map((s, i) => { const ws = words(s); const sc = ws.length ? ws.reduce((a, w) => a + (freq.get(w) - 1), 0) / Math.sqrt(ws.length) : 0; return { s, i, sc: sc + (i === 0 ? 0.5 : 0) }; });
  return scored.sort((a, b) => b.sc - a.sc).slice(0, n).sort((a, b) => a.i - b.i).map((x) => x.s);
}
