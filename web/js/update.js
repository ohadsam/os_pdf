// Update path (owner's standing feature for every app): detect a newer version, show what's new, download + install it.
// Android: GitHub latest release -> verified APK through the native Updater. Browser: refresh the service worker, reload.
import { APP_VERSION } from './appVersion.js';
import { isNative, nativeVersion, startUpdate } from './native.js';
import { getAutoUpdate, getLastCheck, setLastCheck } from './store.js';
export const REPO = 'ohadsam/os_pdf', APK_NAME = 'pdfos.apk';
export const isNewer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
export const runningVersion = () => nativeVersion() || APP_VERSION;
/** "v1.2.3 (build 9)" / "1.2.3" -> "1.2.3" or null. */
export const versionOf = (s) => { const m = /(\d+\.\d+\.\d+)/.exec(String(s || '')); return m ? m[1] : null; };
/** Release notes written by scripts/release-notes.mjs: lines "- en: ..." and "- he: ...". Returns {en:[],he:[]}; unknown format -> everything under both. */
export function parseNotes(body) {
  const out = { en: [], he: [] }, lines = String(body || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const l of lines) { const m = /^[-*]\s*(en|he):\s*(.+)$/i.exec(l); if (m) out[m[1].toLowerCase()].push(m[2].slice(0, 300)); }
  if (!out.en.length && !out.he.length) { const all = lines.map((l) => l.replace(/^[-*#\s]+/, '').slice(0, 300)).slice(0, 12); out.en = all; out.he = all; }
  return out;
}
/** @returns {Promise<{state:'latest'|'newer'|'failed', version?:string, notes?:{en:string[],he:string[]}, running:string}>} */
export async function checkForUpdate() {
  const running = runningVersion(); setLastCheck(Date.now());
  try {
    if (isNative()) {
      const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
      if (!r.ok) return { state: 'failed', running };
      const j = await r.json(), v = versionOf(j.name) || versionOf(j.tag_name);
      if (!v) return { state: 'failed', running };
      return isNewer(v, running) ? { state: 'newer', version: v, notes: parseNotes(j.body), running } : { state: 'latest', version: v, running };
    }
    const r = await fetch('version.json', { cache: 'no-store' }); if (!r.ok) return { state: 'failed', running };
    const v = (await r.json()).version;
    if (!isNewer(v, running)) return { state: 'latest', version: v, running };
    let notes; try { const c = await (await fetch('changelog.json', { cache: 'no-store' })).json(); const e = c.find((x) => x.v === v); if (e) notes = { en: e.en, he: e.he }; } catch { /* notes are optional */ }
    return { state: 'newer', version: v, notes, running };
  } catch { return { state: 'failed', running }; }
}
/** Resolves when the service worker has a new version active (or after maxMs). */
const swReady = (reg, maxMs) => new Promise((res) => {
  const end = (v) => { clearTimeout(tm); res(v); }, tm = setTimeout(() => end(false), maxMs);
  const watch = (w) => { if (!w) return; if (w.state === 'activated') return end(true); w.addEventListener('statechange', () => { if (w.state === 'activated') end(true); }); };
  watch(reg.installing || reg.waiting); reg.addEventListener('updatefound', () => watch(reg.installing));
  if (reg.waiting) reg.waiting.postMessage?.({ type: 'skip' });
});
/** Install: native = verified download + system installer (progress events); browser = new service worker, then reload; a stuck worker is dropped and the page reloaded fresh. Never leaves the page waiting for ever. */
export async function installUpdate(onStage = () => {}) {
  if (isNative()) return startUpdate();
  try {
    onStage('downloading'); const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) { const ready = swReady(reg, 12000); await reg.update().catch(() => {}); const ok = await ready; onStage('installing');
      if (!ok) { try { for (const k of await caches.keys()) await caches.delete(k); await reg.unregister(); } catch { /* ignore */ } } }
    else { try { for (const k of await caches.keys()) await caches.delete(k); } catch { /* ignore */ } }
  } catch { onStage('error'); return false; }
  setTimeout(() => location.reload(), 600); return true;
}
/** Automatic check (on open, then at most every 6 hours) unless the person turned it off. */
export const shouldAutoCheck = (now = Date.now()) => getAutoUpdate() && now - getLastCheck() > 6 * 3600 * 1000;
export function registerWorker() {
  if (isNative() || !('serviceWorker' in navigator)) return; // the app ships its own files: a worker would only add a stale cache
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    try { if (!had || sessionStorage.getItem('pdfos.swReload')) return; sessionStorage.setItem('pdfos.swReload', '1'); } catch { return; }
    location.reload();
  });
}
