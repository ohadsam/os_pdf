// Which OCR words of a picture are sensitive (ID, card, e-mail, phone, IBAN)? Looks at each word and at runs of up to 4 neighbouring words on the same line. Pure.
import { kindsIn } from './sensitive.js';
/** @param {{text:string,x0:number,y0:number,x1:number,y1:number}[]} words @returns {number[]} indexes of words to black out */
export function sensitiveWords(words) {
  const hit = new Set(), sameLine = (a, b) => Math.abs((a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2) < Math.max(a.y1 - a.y0, b.y1 - b.y0) * 0.7;
  for (let i = 0; i < words.length; i++) {
    if (hit.has(i)) continue;
    for (let n = 1; n <= 4 && i + n <= words.length; n++) {
      if (n > 1 && !sameLine(words[i + n - 2], words[i + n - 1])) break;
      const run = words.slice(i, i + n), has = (r) => kindsIn(r.map((w) => w.text).join(' ')).length > 0; if (!has(run) || (n > 1 && (has(run.slice(1)) || has(run.slice(0, -1))))) continue; // only the smallest run that matches
      run.forEach((_, k) => hit.add(i + k)); break;
    }
  }
  return [...hit];
}
