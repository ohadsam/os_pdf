// Read aloud with the device's own speech engine (window.speechSynthesis): nothing is sent anywhere by the app. Pure helpers (chunking, language) + a small page-by-page reader.
import { pageText } from './pdf/engine.js';
const HEB = /[֐-׿]/g, LAT = /[A-Za-z]/g;
/** 'he-IL' when most letters are Hebrew, else 'en-US'. */
export function langOf(text) { const he = (text.match(HEB) || []).length, la = (text.match(LAT) || []).length; return he > la ? 'he-IL' : 'en-US'; }
/** Splits text into pieces of at most `max` characters, at sentence ends when possible (engines stop on very long utterances). */
export function chunk(text, max = 220) {
  const out = []; let buf = '';
  const push = () => { const s = buf.trim(); if (s) out.push(s); buf = ''; };
  for (const sent of String(text).replace(/\s+/g, ' ').split(/(?<=[.!?…։؟])\s+/)) {
    if (sent.length > max) { push(); let rest = sent; while (rest.length > max) { let i = rest.lastIndexOf(' ', max); if (i < max / 2) i = max; out.push(rest.slice(0, i).trim()); rest = rest.slice(i); } buf = rest; continue; }
    if ((buf + ' ' + sent).length > max) push(); buf += (buf ? ' ' : '') + sent;
  }
  push(); return out.filter(Boolean);
}
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
const voiceFor = (lang) => { const v = speechSynthesis.getVoices(), base = lang.slice(0, 2), alt = base === 'he' ? ['he', 'iw'] : [base]; return v.find((x) => x.lang === lang) || v.find((x) => alt.some((a) => x.lang.toLowerCase().startsWith(a))) || null; };
/** Reads pages one after another. cb: {onPage(n), onState('playing'|'paused'|'idle'), onNoVoice(lang)}. */
export function createReader(pdf, count, cb) {
  let run = 0, rate = 1, page = 1, paused = false, chosen = '';
  const say = (text, lang) => new Promise((res) => {
    const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = rate; const v = (chosen && speechSynthesis.getVoices().find((x) => x.voiceURI === chosen)) || voiceFor(lang); if (v) u.voice = v; else if (lang.startsWith('he')) cb.onNoVoice?.(lang);
    u.onend = res; u.onerror = res; speechSynthesis.speak(u);
  });
  async function loop(id) {
    while (id === run && page <= count) {
      cb.onPage?.(page); const text = await pageText(pdf, page).catch(() => '');
      for (const part of chunk(text)) { if (id !== run) return; await say(part, langOf(part)); }
      if (id !== run) return; page++;
    }
    if (id === run) { cb.onState('idle'); page = 1; }
  }
  return {
    start(from = 1) { speechSynthesis.cancel(); page = from; paused = false; run++; cb.onState('playing'); loop(run); },
    pause() { if (paused) return; paused = true; speechSynthesis.pause(); cb.onState('paused'); },
    resume() { if (!paused) return; paused = false; speechSynthesis.resume(); cb.onState('playing'); },
    stop() { run++; paused = false; speechSynthesis.cancel(); cb.onState('idle'); },
    setVoice(uri) { chosen = uri || ''; if (!paused && run) { const p = page; speechSynthesis.cancel(); run++; page = p; cb.onState('playing'); loop(run); } },
    setRate(r) { rate = r; if (!paused && run) { const p = page; speechSynthesis.cancel(); run++; page = p; cb.onState('playing'); loop(run); } },
    get playing() { return run > 0 && !paused; },
  };
}

/** Reads a piece of text (a note, a selection) with the device's speech engine. Returns {stop()}; onEnd runs when it finishes or is stopped. */
export function speakText(text, { rate = 1, onEnd } = {}) {
  let live = true; speechSynthesis.cancel();
  const say = (part) => new Promise((res) => { const lang = langOf(part), u = new SpeechSynthesisUtterance(part); u.lang = lang; u.rate = rate; const v = voiceFor(lang); if (v) u.voice = v; u.onend = res; u.onerror = res; speechSynthesis.speak(u); });
  (async () => { for (const part of chunk(text)) { if (!live) break; await say(part); } live = false; onEnd?.(); })();
  return { stop() { if (live) { live = false; speechSynthesis.cancel(); } } };
}
