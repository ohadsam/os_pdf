// Sensible names for files we save: what was done tells in the name (…-signed.pdf, …-filled.pdf). Pure.
import { baseName } from '../util.js';
const TAGS = /-(pdfOS|signed|edited|filled|filled-signed|redacted|marked)$/i;
/** items = editor items ({kind, mark, sig}); filled = real form fields were filled. */
export function outName(name, items = [], filled = false) {
  const stem = baseName(name).replace(TAGS, '') || 'document', sig = items.some((i) => i.sig), redact = items.some((i) => i.kind === 'mark' && (i.mark === 'redact' || i.mark === 'rpen')), mark = items.some((i) => i.kind === 'mark');
  const tag = filled && sig ? 'filled-signed' : filled ? 'filled' : sig ? 'signed' : redact ? 'redacted' : mark ? 'marked' : items.length ? 'edited' : 'pdfOS';
  return `${stem}-${tag}.pdf`;
}
