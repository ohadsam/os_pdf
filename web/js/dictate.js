// Voice typing: Android's speech service in the app, the browser's own recogniser elsewhere. Both are the system's services (audio may be processed online by them); the app itself sends nothing.
import { hasDictation, dictateNative } from './native.js';
const SR = () => (typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null);
export const canDictate = () => hasDictation() || !!SR();
/** lang: 'he-IL' | 'en-US'. Resolves the recognised text ('' = nothing heard) or null when not available. */
export async function dictate(lang) {
  if (hasDictation()) return dictateNative(lang);
  const R = SR(); if (!R) return null;
  return new Promise((res) => { const r = new R(); r.lang = lang; r.interimResults = false; r.maxAlternatives = 1; r.onresult = (e) => res(e.results[0]?.[0]?.transcript || ''); r.onerror = () => res(''); r.onend = () => res(''); try { r.start(); } catch { res(null); } });
}
