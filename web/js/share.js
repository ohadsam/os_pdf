// Exporting a finished file: WhatsApp / e-mail / SMS / any app / save. On Android the file itself goes through the native bridge (FileProvider);
// in a browser the Web Share sheet is used when it can carry files, otherwise the file is downloaded and the message app is opened (browsers cannot attach files).
import { isNative, shareFile, saveFile } from './native.js';
export const TARGETS = ['whatsapp', 'email', 'sms', 'any'];
/** The text links that carry a message but never a file (browser fallback). All text percent-encoded. */
export function messageLinks(subject, text) {
  const t = encodeURIComponent(text);
  return { whatsapp: `https://wa.me/?text=${t}`, email: `mailto:?subject=${encodeURIComponent(subject)}&body=${t}`, sms: `sms:?&body=${t}` };
}
export function download(name, mime, bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime })), a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
/** @returns {Promise<'shared'|'native'|'downloaded'|'saved'|'failed'>} */
export async function sendFile({ name, mime, bytes, target, subject, text }) {
  if (target === 'save') { if (isNative()) return saveFile(name, mime, bytes) ? 'saved' : 'failed'; download(name, mime, bytes); return 'downloaded'; }
  if (isNative()) return shareFile(name, mime, bytes, target, subject, text) ? 'native' : 'failed';
  const file = new File([bytes], name, { type: mime });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: subject, text }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'failed'; } }
  download(name, mime, bytes);
  const l = messageLinks(subject, text); if (l[target]) window.open(l[target], '_blank', 'noopener');
  return 'downloaded';
}
