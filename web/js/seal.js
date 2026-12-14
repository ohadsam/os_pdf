// Tamper-evident seal: a detached signature (ECDSA P-256, WebCrypto) over a file's SHA-256 made with a key that never leaves this device (non-extractable, kept in IndexedDB).
// The seal is a small JSON file you can send with the PDF. Anyone with pdfOS can check that the PDF is byte-for-byte the one sealed, and by which device key (fingerprint). It does not prove who the person is.
const enc = new TextEncoder(), hex = (u) => [...new Uint8Array(u)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u))), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' };
export const sha256 = async (bytes) => hex(await crypto.subtle.digest('SHA-256', bytes));
const message = (s) => enc.encode(`pdfos-seal-v1|${s.sha256}|${s.created}|${s.size}`);
export const fingerprint = async (jwk) => (await sha256(enc.encode(`${jwk.x}.${jwk.y}`))).slice(0, 16).toUpperCase().replace(/(.{4})(?=.)/g, '$1-');
/** Seals `bytes` with the given key pair. Pure apart from WebCrypto (tests pass their own key pair). */
export async function createSeal(bytes, name, kp, now = new Date()) {
  const jwk = await crypto.subtle.exportKey('jwk', kp.publicKey), seal = { app: 'pdfos', kind: 'seal', v: 1, name: String(name).slice(0, 120), size: bytes.length, sha256: await sha256(bytes), created: now.toISOString(), publicKey: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y } };
  seal.signature = b64(await crypto.subtle.sign(SIG, kp.privateKey, message(seal))); seal.fingerprint = await fingerprint(seal.publicKey); return seal;
}
/** {ok, sameFile, validSignature, fingerprint, created} - never throws on a bad seal. */
export async function checkSeal(bytes, seal) {
  try {
    if (!seal || seal.app !== 'pdfos' || seal.kind !== 'seal' || seal.v !== 1 || typeof seal.signature !== 'string' || typeof seal.sha256 !== 'string' || seal.signature.length > 400) return { ok: false, sameFile: false, validSignature: false };
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: seal.publicKey.x, y: seal.publicKey.y, ext: true }, ALG, false, ['verify']);
    const validSignature = await crypto.subtle.verify(SIG, key, unb64(seal.signature), message(seal)), sameFile = seal.sha256 === await sha256(bytes) && seal.size === bytes.length;
    return { ok: validSignature && sameFile, sameFile, validSignature, fingerprint: await fingerprint(seal.publicKey), created: seal.created };
  } catch { return { ok: false, sameFile: false, validSignature: false }; }
}
// ---- the device key (browser only) ----
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('pdfos-seal', 1); r.onupgradeneeded = () => r.result.createObjectStore('keys'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = (db, mode, fn) => new Promise((res, rej) => { const r = fn(db.transaction('keys', mode).objectStore('keys')); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
/** This device's key pair; made on first use (the private key cannot be exported). */
export async function deviceKeys() {
  const db = await idb(); let kp = await tx(db, 'readonly', (s) => s.get('device'));
  if (!kp) { kp = await crypto.subtle.generateKey(ALG, false, ['sign', 'verify']); await tx(db, 'readwrite', (s) => s.put(kp, 'device')); } db.close(); return kp;
}
