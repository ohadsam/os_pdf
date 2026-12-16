// Suggests what a document is and a file name for it from its first lines of text (PDF text or OCR). Pure; Hebrew + English.
const TYPES = [
  ['invoice', /חשבונית|invoice|tax invoice/i], ['receipt', /קבלה|receipt|paid|שולם/i], ['id', /תעודת זהות|דרכון|passport|identity card|driver'?s? licen[sc]e|רישיון נהיגה/i],
  ['contract', /חוזה|הסכם|contract|agreement/i], ['bank', /דף חשבון|בנק|bank statement|account statement/i], ['medical', /מרשם|בדיקה|רופא|prescription|medical|clinic|lab result/i],
  ['letter', /לכבוד|בברכה|dear |sincerely|regards/i], ['report', /דו"?ח|סיכום|report|summary/i], ['form', /טופס|form\b|application/i],
];
const DATE = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/;
/** @param {string} text @returns {{kind:string|null, names:string[]}} up to three name ideas, best first (no extension) */
export function docInfo(text, lang = 'en') {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l.length >= 3 && /[\p{L}]{3}/u.test(l)), head = lines.slice(0, 12).join('\n');
  const kind = (TYPES.find(([, re]) => re.test(head)) || [null])[0];
  const clean = (s) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  const title = lines.find((l) => l.length <= 60 && l.split(' ').length <= 8) || lines[0] || '', t1 = clean(title);
  const m = DATE.exec(text || ''); let when = ''; if (m) { let [, d, mo, y] = m; if (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31) { y = y.length === 2 ? `20${y}` : y; when = `${y}-${String(mo).padStart(2, '0')}`; } }
  const names = [t1, kind && t1 ? `${t1} ${when}`.trim() : '', when && kind ? `${kind}-${when}` : ''].filter(Boolean); void lang;
  return { kind, names: [...new Set(names)].slice(0, 3) };
}
