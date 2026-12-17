// Finds text that looks like personal or financial details: an Israeli ID number, a payment card, an e-mail address, a phone number, an IBAN. Pure; the person always reviews before anything is hidden.
const luhn = (d) => { let s = 0; [...d].reverse().forEach((c, i) => { let n = +c; if (i % 2) { n *= 2; if (n > 9) n -= 9; } s += n; }); return s % 10 === 0; };
/** The Israeli ID check digit (9 digits, weights 1-2). */
export const idOk = (d) => /^\d{9}$/.test(d) && [...d].reduce((a, c, i) => { let n = +c * (i % 2 ? 2 : 1); if (n > 9) n -= 9; return a + n; }, 0) % 10 === 0;
/** @returns {('id'|'card'|'email'|'phone'|'iban')[]} the kinds found in one piece of text */
export function kindsIn(str) {
  const s = String(str), out = new Set();
  if (/[\w.+-]+@[\w-]+\.[\w.-]{2,}/.test(s)) out.add('email');
  if (/\bIL\d{2}[ ]?(?:\d{4}[ ]?){4}\d{3}\b/i.test(s) || /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}\b/.test(s)) out.add('iban');
  for (const m of s.matchAll(/\d(?:[ -]?\d){12,18}/g)) { const d = m[0].replace(/\D/g, ''); if (d.length >= 13 && d.length <= 19 && luhn(d)) out.add('card'); }
  for (const m of s.matchAll(/(?<![\d])\d{9}(?![\d])/g)) if (idOk(m[0])) out.add('id');
  if (/(?:\+972[ -]?|0)(?:5\d|[23489]|7\d)[ -]?\d{3}[ -]?\d{4}\b/.test(s)) out.add('phone');
  return [...out];
}
