// Signature sheet: pick a saved signature, or draw a new one with a finger/mouse (optionally keep it for next time). Resolves to a PNG data URL or null.
import { h } from '../util.js';
import { t } from '../i18n.js';
import { openSheet } from './sheet.js';
import { getTemplates, addTemplate } from '../templates.js';
import { cropInk, signatureFromPhoto } from './imageTools.js';
import { pickFiles } from '../doc.js';
import { toast } from '../util.js';
import { anim } from './art.js';
const PADS = { // what each kind of pad looks like
  signature: { w: 900, h: 360, title: 'sig.title', draw: 'sig.draw', keep: 'sig.keep', name: 'sig.name', pad: 'sig.pad', art: 'signature-draw', photo: true },
  handwriting: { w: 900, h: 600, title: 'hw.title', draw: 'hw.draw', keep: 'hw.keep', name: 'hw.name', pad: 'hw.pad', photo: true },
  fingerprint: { w: 520, h: 520, title: 'fp.title', draw: 'fp.draw', keep: 'fp.keep', name: 'fp.name', pad: 'fp.pad', photo: true, print: true },
};
const INK = '#14213d';
/** One ink print of a finger: ridges as broken rings inside an oval, slightly off-centre like a real press. Pure canvas drawing. */
export function inkPrint(g, x, y, rx, ry, seed = Math.random()) {
  const rnd = (() => { let a = Math.floor(seed * 1e9) || 1; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
  g.save(); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.clip(); g.fillStyle = INK; g.globalAlpha = 0.16; g.fillRect(x - rx, y - ry, rx * 2, ry * 2); g.globalAlpha = 0.92; g.strokeStyle = INK; g.lineWidth = Math.max(2, rx / 16);
  const cx = x + rx * 0.06, cy = y - ry * 0.12, gap = Math.max(4, rx / 9);
  for (let r = gap * 0.6; r < Math.max(rx, ry) * 1.3; r += gap) { g.setLineDash([r * (1.6 + rnd() * 2.4), Math.max(2, gap * (0.2 + rnd() * 0.5))]); g.lineDashOffset = rnd() * 80; g.beginPath(); g.ellipse(cx, cy + r * 0.12, r * (0.85 + rnd() * 0.06), r * (1 + rnd() * 0.07), (rnd() - 0.5) * 0.25, 0, 7); g.stroke(); }
  g.restore();
}
export const signatureSheet = () => padSheet('signature');
/** @param {'signature'|'handwriting'|'fingerprint'} kind @returns {Promise<string|null>} PNG data URL of the drawing (cropped to the ink), or null */
export function padSheet(kind = 'signature') {
  const C = PADS[kind] || PADS.signature;
  return new Promise((res) => {
    let done = false; const fin = (v, close) => { if (!done) { done = true; close(); res(v); } };
    const s = openSheet((close) => {
      const canvas = h('canvas', { class: 'sign-canvas', width: C.w, height: C.h, role: 'img', 'aria-label': t(C.pad) }), g = canvas.getContext('2d');
      g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#14213d'; let drawing = false, last = null, inked = false;
      const pos = (e) => { const r = canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * canvas.width, ((e.clientY - r.top) / r.height) * canvas.height]; };
      canvas.addEventListener('pointerdown', (e) => { if (C.print) { const r = canvas.getBoundingClientRect(), k = canvas.width / r.width, pw = e.pointerType === 'mouse' ? 0 : Math.min(r.width * 0.5, Math.max(e.width || 0, e.height || 0)), p = pos(e), rx = Math.max(28, (pw ? pw * 0.5 : 36) * k) , ry = rx * 1.25; inkPrint(g, p[0], p[1], rx, ry); inked = true; return; } drawing = true; canvas.setPointerCapture(e.pointerId); last = pos(e); g.beginPath(); g.arc(last[0], last[1], 3.5, 0, 7); g.fillStyle = '#14213d'; g.fill(); inked = true; });
      canvas.addEventListener('pointermove', (e) => { if (!drawing) return; const p = pos(e); g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(p[0], p[1]); g.stroke(); last = p; });
      const up = () => { drawing = false; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
      const keep = h('input', { type: 'checkbox', id: 'sig-keep', checked: true }), saved = getTemplates().filter((x) => x.kind === kind);
      return [C.art && anim(C.art, 48), h('h2', null, t(C.title)),
        saved.length > 0 && h('div', null, h('p', { class: 'muted' }, t('sig.saved')), h('div', { class: 'seg' }, ...saved.map((x) => h('button', { class: 'chip', type: 'button', onclick: () => fin(x.data, close) }, h('img', { class: 'thumb', src: x.data, alt: x.name }), x.name)))),
        h('p', { class: 'muted' }, t(C.draw)), canvas,
        h('label', { class: 'row', for: 'sig-keep' }, keep, t(C.keep)),
        h('div', { class: 'actions' },
          h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { g.clearRect(0, 0, canvas.width, canvas.height); inked = false; } }, t('sig.clear')),
          h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => { const [f] = await pickFiles({ accept: 'image/png,image/jpeg' }); if (!f) return; try { const d = await signatureFromPhoto(f); if (!d) { toast(t('sig.noInk')); return; } if (keep.checked) addTemplate({ kind, name: t(C.name), data: d }); fin(d, close); } catch { toast(t('err.image')); } } }, t('sig.upload')),
          h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { const d = inked ? cropInk(canvas) : null; if (!d) { toast(t('sig.empty')); return; } if (keep.checked && addTemplate({ kind, name: t(C.name), data: d }) !== 'ok') toast(t('tpl.notSaved')); fin(d, close); } }, t('sig.use'))),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => fin(null, close) }, t('cancel'))];
    }, { label: t(C.title) });
    new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); if (!done) { done = true; res(null); } } }).observe(document.body, { childList: true, subtree: true });
  });
}
