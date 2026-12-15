// The only door to the Android shell (window.NativeBridge, injected by the WebView). In a browser everything here is a safe no-op / false.
const B = () => (typeof window !== 'undefined' && window.NativeBridge && typeof window.NativeBridge.version === 'function' ? window.NativeBridge : null);
export const isNative = () => !!B();
export const nativeVersion = () => { try { return B()?.version() || null; } catch { return null; } };
const CAP = 24 * 1024 * 1024; // keep in step with BridgeLimits.kt (MAX_FILE_BYTES)
export function toBase64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
export function fromBase64(b64) { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
/** target: 'any' | 'whatsapp' | 'email' | 'sms'. Returns true when the system sheet/app was opened. */
export function shareFile(name, mime, bytes, target, subject = '', text = '') {
  const b = B(); if (!b || bytes.length > CAP) return false;
  try { return !!b.shareFile(name, mime, toBase64(bytes), target, subject, text); } catch { return false; }
}
/** Save to the Downloads folder. */
export function saveFile(name, mime, bytes) { const b = B(); if (!b || bytes.length > CAP) return false; try { return !!b.saveFile(name, mime, toBase64(bytes)); } catch { return false; } }
/** Android print dialog for a print-ready PDF. paper: a4|a5|letter|legal. Returns true when the dialog was requested. */
export function printPdf(name, bytes, paper, landscape) { const b = B(); if (!b || bytes.length > CAP || typeof b.printPdf !== 'function') return false; try { return !!b.printPdf(name, toBase64(bytes), paper, !!landscape); } catch { return false; } }
/** The files the system handed to the app ("Open with pdfOS" / "Share to pdfOS", one or several): [{name, mime, size, url}], url is fetchable. Empty when none. */
export function takeIncoming() {
  try { const j = B()?.takeIncoming(), v = j ? JSON.parse(j) : null; return (Array.isArray(v) ? v : v ? [v] : []).slice(0, 20); } catch { return []; }
}
/** In-app update: start the verified download+install; progress comes as 'pdfos-update' window events. */
export const startUpdate = () => { try { B()?.startUpdate(); return true; } catch { return false; } };
export const cancelUpdate = () => { try { B()?.cancelUpdate(); } catch { /* ignore */ } };
export const openExternal = (url) => { try { return !!B()?.openExternal(url); } catch { return false; } };
/** A short system vibration: 'tap' | 'ok' | 'warn'. false when not in the app. */
export const hapticNative = (kind) => { const b = B(); if (!b || typeof b.haptic !== 'function') return false; try { return !!b.haptic(kind); } catch { return false; } };
/** Asks the person to unlock with fingerprint / face / screen lock (Android). Resolves true when approved - and also when this is not the app or the phone has no lock set (nothing to ask). */
let evId = 0;
function viaEvent(call, evt, timeout) {
  return new Promise((res) => {
    const id = ++evId; let tm; const done = (v) => { removeEventListener(evt, on); clearTimeout(tm); res(v); }, on = (e) => { if (e.detail?.id === id) done(e.detail); };
    tm = setTimeout(() => done(null), timeout); addEventListener(evt, on); try { if (!call(id)) done(null); } catch { done(null); }
  });
}
export async function authenticate(reason) { const b = B(); if (!b || typeof b.authenticate !== 'function') return true; const r = await viaEvent((id) => b.authenticate(String(reason).slice(0, 80), id), 'pdfos-auth', 120000); return !!r?.ok; }
/** Speech to text through Android's speech service. Resolves the text, '' when nothing was said, null when unavailable. */
export const hasDictation = () => typeof B()?.dictate === 'function';
export async function dictateNative(lang) { const b = B(); if (!b || typeof b.dictate !== 'function') return null; const r = await viaEvent((id) => b.dictate(lang, id), 'pdfos-speech', 120000); return r ? String(r.text || '') : null; }
