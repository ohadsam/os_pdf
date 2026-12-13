// Pure: logical text -> visual order for drawing into a PDF (a PDF draws glyphs left to right, so Hebrew must be reversed).
// A small subset of UBA: strong Hebrew/Arabic = RTL, Latin letters + digits = LTR, neutrals take the surrounding direction. No DOM.
const RTL = /[֐-׿؀-ۿݐ-ݿיִ-﷿ﹰ-ﻼ]/;
const LTR = /[A-Za-zÀ-ʯͰ-ϿЀ-ӿ0-9]/;
const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '«': '»', '»': '«' };
export const hasRtl = (s) => RTL.test(s);
export const isRtlText = (s) => { for (const ch of s) { if (RTL.test(ch)) return true; if (LTR.test(ch)) return false; } return false; };
/** @param {string} text one line of logical text  @param {boolean} [rtl] paragraph direction (default: first strong char) */
export function toVisual(text, rtl = isRtlText(text)) {
  if (!hasRtl(text)) return text;
  const chars = [...text];
  const cls = chars.map((c) => (RTL.test(c) ? 'R' : LTR.test(c) ? 'L' : /[֑-ׇ]/.test(c) ? 'M' : 'N'));
  // neutrals/marks: between two same-direction runs they join them, otherwise they follow the paragraph direction
  const base = rtl ? 'R' : 'L';
  for (let i = 0; i < chars.length; i++) if (cls[i] === 'M') cls[i] = i ? cls[i - 1] : base;
  for (let i = 0; i < chars.length; i++) {
    if (cls[i] !== 'N') continue;
    let j = i; while (j < chars.length && cls[j] === 'N') j++;
    const prev = i ? cls[i - 1] : base, next = j < chars.length ? cls[j] : base;
    // digit-adjacent separators (1,234 / 12:30 / 3.5 / 5-6) stay with the number
    const num = /^[,.:/%+-]$/.test(chars[i]) && j - i === 1 && /\d/.test(chars[i - 1] || '') && /\d/.test(chars[j] || '');
    for (let k = i; k < j; k++) cls[k] = num ? 'L' : prev === next ? prev : base;
    i = j - 1;
  }
  const runs = []; // [dir, text]
  chars.forEach((c, i) => { const d = cls[i]; if (runs.length && runs[runs.length - 1][0] === d) runs[runs.length - 1][1].push(c); else runs.push([d, [c]]); });
  const out = runs.map(([d, cs]) => (d === 'R' ? cs.map((c) => MIRROR[c] ?? c).reverse() : cs));
  if (rtl) out.reverse();
  return out.flat().join('');
}
/** Token-level reorder for a wrapped line with mixed styles: tokens = [{text,...}] in logical order -> tokens in visual left-to-right order, each text already visual. */
export function visualTokens(toks, rtl) {
  if (!rtl && !toks.some((k) => hasRtl(k.text))) return toks;
  const cls = toks.map((k) => (hasRtl(k.text) ? 'R' : LTR.test(k.text) ? 'L' : 'N'));
  const base = rtl ? 'R' : 'L';
  for (let i = 0; i < cls.length; i++) {
    if (cls[i] !== 'N') continue;
    let j = i; while (j < cls.length && cls[j] === 'N') j++;
    const prev = i ? cls[i - 1] : base, next = j < cls.length ? cls[j] : base;
    for (let k = i; k < j; k++) cls[k] = prev === next ? prev : base;
    i = j - 1;
  }
  const runs = []; toks.forEach((k, i) => { const d = cls[i]; if (runs.length && runs[runs.length - 1][0] === d) runs[runs.length - 1][1].push(k); else runs.push([d, [k]]); });
  const out = runs.map(([d, ks]) => (d === 'R' ? ks.map((k) => ({ ...k, text: toVisual(k.text, true) })).reverse() : ks));
  if (rtl) out.reverse();
  return out.flat();
}
