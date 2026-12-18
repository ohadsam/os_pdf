// "Fill by voice": splits what was said into the saved-detail kinds (name, phone, e-mail, ID, address, date) by the spoken keywords. Pure.
const KEYS = [['name', /(?:^|\s)(?:שם מלא|שם פרטי|שם|full name|my name is|name)(?=\s|$)/i], ['phone', /(?:^|\s)(?:טלפון|נייד|פלאפון|phone|mobile|cell)(?=\s|$)/i], ['email', /(?:^|\s)(?:אימייל|מייל|דואר אלקטרוני|e-?mail)(?=\s|$)/i], ['id', /(?:^|\s)(?:תעודת זהות|ת\.?ז\.?|מספר זהות|id number|id)(?=\s|$)/i], ['address', /(?:^|\s)(?:כתובת|address)(?=\s|$)/i], ['date', /(?:^|\s)(?:תאריך|date)(?=\s|$)/i]];
const DIGITS = { אפס: 0, אחת: 1, אחד: 1, שתיים: 2, שניים: 2, שלוש: 3, שלושה: 3, ארבע: 4, ארבעה: 4, חמש: 5, חמישה: 5, שש: 6, שישה: 6, שבע: 7, שבעה: 7, שמונה: 8, תשע: 9, תשעה: 9, zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, oh: 0 };
const spokenDigits = (s) => s.split(/\s+/).map((w) => (w in DIGITS ? String(DIGITS[w]) : w)).join(' ');
/** @param {string} text what the speech engine heard @returns {Record<string,string>} */
export function parseVoice(text) {
  const src = ` ${String(text).replace(/[,،]/g, ' ').replace(/\s+/g, ' ').trim()}`, hits = [];
  for (const [kind, re] of KEYS) { const g = new RegExp(re.source, 'gi'); let m; while ((m = g.exec(src))) hits.push({ kind, at: m.index, end: m.index + m[0].length }); }
  hits.sort((a, b) => a.at - b.at); const out = {};
  hits.forEach((h, i) => { let v = src.slice(h.end, hits[i + 1] ? hits[i + 1].at : src.length).trim().replace(/^(is|הוא|היא|:)\s+/i, ''); if (!v || out[h.kind]) return;
    if (h.kind === 'phone' || h.kind === 'id') v = spokenDigits(v).replace(/\s*[-–]\s*/g, '').replace(/(?<=\d)\s+(?=\d)/g, '');
    if (h.kind === 'email') v = v.replace(/\s+at\s+/gi, '@').replace(/\s*(?:שטרודל|בשטרודל)\s*/g, '@').replace(/\s+dot\s+/gi, '.').replace(/\s*נקודה\s*/g, '.').replace(/\s+/g, '');
    out[h.kind] = v; });
  return out;
}
