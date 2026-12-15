// Read-aloud bar for the viewer: play / pause / stop, speed, starts from the page on screen. Uses the device's speech engine (see speak.js).
import { h, setChildren, toast } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { createReader, canSpeak } from '../speak.js';
/** Returns {destroy}. host = element the bar is added to; page() = page number on screen; goto(n) = scroll there. */
export function readAloud(host, { pdf, count, page, goto }) {
  if (!canSpeak()) { toast(t('ra.unsupported')); return null; }
  let state = 'idle', noVoice = false;
  const bar = h('div', { class: 'readbar', role: 'region', 'aria-label': t('ra.title') }), info = h('span', { class: 'grow', role: 'status' }, '');
  const reader = createReader(pdf, count, { onPage: (n) => { info.textContent = t('ra.page', { n, m: count }); goto?.(n); }, onState: (s) => { state = s; if (s === 'idle') info.textContent = t('ra.title'); paint(); }, onNoVoice: () => { if (!noVoice) { noVoice = true; toast(t('ra.noVoice')); } } });
  const voices = () => speechSynthesis.getVoices().filter((v) => /^(he|iw|en)/i.test(v.lang));
  const voice = h('select', { 'aria-label': t('ra.voice'), onchange: (e) => reader.setVoice(e.target.value) }), fill = () => { const cur = voice.value; setChildren(voice, h('option', { value: '' }, t('ra.voiceAuto')), ...voices().map((v) => h('option', { value: v.voiceURI }, `${v.name} (${v.lang})`))); voice.value = cur; voice.hidden = voices().length < 2; };
  fill(); speechSynthesis.addEventListener?.('voiceschanged', fill);
  const rate = h('select', { 'aria-label': t('ra.speed'), onchange: (e) => reader.setRate(+e.target.value) }, ...[0.75, 1, 1.25, 1.5, 2].map((r) => h('option', { value: r, selected: r === 1 || null }, `${r}×`)));
  const paint = () => setChildren(bar, h('button', { class: 'icon-btn', type: 'button', 'aria-label': t(state === 'playing' ? 'ra.pause' : 'ra.play'), onclick: () => (state === 'playing' ? reader.pause() : state === 'paused' ? reader.resume() : reader.start(page())) }, icon(state === 'playing' ? 'pause' : 'play')),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('ra.stop'), onclick: () => reader.stop() }, icon('stop')), info, voice, rate, h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('close'), onclick: destroy }, icon('x')));
  function destroy() { reader.stop(); speechSynthesis.removeEventListener?.('voiceschanged', fill); bar.remove(); }
  info.textContent = t('ra.title'); paint(); host.append(bar); bar.querySelector('button')?.focus(); reader.start(page());
  return { destroy };
}
