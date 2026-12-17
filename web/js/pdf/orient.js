// Which way is a scanned page turned? Read the page at 0, 90, 180 and 270 degrees and keep the turn that gives the most real words. Pure scoring + the page rotation write.
import { loadPdfLib } from './vendor.js';
/** @param {{text:string}[]} words OCR words @returns {number} how much readable text there is (letters in words of 3+ letters) */
export function orientScore(words) { let s = 0; for (const w of words) { const t = String(w.text || '').replace(/[^\p{L}]/gu, ''); if (t.length >= 3) s += t.length; } return s; }
/** @param {number[]} scores for 0, 90, 180, 270 @returns {{turn:number, sure:boolean}} turn = degrees clockwise the page must be turned; sure = clearly better than the others */
export function bestTurn(scores) { let best = 0; scores.forEach((s, i) => { if (s > scores[best]) best = i; }); const rest = scores.filter((_, i) => i !== best), second = Math.max(0, ...rest); return { turn: best * 90, sure: scores[best] >= 12 && scores[best] >= second * 1.5 }; }
/** Turns every page by `turn` degrees clockwise (on top of any turn it already has). */
export async function turnPages(bytes, turn) {
  const { PDFDocument, degrees } = await loadPdfLib(), doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false });
  for (const p of doc.getPages()) p.setRotation(degrees((((p.getRotation().angle + turn) % 360) + 360) % 360)); return doc.save();
}
