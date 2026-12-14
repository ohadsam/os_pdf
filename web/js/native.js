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
/** A file the system handed to the app ("Open with pdfOS" / "Share to pdfOS"): {name, mime, size, url} or null; url is fetchable. */
export function takeIncoming() { try { const j = B()?.takeIncoming(); return j ? JSON.parse(j) : null; } catch { return null; } }
/** In-app update: start the verified download+install; progress comes as 'pdfos-update' window events. */
export const startUpdate = () => { try { B()?.startUpdate(); return true; } catch { return false; } };
export const cancelUpdate = () => { try { B()?.cancelUpdate(); } catch { /* ignore */ } };
export const openExternal = (url) => { try { return !!B()?.openExternal(url); } catch { return false; } };
/** A short system vibration: 'tap' | 'ok' | 'warn'. false when not in the app. */
export const hapticNative = (kind) => { const b = B(); if (!b || typeof b.haptic !== 'function') return false; try { return !!b.haptic(kind); } catch { return false; } };
