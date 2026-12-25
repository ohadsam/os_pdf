// Editor screen: add text, a signature, a picture or a saved template onto pages; drag, resize, delete; auto-fill detected form places; save a NEW file.
// Additions live in cur.items (fractions of the page) so zoom never moves them; the original bytes are never changed.
import { foldable } from './dropdown.js';
import { dropdown } from './dropdown.js';
import { getTbStyle } from '../store.js';
import { h, setChildren, toast, announce, $ } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { cur } from '../doc.js';
import { mountPages } from './pages.js';
import { openSheet, confirmSheet } from './sheet.js';
import { signatureSheet, padSheet } from './signpad.js';
import { resultSheet } from './shareSheet.js';
import { run } from './viewer.js';
import { getTemplates, inProfile, profileFrom, dataToBytes, addTemplate, matchesFor, firstOf } from '../templates.js';
import { formatPanel } from './format.js';
import { placeSheet } from './place.js';
import { fileToDataUrl } from './imageTools.js';
import { pickFiles } from '../doc.js';
import { pageSizes, textItems, widgets } from '../pdf/engine.js';
import { detectLabels, detectWidgets, valueFor, FIELD_KINDS } from '../pdf/fields.js';
import { loadFields, fieldEl, fillFromDetails } from './formfields.js';
import { fillForm } from '../pdf/acroform.js';
import { unlock } from '../lock.js';
import { dictate, canDictate } from '../dictate.js';
import { parseVoice } from '../pdf/voicefill.js';
import { qrSheet } from './qrpage.js';
import { outName } from '../pdf/names.js';
import { applyItems } from '../pdf/save.js';
import { safeCopy } from '../convert/fromPdf.js';
import { go } from '../router.js';
import { baseName } from '../util.js';
import { ALIGN, alignPatch } from '../pdf/align.js';
import { mergeParagraphs } from '../pdf/paragraphs.js';
import { noteColorSheet, notesSheet } from './notes.js';
import { recordEdit } from '../edithistory.js';
import { markSheet, attachMarks, renderMark, COVER_SHAPES, COVER_COLORS } from './marks.js';
import { flattenPages } from '../pdf/redact.js';
import { groupLines, sampleColors, replacementItem } from '../pdf/textedit.js';
const FIELDS = [...FIELD_KINDS.filter((k) => k !== 'signature' && k !== 'fingerprint'), 'other'];
let origOn = false, origLines = new Map(), signMode = false, fields = [], markTool = null, mounted = null, sel = null, tapDown = null, visible = 1, hist = [], redoSt = [], sugs = [], overlays = new Map(), els = new Map(), bar = null, cleanup = [];
const uid = () => Math.random().toString(36).slice(2, 9);
export function unmountEditor() { origOn = false; origLines = new Map(); markTool = null; mounted?.destroy(); mounted = null; sel = null; sugs = []; fields = []; overlays = new Map(); els = new Map(); bar?.remove(); bar = null; cleanup.forEach((f) => f()); cleanup = []; }
const snap = () => { redoSt = []; hist.push(cur.items.map((i) => ({ ...i }))); if (hist.length > 40) hist.shift(); };
export async function editorPage(main) {
  if (!cur.pdf) { go('/'); return; }
  main.classList.add('wide'); hist = []; redoSt = []; sel = null; sugs = [];
  const host = h('div', { class: 'viewer', id: 'pages', tabindex: '0', role: 'region', 'aria-label': t('v.pages') }), ind = h('span', null, ''), tools = foldable(h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': t('e.tools') },
    tb('back', t('back'), () => go('/view'), 'flip-rtl'), h('span', { class: 'tb-sep' }),
    ...(getTbStyle() === 'all' ? [tb('text', t('e.text'), addText), tb('sign', t('e.sign'), addSign), tb('edit', t('hw.btn'), addHand), tb('finger', t('fp.btn'), addPrint), tb('image', t('e.image'), addImage), tb('note', t('nt.add'), addNote), tb('scan', t('qrp.btn'), addQr), tb('sound', t('vf.btn'), voiceFill), tb('check', t('fld.check'), () => addField('check')), tb('text', t('fld.text'), () => addField('text')), tb('calendar', t('e.stamp'), addStamp), tb('user', t('e.initials'), addInitials), tb('note', t('nt.allBtn'), allNotes), tb('image', t('pc.btn'), pastePicture), tb('stamp', t('e.tpl'), addTemplateItem), tb('wand', t('e.auto'), autoFill)] : [dropdown(t('e.add'), 'plus', [tb('text', t('e.text'), addText), tb('sign', t('e.sign'), addSign), tb('edit', t('hw.btn'), addHand), tb('finger', t('fp.btn'), addPrint), tb('image', t('e.image'), addImage), tb('note', t('nt.add'), addNote), tb('scan', t('qrp.btn'), addQr), tb('sound', t('vf.btn'), voiceFill), tb('note', t('nt.allBtn'), allNotes), tb('image', t('pc.btn'), pastePicture), tb('stamp', t('e.tpl'), addTemplateItem), tb('wand', t('e.auto'), autoFill)])]), tb('edit', t('m.title'), pickMark, '', false, 'mark'), tb('fEdit', t('e.origText'), toggleOrig, '', false, 'orig'), tb('checklist', t('li.btn'), itemsSheet), tb('file', t('dv.btn'), docView),
    h('span', { class: 'tb-sep' }), tb('undo', t('e.undo'), undo), tb('redo', t('e.redo'), redo), tb('save', t('e.save'), save, '', true)), [t('tb.collapse'), t('tb.expand')], true);
  setChildren(main, h('h1', { class: 'sr-only' }, cur.name), tools, host, h('div', { class: 'pageind', 'aria-hidden': 'true' }, ind));
  if (!cur.sizes.length) cur.sizes = await pageSizes(cur.pdf);
  mounted?.destroy(); overlays = new Map(); els = new Map();
  mounted = mountPages(host, cur.pdf, cur.sizes, { onPage: (n) => { visible = n; ind.textContent = `${n} / ${cur.sizes.length}`; }, overlay: (n) => { const o = h('div', { class: 'ovl' }); attachMarks(o, n, () => markTool, (it) => { const m = { id: uid(), ...it }; snap(); cur.items.push(m); draw(m); }); o.addEventListener('pointerdown', (e) => { if (e.target !== o) return; tapDown = { x: e.clientX, y: e.clientY, had: !!sel }; select(null); });
      o.addEventListener('pointerup', (e) => { const d = tapDown; tapDown = null; if (!d || e.target !== o || d.had || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return; const r = o.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height; if (signMode) signHere(n, fx, fy); else placeHere(n, fx, fy); }); overlays.set(n, o); if (origOn) showBoxes(n); return o; } });
  cur.items.forEach(draw); ind.textContent = `1 / ${cur.sizes.length}`; announce(t('e.hint'));
  if (cur.origEdit) { cur.origEdit = false; toggleOrig(); } // "Edit original text" from the viewer's More menu
  if (cur.signFlow) { cur.signFlow = false; signMode = true; toast(t('sf.tap')); } // "Sign and send" from Home: the next tap on the page puts the signature there
  loadFields(cur.pdf, cur.bytes).then((fs) => { fields = fs; fs.forEach((f) => { f.el = fieldEl(f, () => cur.form[f.name], (v) => { cur.form[f.name] = v; }); overlays.get(f.page)?.append(f.el); }); if (fs.length) toast(t('e.formHint', { n: new Set(fs.map((f) => f.name)).size })); }).catch(() => {});
  const key = (e) => { if ((e.ctrlKey || e.metaKey) && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) { const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; } if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); return; } }
    if (!sel || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; const it = item(sel), d = e.shiftKey ? 0.02 : 0.005;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(); } else if (e.key.startsWith('Arrow')) { e.preventDefault(); snap(); it.x = clamp(it.x + (e.key === 'ArrowRight' ? d : e.key === 'ArrowLeft' ? -d : 0)); it.y = clamp(it.y + (e.key === 'ArrowDown' ? d : e.key === 'ArrowUp' ? -d : 0)); place(it); } };
  const reflow = () => floatBar(); host.addEventListener('scroll', reflow, { passive: true }); addEventListener('scroll', reflow, { passive: true }); addEventListener('resize', reflow); cleanup.push(() => { removeEventListener('scroll', reflow); removeEventListener('resize', reflow); });
  document.addEventListener('keydown', key); cleanup.push(() => document.removeEventListener('keydown', key));
  const paste = (e) => { if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; const f = [...(e.clipboardData?.files || [])].find((x) => IMG_OK.test(x.type)); if (f) { e.preventDefault(); addPasted(f); } }; document.addEventListener('paste', paste); cleanup.push(() => document.removeEventListener('paste', paste));
}
const tb = (ic, label, fn, cls = '', primary = false, role = null) => h('button', { class: `tb${primary ? ' on' : ''}`, type: 'button', onclick: fn, 'aria-label': label, 'data-role': role }, icon(ic, cls), h('span', null, label));
const clamp = (v) => Math.min(0.98, Math.max(0, v)), item = (id) => cur.items.find((i) => i.id === id), sizeOf = (n) => cur.sizes[n - 1];
function draw(it) {
  let el = els.get(it.id); const ov = overlays.get(it.page); if (!ov) return;
  if (!el) {
    el = h('div', { class: `it ${it.kind}`, tabindex: '0', role: 'button', 'data-id': it.id }); els.set(it.id, el); ov.append(el);
    let start = null;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (markTool?.tool === 'erase') { e.preventDefault(); snap(); cur.items = cur.items.filter((i) => i !== it); el.remove(); els.delete(it.id); select(null); announce(t('e.deleted')); return; } select(it.id); start = { cx: e.clientX, cy: e.clientY, x: it.x, y: it.y, moved: false, r: ov.getBoundingClientRect() }; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => { if (!start) return; const dx = e.clientX - start.cx, dy = e.clientY - start.cy; if (!start.moved && Math.hypot(dx, dy) < 4) return; if (!start.moved) { snap(); start.moved = true; } it.x = clamp(start.x + dx / start.r.width); it.y = clamp(start.y + dy / start.r.height); place(it); });
    const end = () => { start = null; }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('focus', () => select(it.id));
  }
  place(it);
}
function place(it) {
  const el = els.get(it.id); if (!el) return; const s = sizeOf(it.page);
  el.style.left = `${it.x * 100}%`; el.style.top = `${it.y * 100}%`; el.classList.toggle('sel', sel === it.id);
  if (sel === it.id) requestAnimationFrame(floatBar);
  if (it.kind === 'mark') { renderMark(el, it); return; }
  if (it.kind === 'field') { el.style.width = `${it.w * 100}%`; el.style.aspectRatio = String(it.ar || 5); el.classList.add('fld'); el.dataset.f = it.fkind; el.setAttribute('aria-label', t(it.fkind === 'check' ? 'fld.check' : 'fld.text')); if (!el.firstChild || el.firstChild.nodeType !== 3) el.prepend(document.createTextNode(it.fkind === 'check' ? '' : t('fld.text'))); return; }
  if (it.kind === 'text') {
    const tx = el.querySelector('.tx') || el.insertBefore(h('div', { class: 'tx' }), el.firstChild);
    el.style.fontSize = `${(it.size / s.w) * 100}cqw`; el.style.color = it.color; el.style.fontWeight = it.bold ? '700' : '400'; el.style.fontStyle = it.italic && !it.font ? 'italic' : 'normal'; el.style.fontFamily = it.font === 'serif' ? '"Liberation Serif","Times New Roman",serif' : it.font === 'mono' ? '"Liberation Mono","Courier New",monospace' : ''; el.style.textAlign = it.align && it.align !== 'auto' ? it.align : 'start'; el.style.inlineSize = it.w > 0 ? `${it.w * 100}%` : 'max-content'; el.style.background = it.bg || ''; el.style.lineHeight = it.lh > 0 ? String(Math.min(2.2, Math.max(1, it.lh))) : ''; el.style.minBlockSize = it.minH ? `${it.minH * 100}%` : ''; el.style.textDecoration = [it.underline && 'underline', it.strike && 'line-through'].filter(Boolean).join(' ') || 'none';
    if (el._txt !== it.text) { el._txt = it.text; tx.replaceChildren(...String(it.text).split('\n').map((l) => h('div', { dir: 'auto' }, l || '​'))); } // each line picks its own direction: Hebrew lines start on the right
    el.setAttribute('aria-label', `${t('e.text')}: ${it.text}`);
  } else { el.style.width = `${it.w * 100}%`; if (!el.querySelector('img')) el.prepend(h('img', { src: it.src, alt: t('e.image') })); }
}
/** Puts the selected item's tool bar right next to the item (above it, or below when there is no room) so the tools are where the finger is. */
function floatBar() {
  if (!bar || !bar.classList.contains('float') || !sel) return; const el = els.get(sel); if (!el) return; const r = el.getBoundingClientRect(), bw = bar.offsetWidth, bh = bar.offsetHeight, vw = innerWidth, vh = innerHeight, top0 = document.querySelector('.toolbar')?.getBoundingClientRect().bottom || 0;
  let y = r.top - bh - 8; if (y < top0 + 4) y = r.bottom + 8; if (y + bh > vh - 4) y = Math.max(top0 + 4, vh - bh - 8); const x = Math.min(Math.max(8, r.left + r.width / 2 - bw / 2), Math.max(8, vw - bw - 8));
  bar.style.top = `${Math.round(y)}px`; bar.style.left = `${Math.round(x)}px`;
}
/** "Edit as a document": all the text of the file as paragraphs in one scrolling list; change any, then Apply puts each changed paragraph on its page as an edit (same as tapping it on the page). */
async function docView() {
  const pages = Array.from({ length: Math.min(cur.pdf.numPages, 30) }, (_, i) => i + 1); let items = []; try { items = await textItems(cur.pdf, pages); } catch { items = []; }
  const paras = pages.flatMap((n) => mergeParagraphs(groupLines(items.filter((i) => i.page === n)))).sort((a, b) => a.page - b.page || a.base - b.base);
  if (!paras.length) { toast(t('e.origNone')); return; }
  const areas = paras.map((p) => { const ta = h('textarea', { rows: Math.min(8, Math.max(2, p.n + 1)), dir: 'auto', maxlength: 3000, 'data-page': String(p.page), 'aria-label': `${t('dv.page', { n: p.page })}: ${p.str.slice(0, 40)}` }); ta.value = p.str; return ta; });
  openSheet((close) => [h('h2', null, t('dv.title')), h('p', { class: 'muted' }, t('dv.hint')),
    h('div', { class: 'dv-list' }, ...paras.map((p, i) => [h('p', { class: 'dv-pg' }, t('dv.page', { n: p.page })), areas[i]]).flat()),
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', id: 'dv-apply', onclick: () => { const n = apply(); close(); toast(n ? t('dv.done', { n }) : t('dv.none')); } }, icon('check'), t('dv.apply')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')))], { label: t('dv.title') });
  const apply = () => { let n = 0; paras.forEach((p, i) => { const v = areas[i].value.trim(); if (v === p.str.trim() || !v) return; const ov = overlays.get(p.page), cv = ov?.parentElement?.querySelector('canvas'), s = sizeOf(p.page); let colors = { bg: '#ffffff', fg: '#111111' };
    if (cv && cv.width) { const k = cv.width / s.w, x0 = Math.max(0, Math.floor((p.x - 2) * k)), y0 = Math.max(0, Math.floor((p.y - 1) * k)), w = Math.min(cv.width - x0, Math.ceil((p.w + 4) * k)), hh = Math.min(cv.height - y0, Math.ceil(Math.max(p.h * 1.3, p.bottom - p.y) * k)); if (w > 0 && hh > 0) try { colors = sampleColors(cv.getContext('2d').getImageData(x0, y0, w, hh).data, w, hh); } catch { /* defaults */ } }
    addItem(replacementItem(p, v, s, colors, uid)); n++; }); return n; };
}
/** "Items on the pages": every added item in stacking order (last = on top), tap to go to it, move forward / back, delete. */
function itemsSheet() {
  const label = (it) => (it.kind === 'text' ? `${t('e.text')}: ${String(it.text).replace(/\s+/g, ' ').slice(0, 30)}` : it.kind === 'mark' ? `${t('m.title')}: ${it.mark || ''}` : it.kind === 'field' ? t(it.fkind === 'check' ? 'fld.check' : 'fld.text') : t('e.image'));
  const restack = () => cur.items.forEach((i) => { const el = els.get(i.id), ov = overlays.get(i.page); if (el && ov) ov.append(el); });
  openSheet((close) => { const list = h('div', { class: 'list', 'data-role': 'items' });
    const draw = () => { setChildren(list, ...(cur.items.length ? [...cur.items].map((it, i) => [it, i]).reverse().map(([it, i]) => h('div', { class: 'item' },
      h('button', { class: 'btn btn-ghost btn-sm grow', type: 'button', 'data-item': it.id, onclick: () => { close(); select(it.id); els.get(it.id)?.scrollIntoView({ block: 'center' }); } }, `${label(it)} · ${t('li.page', { n: it.page })}`),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${t('li.up')}: ${label(it)}`, disabled: i === cur.items.length - 1 || null, onclick: () => { snap(); [cur.items[i], cur.items[i + 1]] = [cur.items[i + 1], cur.items[i]]; restack(); draw(); } }, '↑'),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${t('li.down')}: ${label(it)}`, disabled: i === 0 || null, onclick: () => { snap(); [cur.items[i], cur.items[i - 1]] = [cur.items[i - 1], cur.items[i]]; restack(); draw(); } }, '↓'),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${t('e.delete')}: ${label(it)}`, onclick: () => { snap(); cur.items = cur.items.filter((x) => x !== it); els.get(it.id)?.remove(); els.delete(it.id); if (sel === it.id) select(null); draw(); } }, icon('trash')))) : [h('p', { class: 'muted' }, t('li.none'))])); };
    draw(); return [h('h2', null, t('li.title')), h('p', { class: 'muted' }, t('li.hint')), list, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close'))]; }, { label: t('li.title') });
}
/** "Line up": put the selected item at a side or the middle of its page. */
function alignSheet(it) {
  const run1 = (how, close) => { const el = els.get(it.id), ov = overlays.get(it.page); if (!el || !ov) return; const a = el.getBoundingClientRect(), b = ov.getBoundingClientRect(); snap(); Object.assign(it, alignPatch(how, a.width / b.width, a.height / b.height)); place(it); close(); select(it.id); };
  openSheet((close) => [h('h2', null, t('e.align')), h('div', { class: 'cgrid' }, ...ALIGN.map((k) => h('button', { class: 'btn btn-ghost', type: 'button', 'data-align': k, onclick: () => run1(k, close) }, t(`e.al.${k}`)))), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close'))], { label: t('e.align') });
}
function select(id, formatting = false) {
  sel = id; els.forEach((el, k) => { el.classList.toggle('sel', k === id); el.querySelector('.grip')?.remove(); }); bar?.remove(); bar = null; if (!id) return;
  const it = item(id), b = (ic, label, fn) => h('button', { class: 'tb', type: 'button', onclick: fn, 'aria-label': label }, icon(ic), h('span', null, label)), txt = it.kind === 'text', mk = it.kind === 'mark', fl = it.kind === 'field';
  if (!mk) addGrip(it, els.get(id)); else if (it.mark === 'redact') addGrip2(it, els.get(id));
  bar = formatting ? formatPanel(it, (patch) => { snap(); Object.assign(it, patch); place(it); }, () => select(id))
    : h('div', { class: 'itbar', role: 'toolbar', 'aria-label': t('e.selected') }, txt && b('edit', t('e.editText'), editText), txt && b('style', t('e.format'), () => select(id, true)), !txt && !mk && b('minus', t('e.smaller'), () => resize(-1)), !txt && !mk && b('plus', t('e.bigger'), () => resize(1)),
      mk && it.sw && b('plus', t('e.thicker'), () => { snap(); it.sw = Math.min(12, (it.sw || 1.8) * 1.5); place(it); }), mk && it.sw && b('minus', t('e.thinner'), () => { snap(); it.sw = Math.max(0.8, (it.sw || 1.8) / 1.5); place(it); }),
      mk && it.mark === 'redact' && b('circle', t('e.shape'), () => cycleCover(it, 'shape')), mk && it.mark === 'redact' && b('style', t('e.coverColor'), () => cycleCover(it, 'color')),
      !mk && b('alignC', t('e.align'), () => alignSheet(it)),
      !txt && !mk && !fl && b('pages', t('e.allPages'), () => repeatOnPages(it)), b('file', t('e.copy'), copy), !mk && !fl && b('bookmark', t('e.saveTpl'), saveTemplate), b('trash', t('e.delete'), remove), b('check', t('e.done'), () => select(null)));
  $('#app').append(bar); if (!formatting) { bar.classList.add('float'); floatBar(); }
}
/** "Edit original text": every line of text on the pages becomes tappable; a tap opens its text for changing. The change is a patch in the page's own colours with the new text on it. */
function toggleOrig() {
  origOn = !origOn; $('[data-role=orig]')?.setAttribute('aria-pressed', String(origOn)); $('[data-role=orig]')?.classList.toggle('on', origOn);
  if (origOn) { toast(t('e.origOn')); overlays.forEach((_, n) => showBoxes(n)); } else document.querySelectorAll('.tbox').forEach((b) => b.remove());
}
async function showBoxes(n) {
  const ov = overlays.get(n); if (!ov || ov.querySelector('.tbox')) return; let ls = origLines.get(n);
  if (!ls) { try { ls = groupLines(await textItems(cur.pdf, [n])); } catch { ls = []; } origLines.set(n, ls); }
  if (!origOn || !ov.isConnected || ov.querySelector('.tbox')) return; const s = sizeOf(n);
  for (const l of mergeParagraphs(ls)) { const b = h('button', { class: 'tbox', type: 'button', 'data-lines': String(l.n), 'aria-label': `${t(l.n > 1 ? 'e.editPara' : 'e.editThis')}: ${l.str.slice(0, 60)}` }); b.style.left = `${(l.x / s.w) * 100}%`; b.style.top = `${(l.y / s.h) * 100}%`; b.style.width = `${(l.w / s.w) * 100}%`; b.style.height = `${(Math.max(l.h * 1.25, l.bottom - l.y) / s.h) * 100}%`; b.addEventListener('click', (e) => { e.stopPropagation(); editOrig(l, ov); }); ov.append(b); }
  if (!ls.length && n === visible) toast(t('e.origNone'));
}
async function editOrig(l, ov) {
  const s = sizeOf(l.page), cv = ov.parentElement?.querySelector('canvas'); let colors = { bg: '#ffffff', fg: '#111111' };
  if (cv && cv.width) { const k = cv.width / s.w, x0 = Math.max(0, Math.floor((l.x - 2) * k)), y0 = Math.max(0, Math.floor((l.y - 1) * k)), w = Math.min(cv.width - x0, Math.ceil((l.w + 4) * k)), hh = Math.min(cv.height - y0, Math.ceil(Math.max(l.h * 1.3, (l.bottom || 0) - l.y) * k)); if (w > 0 && hh > 0) try { colors = sampleColors(cv.getContext('2d').getImageData(x0, y0, w, hh).data, w, hh); } catch { /* keep the defaults */ } }
  const v = await textSheet(l.str); if (v == null) return; addItem(replacementItem(l, v, s, colors, uid));
}
/** The round handle at the bottom corner: drag to change the width (a picture keeps its shape; a text box wraps inside it). */
function addGrip(it, el) {
  const g = h('span', { class: 'grip', 'aria-hidden': 'true' }); el.append(g); let m = null;
  g.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); snap(); m = { left: el.getBoundingClientRect().left, pw: overlays.get(it.page).getBoundingClientRect().width }; g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointermove', (e) => { if (!m) return; it.w = Math.min(Math.max(0.04, 0.98 - it.x), Math.max(it.kind === 'text' ? 0.08 : 0.04, (e.clientX - m.left) / m.pw)); place(it); });
  const end = () => { m = null; }; g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
}
/** Corner handle of a cover-up shape: drag to change its width and height. */
function addGrip2(it, el) {
  const g = h('span', { class: 'grip', 'aria-hidden': 'true' }); el.append(g); let m = null;
  g.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); snap(); const r = overlays.get(it.page).getBoundingClientRect(), q = el.getBoundingClientRect(); m = { left: q.left, top: q.top, pw: r.width, ph: r.height }; g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointermove', (e) => { if (!m) return; it.w = Math.min(0.99 - it.x, Math.max(0.02, (e.clientX - m.left) / m.pw)); it.h = Math.min(0.99 - it.y, Math.max(0.02, (e.clientY - m.top) / m.ph)); place(it); });
  const end = () => { m = null; }; g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
}
/** Next shape (rectangle, rounded, ellipse) or next fill colour for a cover-up. */
function cycleCover(it, what) {
  snap(); if (what === 'shape') { const ids = COVER_SHAPES.map((x) => x[0]), i = ids.indexOf(it.shape || 'rect'); it.shape = ids[(i + 1) % ids.length]; } else { const ids = COVER_COLORS.map((x) => x[0]), i = ids.indexOf(it.color || '#000000'); it.color = ids[(i + 1) % ids.length]; }
  place(it);
}
function resize(d) { const it = item(sel); if (!it) return; snap(); if (it.kind === 'text') it.size = Math.min(96, Math.max(6, Math.round(it.size * (d > 0 ? 1.15 : 0.87)))); else it.w = Math.min(0.95, Math.max(0.04, it.w * (d > 0 ? 1.15 : 0.87))); place(it); }
function remove() { const it = item(sel); if (!it) return; snap(); cur.items = cur.items.filter((i) => i !== it); els.get(it.id)?.remove(); els.delete(it.id); select(null); announce(t('e.deleted')); }
function copy() { const it = item(sel); if (!it) return; snap(); const c = { ...it, id: uid(), x: clamp(it.x + 0.03), y: clamp(it.y + 0.03) }; cur.items.push(c); draw(c); select(c.id); announce(t('e.copied')); }
async function editText() { const it = item(sel), v = await textSheet(it.text); if (v == null || !v.trim()) return; snap(); it.text = v; place(it); }
function undo() { const prev = hist.pop(); if (!prev) { toast(t('e.nothing')); return; } redoSt.push(cur.items.map((i) => ({ ...i }))); select(null); els.forEach((el) => el.remove()); els = new Map(); cur.items = prev; cur.items.forEach(draw); }
function redo() { const nxt = redoSt.pop(); if (!nxt) { toast(t('e.nothingRedo')); return; } hist.push(cur.items.map((i) => ({ ...i }))); select(null); els.forEach((el) => el.remove()); els = new Map(); cur.items = nxt; cur.items.forEach(draw); }
function center(w = 0.2, hgt = 0.05) { const p = visible; return { page: p, x: clamp(0.5 - w / 2), y: clamp(0.4 - hgt / 2) }; }
function addItem(it) { snap(); cur.items.push(it); draw(it); select(it.id); announce(t('e.added')); }
function textItem(text, at, st = {}) { return { id: uid(), kind: 'text', text, size: st.size || 14, color: st.color || '#111111', bold: !!st.bold, italic: !!st.italic, align: st.align || 'auto', w: st.w || 0, ...at }; }
function imageItem(src, at, w) { const d = dataToBytes(src); return d ? { id: uid(), kind: 'image', src, data: d.bytes, mime: d.mime, w, x: 0, y: 0, page: 1, ...at } : null; }
/** Sheet to type text; chips insert the saved personal details. Resolves to text or null. */
export function textSheet(initial = '') {
  return new Promise((res) => {
    let done = false; const fin = (v, close) => { if (!done) { done = true; close(); res(v); } }, prof = profileFrom();
    const s = openSheet((close) => {
      const ta = h('textarea', { id: 'txt-in', autofocus: true, rows: 3, maxlength: 600, 'aria-label': t('e.typeHere') }, ''); ta.value = initial;
      const chips = Object.entries(prof).map(([k, v]) => h('button', { class: 'chip', type: 'button', onclick: () => { ta.value += (ta.value && !/\s$/.test(ta.value) ? ' ' : '') + v; ta.focus(); } }, `${t(`f.${k}`)}`)).concat([h('button', { class: 'chip', type: 'button', onclick: () => { ta.value += valueFor('date', {}); ta.focus(); } }, t('f.date'))]);
      const mic = canDictate() && h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => { const v = await dictate(getLanguage() === 'he' ? 'he-IL' : 'en-US'); if (v) { ta.value += (ta.value && !/\s$/.test(ta.value) ? ' ' : '') + v; } else if (v === null) toast(t('dict.no')); ta.focus(); } }, icon('sound'), t('dict.btn'));
      return [h('h2', null, t('e.typeHere')), ta, mic, mic && h('p', { class: 'muted' }, t('dict.privacy')), h('p', { class: 'muted' }, t('e.quick')), h('div', { class: 'seg' }, ...chips),
        h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => fin(null, close) }, t('cancel')), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => fin(ta.value, close) }, t('ok')))];
    }, { label: t('e.typeHere') });
    new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); if (!done) { done = true; res(null); } } }).observe(document.body, { childList: true, subtree: true });
  });
}
/** Copies the item to every other page at the same place (for a signature or initials on each page). */
function repeatOnPages(it) { const n = cur.sizes.length; if (n < 2) { toast(t('e.onePage')); return; } snap(); for (let pg = 1; pg <= n; pg++) { if (pg === it.page || cur.items.some((x) => x.page === pg && x.src === it.src && x.kind === it.kind && Math.abs(x.x - it.x) < 0.001 && Math.abs(x.y - it.y) < 0.001)) continue; const c = { ...it, id: uid(), page: pg }; cur.items.push(c); draw(c); } select(it.id); toast(t('e.repeated', { n })); }
const pad2 = (n) => String(n).padStart(2, '0');
/** Date and time stamp, e.g. "2026-12-16 14:32", as a text item. */
function addStamp() { const d = new Date(); addItem(textItem(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`, center(0.22, 0.04), { size: 11 })); }
/** Initials from the saved name (first letters of each word), as a bold text item. */
function addInitials() { const nm = profileFrom().name || ''; const ini = nm.split(/\s+/).filter(Boolean).map((w) => [...w][0]).join('').slice(0, 4).toUpperCase(); if (!ini) { toast(t('e.noName')); return; } addItem(textItem(ini, center(0.08, 0.04), { size: 16, bold: true, color: '#14213d' })); }
/** A real, fillable form field (text box or tick box) the person places on the page; saved as an AcroForm field. */
function addField(fkind) { const chk = fkind === 'check', n = cur.items.filter((i) => i.kind === 'field').length + 1; addItem({ id: uid(), kind: 'field', fkind, name: `${chk ? 'check' : 'field'}${n}`, ar: chk ? 1 : 5, w: chk ? 0.04 : 0.3, ...center(chk ? 0.04 : 0.3, 0.04) }); }
async function addNote() { const bg = await noteColorSheet(); if (!bg) return; const v = await textSheet(); if (v && v.trim()) addItem({ ...textItem(v, center(0.3, 0.1), { size: 12, w: 0.3 }), bg, note: true }); }
function allNotes() { notesSheet(cur.items, (n) => { mounted?.scrollTo(n.page); setTimeout(() => select(n.id), 300); }); }
const IMG_OK = /^image\/(png|jpeg)$/;
async function pastePicture() {
  try { for (const c of await navigator.clipboard.read()) { const ty = c.types.find((x) => IMG_OK.test(x)); if (ty) { await addPasted(await c.getType(ty)); return; } } toast(t('pc.none')); } catch { toast(t('pc.denied')); }
}
async function addPasted(blob) { try { addItem(imageItem(await fileToDataUrl(blob, 900), center(0.35, 0.2), 0.35)); } catch { toast(t('err.image')); } }
async function addText() { const v = await textSheet(); if (v && v.trim()) addItem(textItem(v, center())); }
async function addSign() { const d = await signatureSheet(); if (d) addItem(imageItem(d, center(0.3, 0.1), 0.3)); }
function addQr() { qrSheet((url) => { const it = imageItem(url, center(0.25, 0.18), 0.25); if (it) addItem(it); }); }
/** "Fill by voice": say or type "name Dana phone 052..." and the blanks of the form get those details (real form fields, or the blanks found by their labels). */
function voiceFill() {
  const ta = h('textarea', { id: 'vf-text', rows: 4, maxlength: 600, dir: 'auto', 'aria-label': t('vf.text') }), lang = () => (getLanguage() === 'he' ? 'he-IL' : 'en-US');
  openSheet((close) => [h('h2', null, t('vf.title')), h('p', { class: 'muted' }, t('vf.hint')), canDictate() && h('button', { class: 'btn btn-ghost', type: 'button', id: 'vf-mic', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; const r = await dictate(lang()); b.disabled = false; if (r === null) toast(t('vf.nomic')); else if (r) ta.value = `${ta.value} ${r}`.trim(); } }, icon('sound'), t('vf.say')), ta,
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', id: 'vf-go', onclick: async () => { const prof = parseVoice(ta.value); if (!Object.keys(prof).length) { toast(t('vf.none')); return; } close(); await fillWith(prof); } }, icon('wand'), t('vf.fill')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('vf.title') });
}
async function fillWith(prof) {
  if (fields.length) { const n = fillFromDetails(fields, cur.form, prof); toast(n ? t('e.formFilled', { n }) : t('e.formNoData')); return; }
  let n = 0; try { for (const s of detectLabels(await textItems(cur.pdf), cur.sizes[0])) { const v = prof[s.kind] && valueFor(s.kind, prof); if (!v) continue; const sz = sizeOf(s.page); addItem(textItem(v, { page: s.page, x: clamp(s.x / sz.w), y: clamp(s.y / sz.h) }, { size: Math.max(8, Math.min(14, s.h * 0.8)) })); n++; } } catch { toast(t('err.scan')); return; }
  toast(n ? t('e.formFilled', { n }) : t('e.formNoData'));
}
async function addHand() { const d = await padSheet('handwriting'); if (d) addItem({ ...imageItem(d, center(0.4, 0.15), 0.4), sig: true }); }
async function addPrint() { const d = await padSheet('fingerprint'); if (d) addItem({ ...imageItem(d, center(0.1, 0.1), 0.1), sig: true }); }
async function addImage() {
  const [f] = await pickFiles({ accept: 'image/png,image/jpeg' }); if (!f) return; const put = async (file) => { try { addItem(imageItem(await fileToDataUrl(file, 900), center(0.35, 0.2), 0.35)); } catch { toast(t('err.image')); } };
  if (await confirmSheet({ title: t('e.editFirst'), text: t('e.editFirstText'), ok: t('e.editFirstGo'), cancel: t('e.editFirstNo') })) { const { pictureEditFlow } = await import('./imgedit.js'); await pictureEditFlow(f, { onDone: (o) => put(new File([o.bytes], o.name, { type: o.mime })) }); } else await put(f);
}
function addTemplateItem() {
  const list = inProfile();
  openSheet((close) => [h('h2', null, t('e.tpl')), !list.length ? h('p', { class: 'note' }, t('tpl.none')) : h('ul', { class: 'list' }, ...list.map((x) => h('li', null, h('button', { class: 'item', type: 'button', onclick: () => { close(); useTemplate(x); } },
    x.data ? h('img', { class: 'thumb', src: x.data, alt: '' }) : icon(x.kind === 'date' ? 'calendar' : 'text'), h('span', { class: 'grow' }, h('b', null, x.name), x.value && h('div', { class: 'muted' }, x.value.slice(0, 60))))))),
  h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { close(); go('/templates'); } }, icon('settings'), t('tpl.manage')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('e.tpl') });
}
/** Puts a saved template on the page; a detected blank (s) shrinks pictures to fit and sizes text to the line. */
function useTemplate(x, at = center(0.3, 0.06), s = null) {
  if (x.data) { const sz = s && sizeOf(s.page); addItem({ ...imageItem(x.data, s ? { ...at, y: clamp(at.y - 0.01) } : at, s ? Math.min(x.w || 0.3, (s.w / sz.w) * 1.2) : x.w || 0.25), sig: x.kind === 'signature' || x.kind === 'handwriting' || x.kind === 'fingerprint' }); return true; }
  const st = { ...(x.style || {}) }; if (s && !st.size) st.size = Math.max(8, Math.min(14, s.h * 0.8));
  addItem(textItem(x.kind === 'date' ? valueFor('date', {}) : x.value, at, st)); return true;
}
/** "Sign and send": one tap places the saved signature (or asks to draw one), then offers to save and send. */
async function signHere(page, x, y) {
  signMode = false; const at = { page, x: clamp(x - 0.12), y: clamp(y - 0.03) }, tpl = firstOf('signature');
  if (tpl) { if (!(await unlock())) return; useTemplate(tpl, at); } else { const d = await signatureSheet(); if (!d) return; addItem({ ...imageItem(d, at, 0.3), sig: true }); }
  openSheet((close) => [h('h2', null, t('sf.placed')), h('p', { class: 'muted' }, t('sf.hint')), h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { close(); save(); } }, icon('share'), t('sf.send')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('sf.keep')))], { label: t('sf.placed') });
}
/** Tap on an empty spot: ask what goes there. */
async function placeHere(page, x, y) { const c = await placeSheet({ kind: 'other' }); await applyChoice(c, { page, x: clamp(x - 0.08), y: clamp(y - 0.015) }); }
async function applyChoice(c, at, s = null) {
  if (!c) return false;
  if (c.type === 'template') return (await unlock()) && useTemplate(c.tpl, at, s); // saved signatures and details can be locked behind the phone's lock
  if (c.type === 'text') { const v = await textSheet(''); if (!v || !v.trim()) return false; addItem(textItem(v, at, s ? { size: Math.max(8, Math.min(14, s.h * 0.8)) } : {})); return true; }
  if (c.type === 'sign') { const d = await signatureSheet(); if (!d) return false; addItem({ ...imageItem(d, at, 0.3), sig: true }); return true; }
  if (c.type === 'hand' || c.type === 'print') { const d = await padSheet(c.type === 'hand' ? 'handwriting' : 'fingerprint'); if (!d) return false; const w = s ? Math.min(c.type === 'hand' ? 0.4 : 0.1, (s.w / sizeOf(s.page).w) * 1.2) : c.type === 'hand' ? 0.4 : 0.1; addItem({ ...imageItem(d, at, w), sig: true }); return true; }
  if (c.type === 'image') { const [f] = await pickFiles({ accept: 'image/png,image/jpeg' }); if (!f) return false; try { addItem(imageItem(await fileToDataUrl(f, 900), at, 0.35)); return true; } catch { toast(t('err.image')); } }
  return false;
}
/** Saved templates that fit a kind; a date always has the built-in "today" one. */
const candidates = (kind) => { const l = matchesFor(kind); return kind === 'date' && !l.length ? [{ id: '', kind: 'date', name: t('f.date') }] : l; };
function saveTemplate() {
  const it = item(sel); if (!it) return; const txt = it.kind === 'text';
  openSheet((close) => {
    const name = h('input', { type: 'text', id: 'st-name', maxlength: 60, autofocus: true, value: txt ? String(it.text).split('\n')[0].slice(0, 30) : t(it.w > 0.2 ? 'sig.name' : 'e.image') }), kind = h('select', { id: 'st-kind' }, ...(txt ? FIELDS.map((k) => h('option', { value: k }, t(`f.${k}`))) : ['signature', 'handwriting', 'fingerprint', 'image'].map((k) => h('option', { value: k }, t(k === 'image' ? 'e.image' : `f.${k}`)))));
    return [h('h2', null, t('e.saveTpl')), h('p', { class: 'muted' }, t('e.saveTplHint')), h('label', { class: 'f', for: 'st-name' }, t('tpl.name'), name), h('label', { class: 'f', for: 'st-kind' }, t('tpl.kind'), kind),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { close();
        const r = txt ? addTemplate({ kind: 'text', name: name.value, field: kind.value, value: it.text, style: { size: it.size, bold: it.bold, italic: !!it.italic, align: it.align, color: it.color, w: it.w } }) : addTemplate({ kind: kind.value, name: name.value, data: it.src, w: it.w });
        toast(t(r === 'ok' ? 'tpl.saved' : r === 'full' ? 'tpl.full' : 'tpl.notSaved', { n: 40 })); } }, icon('bookmark'), t('save')))];
  }, { label: t('e.saveTpl') });
}
/** Finds the blanks of the form and offers to fill them from the saved details. */
async function autoFill() {
  if (fields.length) { if (!(await unlock())) return; const n = fillFromDetails(fields, cur.form); toast(n ? t('e.formFilled', { n }) : t('e.formNoData')); return; } // a real form: fill its own fields from the saved details
  const busy = openSheet(() => [h('h2', null, t('e.auto')), h('p', { class: 'muted' }, t('e.scanning'))], { label: t('e.auto') });
  try {
    const items = await textItems(cur.pdf), ws = detectWidgets(await widgets(cur.pdf));
    const found = [...ws.map((w) => ({ kind: w.kind === 'text' ? 'other' : w.kind, label: w.name || w.alt, page: w.page, x: w.x, y: w.y, w: w.w, h: w.h, widget: true })), ...detectLabels(items, cur.sizes[0])];
    sugs = found.filter((s, i) => found.findIndex((o) => o.page === s.page && Math.abs(o.x - s.x) < 20 && Math.abs(o.y - s.y) < 12) === i); busy.close();
  } catch { busy.close(); toast(t('err.scan')); return; }
  document.querySelectorAll('.sug').forEach((e) => e.remove());
  if (!sugs.length) { openSheet((close) => [h('h2', null, t('e.auto')), h('p', { class: 'note' }, t('e.noFields')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close'))]); return; }
  sugs.forEach((s) => { const sz = sizeOf(s.page), b = h('button', { class: 'sug', type: 'button' }, s.label && s.kind === 'other' ? s.label.slice(0, 14) : t(`f.${s.kind}`)); b.style.left = `${(s.x / sz.w) * 100}%`; b.style.top = `${(s.y / sz.h) * 100}%`; b.style.width = `${(s.w / sz.w) * 100}%`; b.style.height = `${(s.h / sz.h) * 100}%`; b.addEventListener('click', () => fill(s, b)); overlays.get(s.page)?.append(b); s.el = b; });
  const missing = !sugs.some((s) => matchesFor(s.kind).length);
  openSheet((close) => [h('h2', null, t('e.autoFound', { n: sugs.length })), h('p', { class: 'muted' }, t('e.autoHint')), missing && h('p', { class: 'note' }, t('e.autoNoData')),
    h('div', { class: 'actions' }, !missing && h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => { close(); for (const s of [...sugs]) await fill(s, s.el, true); } }, icon('wand'), t('e.fillAll')),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('e.fillMyself')))], { label: t('e.auto') });
}
async function fill(s, el, quiet = false) {
  const sz = sizeOf(s.page), at = { page: s.page, x: clamp(s.x / sz.w), y: clamp(s.y / sz.h) }, cands = candidates(s.kind);
  let choice = null; // "Fill all" only uses what is saved; a single tap uses it when only one template fits, otherwise asks
  if (quiet) choice = cands[0] ? { type: 'template', tpl: cands[0] } : null; else choice = cands.length === 1 ? { type: 'template', tpl: cands[0] } : await placeSheet({ kind: s.kind, label: s.label });
  if (choice && await applyChoice(choice, at, s)) { el?.remove(); sugs = sugs.filter((x) => x !== s); }
}
async function pickMark() {
  const r = await markSheet(markTool?.tool); if (!r) return; markTool = r.tool ? r : null; select(null);
  document.querySelector('.viewer')?.classList.toggle('marking', !!markTool); document.querySelector('[data-role=mark]')?.classList.toggle('on', !!markTool); document.querySelector('[data-role=mark]')?.setAttribute('aria-pressed', String(!!markTool));
  if (markTool) toast(t('m.drag'));
}
async function save() {
  const hasForm = Object.keys(cur.form).length > 0;
  if (!cur.items.length && !hasForm) { toast(t('e.nothingToSave')); return; }
  select(null);
  const origPages = new Set(cur.items.filter((i) => i.orig).map((i) => i.page)); let flat = false;
  if (origPages.size) flat = await confirmSheet({ title: t('e.flatTitle'), text: t('e.flatText'), ok: t('e.flatYes'), cancel: t('e.flatNo') });
  const job = async () => {
    const items = cur.items.map((i) => ({ ...i })), base = hasForm ? await fillForm(cur.bytes, cur.form) : cur.bytes; // real form fields first, then the person's own additions on top
    let bytes = base; if (items.length) { try { bytes = await applyItems(base, items); } catch { if (hasForm) throw new Error('broken'); const safe = await safeCopy(cur.pdf, cur.name); bytes = await applyItems(safe.bytes, items); } } // encrypted/odd files: fall back to a rebuilt copy
    const burn = new Set(items.filter((i) => i.kind === 'mark' && (i.mark === 'redact' || i.mark === 'rpen')).map((i) => i.page)); if (flat) origPages.forEach((n) => burn.add(n)); if (burn.size) bytes = await flattenPages(bytes, burn);
    recordEdit(cur.name, items);
    return { bytes, name: outName(cur.name, items, hasForm), mime: 'application/pdf' };
  };
  await run(t('e.saving'), job, true);
}
