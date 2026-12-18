// Word search generator (pure, seeded so it is testable). Words go in 8 directions; the rest is filled with letters of the same alphabet.
const DIRS = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]];
const rng = (seed) => { let a = (seed >>> 0) || 1; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; };
const clean = (w) => String(w).normalize('NFC').replace(/[\s\u200e\u200f\-'"״׳]/g, '').toUpperCase();
/** @param {string[]} words @param {number} size grid side (8-20) @returns {{grid:string[][], placed:{word:string,r:number,c:number,dr:number,dc:number}[], skipped:string[]}} */
export function makeWordSearch(words, size = 12, seed = 1) {
  const rnd = rng(seed), n = Math.min(20, Math.max(8, size | 0)), grid = Array.from({ length: n }, () => Array(n).fill('')), placed = [], skipped = [];
  const list = [...new Set(words.map(clean).filter((w) => w.length >= 2 && w.length <= n))].slice(0, 20).sort((a, b) => b.length - a.length);
  const wanted = new Set(words.map(clean).filter(Boolean)); const alphabet = [...new Set(list.join(''))];
  for (const word of list) {
    let ok = false;
    for (let tries = 0; tries < 300 && !ok; tries++) {
      const [dr, dc] = DIRS[Math.floor(rnd() * DIRS.length)], r = Math.floor(rnd() * n), c = Math.floor(rnd() * n), er = r + dr * (word.length - 1), ec = c + dc * (word.length - 1);
      if (er < 0 || er >= n || ec < 0 || ec >= n) continue;
      let fits = true; for (let i = 0; i < word.length; i++) { const v = grid[r + dr * i][c + dc * i]; if (v && v !== [...word][i]) { fits = false; break; } }
      if (!fits) continue; [...word].forEach((ch, i) => { grid[r + dr * i][c + dc * i] = ch; }); placed.push({ word, r, c, dr, dc }); ok = true;
    }
    if (!ok) skipped.push(word);
  }
  for (const w of wanted) if (!list.includes(w) && !skipped.includes(w)) skipped.push(w);
  const pool = alphabet.length ? alphabet : [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!grid[r][c]) grid[r][c] = pool[Math.floor(rnd() * pool.length)];
  return { grid, placed, skipped };
}
/** The longest distinct words (4+ letters) of a text, most frequent first - a quick way to fill the word list from a document. */
export function wordsFromText(text, max = 12) {
  const count = new Map(); for (const w of String(text).toLowerCase().match(/[\p{L}]{4,14}/gu) || []) count.set(w, (count.get(w) || 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, max).map(([w]) => w);
}
