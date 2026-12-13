// Editor screen: add text, a signature, a picture or a saved template onto pages; drag, resize, delete; auto-fill detected form places; save a NEW file.
// Additions live in cur.items (fractions of the page) so zoom never moves them; the original bytes are never changed.
import { h, setChildren, toast, announce, $ } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur } from '../doc.js';
import { mountPages } from './pages.js';
import { openSheet } from './sheet.js';
import { signatureSheet } from './signpad.js';
import { resultSheet } from './shareSheet.js';
import { run } from './viewer.js';
import { getTemplates, profileFrom, dataToBytes } from '../templates.js';
import { fileToDataUrl } from './imageTools.js';
import { pickFiles } from '../doc.js';
import { pageSizes, textItems, widgets } from '../pdf/engine.js';
import { detectLabels, detectWidgets, valueFor } from '../pdf/fields.js';
import { applyItems } from '../pdf/save.js';
import { safeCopy } from '../convert/fromPdf.js';
import { go } from '../router.js';
import { baseName } from '../util.js';
const COLORS = ['#111111', '#1b3fa0', '#b00020'];
let mounted = null, sel = null, visible = 1, hist = [], sugs = [], overlays = new Map(), els = new Map(), bar = null, cleanup = [];
const uid = () => Math.random().toString(36).slice(2, 9);
export function unmountEditor() { mounted?.destroy(); mounted = null; sel = null; sugs = []; overlays = new Map(); els = new Map(); bar?.remove(); bar = null; cleanup.forEach((f) => f()); cleanup = []; }
const snap = () => { hist.push(cur.items.map((i) => ({ ...i }))); if (hist.length > 40) hist.shift(); };
export async function editorPage(main) {
  if (!cur.pdf) { go('/'); return; }
  main.classList.add('wide'); hist = []; sel = null; sugs = [];
  const host = h('div', { class: 'viewer', id: 'pages', tabindex: '0', role: 'region', 'aria-label': t('v.pages') }), ind = h('span', null, ''), tools = h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': t('e.tools') },
    tb('back', t('back'), () => go('/view'), 'flip-rtl'), h('span', { class: 'tb-sep' }),
    tb('text', t('e.text'), addText), tb('sign', t('e.sign'), addSign), tb('image', t('e.image'), addImage), tb('stamp', t('e.tpl'), addTemplateItem), tb('wand', t('e.auto'), autoFill),
    h('span', { class: 'tb-sep' }), tb('undo', t('e.undo'), undo), tb('save', t('e.save'), save, '', true));
  setChildren(main, h('h1', { class: 'sr-only' }, cur.name), tools, host, h('div', { class: 'pageind', 'aria-hidden': 'true' }, ind));
  if (!cur.sizes.length) cur.sizes = await pageSizes(cur.pdf);
  mounted?.destroy(); overlays = new Map(); els = new Map();
  mounted = mountPages(host, cur.pdf, cur.sizes, { onPage: (n) => { visible = n; ind.textContent = `${n} / ${cur.sizes.length}`; }, overlay: (n) => { const o = h('div', { class: 'ovl' }); o.addEventListener('pointerdown', (e) => { if (e.target === o) select(null); }); overlays.set(n, o); return o; } });
  cur.items.forEach(draw); ind.textContent = `1 / ${cur.sizes.length}`; announce(t('e.hint'));
  const key = (e) => { if (!sel || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; const it = item(sel), d = e.shiftKey ? 0.02 : 0.005;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(); } else if (e.key.startsWith('Arrow')) { e.preventDefault(); snap(); it.x = clamp(it.x + (e.key === 'ArrowRight' ? d : e.key === 'ArrowLeft' ? -d : 0)); it.y = clamp(it.y + (e.key === 'ArrowDown' ? d : e.key === 'ArrowUp' ? -d : 0)); place(it); } };
  document.addEventListener('keydown', key); cleanup.push(() => document.removeEventListener('keydown', key));
}
const tb = (ic, label, fn, cls = '', primary = false) => h('button', { class: `tb${primary ? ' on' : ''}`, type: 'button', onclick: fn, 'aria-label': label }, icon(ic, cls), h('span', null, label));
const clamp = (v) => Math.min(0.98, Math.max(0, v)), item = (id) => cur.items.find((i) => i.id === id), sizeOf = (n) => cur.sizes[n - 1];
function draw(it) {
  let el = els.get(it.id); const ov = overlays.get(it.page); if (!ov) return;
  if (!el) {
    el = h('div', { class: `it ${it.kind}`, tabindex: '0', role: 'button', 'data-id': it.id }); els.set(it.id, el); ov.append(el);
    let start = null;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); select(it.id); start = { cx: e.clientX, cy: e.clientY, x: it.x, y: it.y, moved: false, r: ov.getBoundingClientRect() }; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => { if (!start) return; const dx = e.clientX - start.cx, dy = e.clientY - start.cy; if (!start.moved && Math.hypot(dx, dy) < 4) return; if (!start.moved) { snap(); start.moved = true; } it.x = clamp(start.x + dx / start.r.width); it.y = clamp(start.y + dy / start.r.height); place(it); });
    const end = () => { start = null; }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('focus', () => select(it.id));
  }
  place(it);
}
function place(it) {
  const el = els.get(it.id); if (!el) return; const s = sizeOf(it.page);
  el.style.left = `${it.x * 100}%`; el.style.top = `${it.y * 100}%`; el.classList.toggle('sel', sel === it.id);
  if (it.kind === 'text') { el.style.fontSize = `${(it.size / s.w) * 100}cqw`; el.style.color = it.color; el.textContent = it.text; el.dir = 'auto'; el.setAttribute('aria-label', `${t('e.text')}: ${it.text}`); }
  else { el.style.width = `${it.w * 100}%`; if (!el.firstChild) el.append(h('img', { src: it.src, alt: t('e.image') })); }
}
function select(id) {
  sel = id; els.forEach((el, k) => el.classList.toggle('sel', k === id)); bar?.remove(); bar = null; if (!id) return;
  const it = item(id), b = (ic, label, fn) => h('button', { class: 'tb', type: 'button', onclick: fn, 'aria-label': label }, icon(ic), h('span', null, label));
  bar = h('div', { class: 'itbar', role: 'toolbar', 'aria-label': t('e.selected') }, b('minus', t('e.smaller'), () => resize(-1)), b('plus', t('e.bigger'), () => resize(1)),
    it.kind === 'text' && b('edit', t('e.editText'), editText), it.kind === 'text' && b('sun', t('e.color'), recolor), b('file', t('e.copy'), copy), b('trash', t('e.delete'), remove), b('check', t('e.done'), () => select(null)));
  $('#app').append(bar);
}
function resize(d) { const it = item(sel); if (!it) return; snap(); if (it.kind === 'text') it.size = Math.min(96, Math.max(6, Math.round(it.size * (d > 0 ? 1.15 : 0.87)))); else it.w = Math.min(0.95, Math.max(0.04, it.w * (d > 0 ? 1.15 : 0.87))); place(it); }
function recolor() { const it = item(sel); snap(); it.color = COLORS[(COLORS.indexOf(it.color) + 1) % COLORS.length]; place(it); }
function remove() { const it = item(sel); if (!it) return; snap(); cur.items = cur.items.filter((i) => i !== it); els.get(it.id)?.remove(); els.delete(it.id); select(null); announce(t('e.deleted')); }
function copy() { const it = item(sel); if (!it) return; snap(); const c = { ...it, id: uid(), x: clamp(it.x + 0.03), y: clamp(it.y + 0.03) }; cur.items.push(c); draw(c); select(c.id); }
async function editText() { const it = item(sel), v = await textSheet(it.text); if (v == null || !v.trim()) return; snap(); it.text = v; place(it); }
function undo() { const prev = hist.pop(); if (!prev) { toast(t('e.nothing')); return; } select(null); els.forEach((el) => el.remove()); els = new Map(); cur.items = prev; cur.items.forEach(draw); }
function center(w = 0.2, hgt = 0.05) { const p = visible; return { page: p, x: clamp(0.5 - w / 2), y: clamp(0.4 - hgt / 2) }; }
function addItem(it) { snap(); cur.items.push(it); draw(it); select(it.id); announce(t('e.added')); }
function textItem(text, at, size = 14) { return { id: uid(), kind: 'text', text, size, color: COLORS[0], w: 0, ...at }; }
function imageItem(src, at, w) { const d = dataToBytes(src); return d ? { id: uid(), kind: 'image', src, data: d.bytes, mime: d.mime, w, x: 0, y: 0, page: 1, ...at } : null; }
/** Sheet to type text; chips insert the saved personal details. Resolves to text or null. */
export function textSheet(initial = '') {
  return new Promise((res) => {
    let done = false; const fin = (v, close) => { if (!done) { done = true; close(); res(v); } }, prof = profileFrom();
    const s = openSheet((close) => {
      const ta = h('textarea', { id: 'txt-in', autofocus: true, rows: 3, maxlength: 600, 'aria-label': t('e.typeHere') }, ''); ta.value = initial;
      const chips = Object.entries(prof).map(([k, v]) => h('button', { class: 'chip', type: 'button', onclick: () => { ta.value += (ta.value && !/\s$/.test(ta.value) ? ' ' : '') + v; ta.focus(); } }, `${t(`f.${k}`)}`)).concat([h('button', { class: 'chip', type: 'button', onclick: () => { ta.value += valueFor('date', {}); ta.focus(); } }, t('f.date'))]);
      return [h('h2', null, t('e.typeHere')), ta, h('p', { class: 'muted' }, t('e.quick')), h('div', { class: 'seg' }, ...chips),
        h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => fin(null, close) }, t('cancel')), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => fin(ta.value, close) }, t('ok')))];
    }, { label: t('e.typeHere') });
    new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); if (!done) { done = true; res(null); } } }).observe(document.body, { childList: true, subtree: true });
  });
}
async function addText() { const v = await textSheet(); if (v && v.trim()) addItem(textItem(v, center())); }
async function addSign() { const d = await signatureSheet(); if (d) addItem(imageItem(d, center(0.3, 0.1), 0.3)); }
async function addImage() { const [f] = await pickFiles({ accept: 'image/png,image/jpeg' }); if (!f) return; try { addItem(imageItem(await fileToDataUrl(f, 900), center(0.35, 0.2), 0.35)); } catch { toast(t('err.image')); } }
function addTemplateItem() {
  const list = getTemplates();
  openSheet((close) => [h('h2', null, t('e.tpl')), !list.length ? h('p', { class: 'note' }, t('tpl.none')) : h('ul', { class: 'list' }, ...list.map((x) => h('li', null, h('button', { class: 'item', type: 'button', onclick: () => { close(); useTemplate(x); } },
    x.data ? h('img', { class: 'thumb', src: x.data, alt: '' }) : icon(x.kind === 'date' ? 'calendar' : 'text'), h('span', { class: 'grow' }, h('b', null, x.name), x.value && h('div', { class: 'muted' }, x.value.slice(0, 60))))))),
  h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { close(); go('/templates'); } }, icon('settings'), t('tpl.manage')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('e.tpl') });
}
function useTemplate(x, at = center(0.3, 0.06)) {
  if (x.data) addItem(imageItem(x.data, at, x.kind === 'signature' ? 0.3 : 0.25)); else addItem(textItem(x.kind === 'date' ? valueFor('date', {}) : x.value, at));
}
/** Finds the blanks of the form and offers to fill them from the saved details. */
async function autoFill() {
  const busy = openSheet(() => [h('h2', null, t('e.auto')), h('p', { class: 'muted' }, t('e.scanning'))], { label: t('e.auto') });
  try {
    const items = await textItems(cur.pdf), ws = detectWidgets(await widgets(cur.pdf));
    const found = [...ws.map((w) => ({ kind: w.kind === 'text' ? 'name' : w.kind, label: w.name || w.alt, page: w.page, x: w.x, y: w.y, w: w.w, h: w.h, widget: true })).filter((w) => w.kind !== 'name' || /name|שם/i.test(w.label)), ...detectLabels(items, cur.sizes[0])];
    sugs = found.filter((s, i) => found.findIndex((o) => o.page === s.page && Math.abs(o.x - s.x) < 20 && Math.abs(o.y - s.y) < 12) === i); busy.close();
  } catch { busy.close(); toast(t('err.scan')); return; }
  document.querySelectorAll('.sug').forEach((e) => e.remove());
  if (!sugs.length) { openSheet((close) => [h('h2', null, t('e.auto')), h('p', { class: 'note' }, t('e.noFields')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close'))]); return; }
  sugs.forEach((s) => { const sz = sizeOf(s.page), b = h('button', { class: 'sug', type: 'button', 'aria-label': `${t(`f.${s.kind}`)}` }, t(`f.${s.kind}`)); b.style.left = `${(s.x / sz.w) * 100}%`; b.style.top = `${(s.y / sz.h) * 100}%`; b.style.width = `${(s.w / sz.w) * 100}%`; b.style.height = `${(s.h / sz.h) * 100}%`; b.addEventListener('click', () => fill(s, b)); overlays.get(s.page)?.append(b); s.el = b; });
  const prof = profileFrom(), missing = !Object.keys(prof).length && !getTemplates().some((x) => x.kind === 'signature');
  openSheet((close) => [h('h2', null, t('e.autoFound', { n: sugs.length })), h('p', { class: 'muted' }, t('e.autoHint')), missing && h('p', { class: 'note warn' }, t('e.autoNoData')),
    h('div', { class: 'actions' }, !missing && h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => { close(); for (const s of [...sugs]) await fill(s, s.el, true); } }, icon('wand'), t('e.fillAll')),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { close(); if (missing) go('/templates'); } }, t(missing ? 'tpl.manage' : 'e.fillMyself')))], { label: t('e.auto') });
}
async function fill(s, el, quiet = false) {
  const sz = sizeOf(s.page), at = { page: s.page, x: clamp(s.x / sz.w), y: clamp(s.y / sz.h) };
  if (s.kind === 'signature') { const sig = getTemplates().find((x) => x.kind === 'signature'); const d = sig ? sig.data : quiet ? null : await signatureSheet(); if (!d) return; addItem(imageItem(d, { ...at, y: clamp(at.y - 0.01) }, Math.min(0.3, (s.w / sz.w) * 1.2))); }
  else { const v = valueFor(s.kind, profileFrom()) || (quiet ? '' : await textSheet('')); if (!v || !v.trim()) return; addItem(textItem(v, at, Math.max(8, Math.min(14, s.h * 0.8)))); }
  el?.remove(); sugs = sugs.filter((x) => x !== s);
}
async function save() {
  if (!cur.items.length) { toast(t('e.nothingToSave')); return; }
  select(null);
  const job = async () => {
    const items = cur.items.map((i) => ({ ...i }));
    let bytes; try { bytes = await applyItems(cur.bytes, items); } catch { const safe = await safeCopy(cur.pdf, cur.name); bytes = await applyItems(safe.bytes, items); } // encrypted/odd files: fall back to a rebuilt copy
    return { bytes, name: `${baseName(cur.name)}-pdfOS.pdf`, mime: 'application/pdf' };
  };
  await run(t('e.saving'), job, true);
}
