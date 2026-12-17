// Pure: finds the places a form wants filled and proposes values. Works on pdf.js text items [{str,x,y,w,h,page}] (y = baseline from the page TOP, in points)
// and on AcroForm widgets [{name, x,y,w,h,page,type}]. A "profile" comes from templates ({name,email,phone,date,id,address,...}). No DOM.
const KINDS = [
  ['fingerprint', /(טביעת אצבע|טביעת אגודל|טביעת-אצבע|fingerprint|thumb ?print|thumbprint)/i],
  ['signature', /(חתימה|חתום|signature|sign here|signed|signer)/i],
  ['email', /(דוא["״'׳]?ל|דואר אלקטרוני|אימייל|מייל|e-?mail)/i],
  ['phone', /(טלפון|טל['׳.]|נייד|פלאפון|phone|mobile|cell|tel\b)/i],
  ['date', /(תאריך|תאר['׳.]|date)/i],
  ['id', /(ת\.?ז\.?|תעודת זהות|מספר זהות|\bid\b|passport|דרכון)/i],
  ['address', /(כתובת|address|רחוב|street|עיר|city)/i],
  ['name', /(שם פרטי|שם משפחה|שם מלא|שם(?![\u0590-\u05ff])|full name|first name|last name|\bname\b)/i],
];
export const FIELD_KINDS = KINDS.map((k) => k[0]);
export const kindOfLabel = (s) => { for (const [k, re] of KINDS) if (re.test(s)) return k; return null; };
const COLON = /[:：_]\s*$|\.{3,}$|…$/;
/** Flat PDFs: a label that ends with ":" / underscores / dots (or is followed by a gap) -> a box right after it (or below, for signature lines). */
export function detectLabels(items, pageSize = { w: 595, h: 842 }) {
  const out = [];
  for (const it of items) {
    const s = it.str.trim(); if (s.length < 2 || s.length > 40) continue;
    const kind = kindOfLabel(s) || (/[:：]\s*$/.test(s) && s.length <= 30 && /[A-Za-z\u0590-\u05ff]{2}/.test(s) ? 'other' : null); if (!kind) continue; // any "Something:" is a blank to fill, even when we do not know the word
    const labelled = COLON.test(s) || /_{2,}|\.{3,}/.test(s) || kind === 'signature' || kind === 'fingerprint';
    if (!labelled && !items.some((o) => o !== it && o.page === it.page && Math.abs(o.y - it.y) < 3 && /^[_.\s]{3,}$/.test(o.str))) continue;
    const rtl = /[֐-׿]/.test(s), cleaned = s.replace(/[_.…:：]+/g, ' ').replace(/\s+/g, ' ').trim();
    const w = kind === 'signature' ? 150 : kind === 'fingerprint' ? 60 : kind === 'address' ? 220 : 130, hgt = kind === 'signature' ? 50 : kind === 'fingerprint' ? 60 : Math.max(14, it.h || 12);
    // a hebrew label sits at the right of its blank: the box goes LEFT of the label; latin: right of it
    let x = rtl ? it.x - w - 4 : it.x + it.w + 4; if (x < 12 || x + w > pageSize.w - 12) x = Math.min(Math.max(12, x), pageSize.w - w - 12);
    const y = kind === 'signature' || kind === 'fingerprint' ? it.y - hgt + 6 : it.y - hgt + 3;
    out.push({ kind, label: cleaned, page: it.page, x, y: Math.max(8, y), w, h: hgt, rtl });
  }
  // lines drawn with underscores / dots / dashes are blanks too, even without a label next to them
  for (const it of items) { if (it.w >= 40 && /^[\s_.\-–—]{4,}$/.test(it.str)) out.push({ kind: 'other', label: '', page: it.page, x: it.x, y: Math.max(8, it.y - 14), w: Math.min(it.w, 260), h: 16, rtl: false }); }
  // de-duplicate boxes that overlap
  return out.filter((a, i) => !out.slice(0, i).some((b) => b.page === a.page && Math.abs(b.x - a.x) < 10 && Math.abs(b.y - a.y) < 8));
}
/** AcroForm widgets -> kinds by their field name / tooltip. */
export const detectWidgets = (widgets) => widgets.map((w) => ({ ...w, kind: kindOfLabel(`${w.name || ''} ${w.alt || ''}`) || 'text' }));
const pad = (n) => String(n).padStart(2, '0');
/** Value to type for a kind, from the saved profile; dates default to today in dd/mm/yyyy. */
export function valueFor(kind, profile, now = new Date()) {
  if (kind === 'date') return profile.date === 'off' ? '' : `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
  const v = profile[kind]; return typeof v === 'string' ? v : '';
}
