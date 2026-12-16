// Signature sheet: pick a saved signature, or draw a new one with a finger/mouse (optionally keep it for next time). Resolves to a PNG data URL or null.
import { h } from '../util.js';
import { t } from '../i18n.js';
import { openSheet } from './sheet.js';
import { getTemplates, addTemplate } from '../templates.js';
import { cropInk, signatureFromPhoto } from './imageTools.js';
import { pickFiles } from '../doc.js';
import { toast } from '../util.js';
import { anim } from './art.js';
export function signatureSheet() {
  return new Promise((res) => {
    let done = false; const fin = (v, close) => { if (!done) { done = true; close(); res(v); } };
    const s = openSheet((close) => {
      const canvas = h('canvas', { class: 'sign-canvas', width: 900, height: 360, role: 'img', 'aria-label': t('sig.pad') }), g = canvas.getContext('2d');
      g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#14213d'; let drawing = false, last = null, inked = false;
      const pos = (e) => { const r = canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * canvas.width, ((e.clientY - r.top) / r.height) * canvas.height]; };
      canvas.addEventListener('pointerdown', (e) => { drawing = true; canvas.setPointerCapture(e.pointerId); last = pos(e); g.beginPath(); g.arc(last[0], last[1], 3.5, 0, 7); g.fillStyle = '#14213d'; g.fill(); inked = true; });
      canvas.addEventListener('pointermove', (e) => { if (!drawing) return; const p = pos(e); g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(p[0], p[1]); g.stroke(); last = p; });
      const up = () => { drawing = false; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
      const keep = h('input', { type: 'checkbox', id: 'sig-keep', checked: true }), saved = getTemplates().filter((x) => x.kind === 'signature');
      return [anim('signature-draw', 48), h('h2', null, t('sig.title')),
        saved.length > 0 && h('div', null, h('p', { class: 'muted' }, t('sig.saved')), h('div', { class: 'seg' }, ...saved.map((x) => h('button', { class: 'chip', type: 'button', onclick: () => fin(x.data, close) }, h('img', { class: 'thumb', src: x.data, alt: x.name }), x.name)))),
        h('p', { class: 'muted' }, t('sig.draw')), canvas,
        h('label', { class: 'row', for: 'sig-keep' }, keep, t('sig.keep')),
        h('div', { class: 'actions' },
          h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { g.clearRect(0, 0, canvas.width, canvas.height); inked = false; } }, t('sig.clear')),
          h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => { const [f] = await pickFiles({ accept: 'image/png,image/jpeg' }); if (!f) return; try { const d = await signatureFromPhoto(f); if (!d) { toast(t('sig.noInk')); return; } if (keep.checked) addTemplate({ kind: 'signature', name: t('sig.name'), data: d }); fin(d, close); } catch { toast(t('err.image')); } } }, t('sig.upload')),
          h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { const d = inked ? cropInk(canvas) : null; if (!d) { toast(t('sig.empty')); return; } if (keep.checked && addTemplate({ kind: 'signature', name: t('sig.name'), data: d }) !== 'ok') toast(t('tpl.notSaved')); fin(d, close); } }, t('sig.use'))),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => fin(null, close) }, t('cancel'))];
    }, { label: t('sig.title') });
    new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); if (!done) { done = true; res(null); } } }).observe(document.body, { childList: true, subtree: true });
  });
}
