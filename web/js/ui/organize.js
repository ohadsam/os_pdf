// Organise pages: thumbnails of the open file (and any files added to it) - select, rotate, delete, move earlier/later, extract, add pages from another PDF, then save a NEW file.
// Nothing is changed in the original. Reached from the viewer's "More" sheet and from Home ("Merge PDFs").
import { h, setChildren, toast, announce, baseName } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur, pickFiles, readFile } from '../doc.js';
import { openPdf, renderPage, pageSizes, isPdf } from '../pdf/engine.js';
import { loadPdfLib } from '../pdf/vendor.js';
import { buildFrom, moveSelected, turn, MAX_PAGES_OUT } from '../pdf/organize.js';
import { run } from './viewer.js';
import { confirmSheet } from './sheet.js';
import { go } from '../router.js';
import { foldable } from './dropdown.js';
import { anim } from './art.js';
let io = null, alive = false, held = [];
export function unmountOrganize() { alive = false; io?.disconnect(); io = null; for (const s of held) if (!s.own) { try { s.pdf.destroy(); } catch { /* already gone */ } } held = []; }
const uid = () => Math.random().toString(36).slice(2, 9);
export async function organizePage(main) {
  if (!cur.pdf) { go('/'); return; }
  alive = true; const sources = [{ name: cur.name, bytes: cur.bytes, pdf: cur.pdf, sizes: cur.sizes.length ? cur.sizes : await pageSizes(cur.pdf), own: true }];
  held = sources; let entries = sources[0].sizes.map((s, i) => ({ id: uid(), src: 0, n: i + 1, rot: 0 })), sel = new Set(), hist = [], q = Promise.resolve();
  const grid = h('div', { class: 'org-grid', role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': t('o.pages') }), info = h('p', { class: 'muted', role: 'status' });
  const snap = () => { hist.push(entries.map((e) => ({ ...e }))); if (hist.length > 40) hist.shift(); };
  const bt = (ic, label, fn, id) => h('button', { class: 'tb', type: 'button', onclick: fn, 'aria-label': label, 'data-act': id }, icon(ic), h('span', null, label));
  const bar = foldable(h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': t('o.tools') },
    bt('back', t('back'), () => go('/view'), 'back'), h('span', { class: 'tb-sep' }), bt('update', t('o.rotate'), () => change((e) => { e.rot = turn(e.rot, 90); }), 'rot'), bt('trash', t('delete'), del, 'del'), bt('minus', t('o.earlier'), () => move(-1), 'earlier'), bt('plus', t('o.later'), () => move(1), 'later'),
    h('span', { class: 'tb-sep' }), bt('plus', t('o.add'), addFiles, 'add'), bt('file', t('o.extract'), () => save(true), 'extract'), bt('undo', t('e.undo'), undo, 'undo'), bt('save', t('e.save'), () => save(false), 'save')), [t('tb.collapse'), t('tb.expand')], true);
  const sizeOf = (e) => sources[e.src].sizes[e.n - 1];
  function cell(e, idx) {
    const c = h('canvas', { 'aria-hidden': 'true', width: 1, height: 1 }), b = h('button', { type: 'button', class: 'org-cell', role: 'option', 'aria-selected': String(sel.has(e.id)), 'aria-label': t('o.cell', { n: idx + 1, src: sources.length > 1 ? sources[e.src].name : '', rot: e.rot ? ` ${e.rot}°` : '' }), 'data-id': e.id, onclick: () => { sel.has(e.id) ? sel.delete(e.id) : sel.add(e.id); b.setAttribute('aria-selected', String(sel.has(e.id))); refresh(); } }, h('span', { class: 'org-thumb' }, c), h('span', { class: 'org-n' }, String(idx + 1)));
    b._c = c; b._e = e; return b;
  }
  function fit(b) { const c = b._c, e = b._e, s = sizeOf(e), r = s.w / s.h, rotated = e.rot % 180, w = 100, hgt = 130, bw = r >= w / hgt ? w : hgt * r, bh = r >= w / hgt ? w / r : hgt; c.style.width = `${bw}px`; c.style.height = `${bh}px`; c.style.transform = `rotate(${e.rot}deg)${rotated ? ` scale(${Math.min(1, Math.min(hgt / bw, w / bh))})` : ''}`; }
  function paint() {
    io?.disconnect(); io = new IntersectionObserver((es) => { for (const x of es) if (x.isIntersecting) { io.unobserve(x.target); const b = x.target, e = b._e; q = q.then(() => (alive ? renderPage(sources[e.src].pdf, e.n, b._c, Math.round(bw(e)), 1).then(() => fit(b)).catch(() => {}) : null)); } }, { rootMargin: '300px' });
    const cells = entries.map(cell); setChildren(grid, ...cells); cells.forEach((b) => { fit(b); io.observe(b); }); refresh();
  }
  const bw = (e) => { const s = sizeOf(e), r = s.w / s.h; return r >= 100 / 130 ? 100 : 130 * r; };
  function refresh() {
    info.textContent = t('o.info', { n: entries.length, s: sel.size }); const some = sel.size > 0;
    for (const id of ['rot', 'del', 'earlier', 'later']) bar.querySelector(`[data-act=${id}]`).disabled = !some; bar.querySelector('[data-act=undo]').disabled = !hist.length;
    for (const b of grid.children) b.setAttribute('aria-selected', String(sel.has(b._e.id)));
  }
  function change(fn) { snap(); for (const e of entries) if (sel.has(e.id)) fn(e); for (const b of grid.children) if (sel.has(b._e.id)) { fit(b); b.setAttribute('aria-label', b.getAttribute('aria-label').replace(/ \d+°$/, '') + (b._e.rot ? ` ${b._e.rot}°` : '')); } refresh(); }
  async function del() { if (sel.size >= entries.length) { toast(t('o.keepOne')); return; } if (!(await confirmSheet({ title: t('o.deleteQ', { n: sel.size }), text: t('o.deleteText'), ok: t('delete'), cancel: t('cancel'), danger: true }))) return; snap(); entries = entries.filter((e) => !sel.has(e.id)); sel = new Set(); paint(); announce(t('e.deleted')); }
  function move(d) { snap(); entries = moveSelected(entries, sel, d); paint(); }
  function undo() { const p = hist.pop(); if (!p) return; entries = p; sel = new Set([...sel].filter((id) => entries.some((e) => e.id === id))); paint(); }
  async function addFiles(files) {
    const fs = Array.isArray(files) ? files : await pickFiles({ accept: '.pdf,application/pdf', multiple: true }); let added = 0;
    for (const f of fs) { try { const { name, bytes } = await readFile(f); if (!isPdf(bytes)) throw new Error('not-pdf'); const pdf = await openPdf(bytes, async () => null); const sizes = await pageSizes(pdf); if (entries.length + sizes.length > MAX_PAGES_OUT) throw new Error('too-big'); sources.push({ name, bytes, pdf, sizes, own: false }); sizes.forEach((s, i) => entries.push({ id: uid(), src: sources.length - 1, n: i + 1, rot: 0 })); added++; } catch { toast(t('o.cantAdd', { name: f.name })); } }
    if (added) { hist = []; paint(); toast(t('o.added', { n: added })); }
  }
  async function save(onlySelected) {
    const list = onlySelected ? entries.filter((e) => sel.has(e.id)) : entries; if (!list.length) { toast(t('o.pickFirst')); return; }
    await run(t('o.saving'), async () => ({ bytes: await buildFrom(await loadPdfLib(), sources.map((s) => s.bytes), list), name: `${baseName(cur.name)}-${onlySelected ? 'pages' : 'organized'}.pdf`, mime: 'application/pdf' }), true);
  }
  setChildren(main, h('h1', { class: 'sr-only' }, t('o.title')), bar, h('div', { class: 'org' }, anim('page-flip', 48), h('p', { class: 'lead' }, t('o.lead')), info, grid)); main.classList.add('wide'); paint();
  if (cur.merge?.length) { const more = cur.merge; cur.merge = null; await addFiles(more); }
}
