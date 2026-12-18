// The list of things the "check this device" screen tests. Each check is a small function returning 'ok', 'no' (not available) or a short note. Browser-only checks are fed through `env` so the logic can be unit-tested with a fake one.
/** @param {object} env window-like: navigator, matchMedia, isSecureContext... @returns {{id:string, run:()=>Promise<string>|string}[]} */
export function checkList(env = globalThis) {
  const nav = env.navigator || {};
  return [
    { id: 'secure', run: () => (env.isSecureContext ? 'ok' : 'no') },
    { id: 'storage', run: () => { try { const k = 'pdfos.__t'; env.localStorage.setItem(k, '1'); env.localStorage.removeItem(k); return 'ok'; } catch { return 'no'; } } },
    { id: 'offline', run: async () => ((await nav.serviceWorker?.getRegistration?.()) ? 'ok' : 'no') },
    { id: 'camera', run: async () => { try { const d = await nav.mediaDevices.enumerateDevices(); const n = d.filter((x) => x.kind === 'videoinput').length; return n ? `ok (${n})` : 'no'; } catch { return 'no'; } } },
    { id: 'share', run: () => (typeof nav.share === 'function' ? 'ok' : 'no') },
    { id: 'clipboard', run: () => (nav.clipboard?.writeText ? 'ok' : 'no') },
    { id: 'touch', run: () => (nav.maxTouchPoints > 0 ? `ok (${nav.maxTouchPoints})` : 'no') },
    { id: 'speak', run: () => { const s = env.speechSynthesis; if (!s) return 'no'; const v = s.getVoices?.() || []; return v.length ? `ok (${v.some((x) => /^he/i.test(x.lang)) ? 'he+' : 'no he, '}${v.length})` : 'no voices'; } },
    { id: 'listen', run: () => (env.SpeechRecognition || env.webkitSpeechRecognition ? 'ok' : 'no') },
    { id: 'memory', run: () => (nav.deviceMemory ? `${nav.deviceMemory} GB` : '?') },
  ];
}
/** Runs every check; a check that throws is reported as 'no'. @returns {Promise<[string,string][]>} */
export async function runChecks(list) { const out = []; for (const c of list) { let r; try { r = await c.run(); } catch { r = 'no'; } out.push([c.id, String(r)]); } return out; }
