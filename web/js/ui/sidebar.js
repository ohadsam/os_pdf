// Navigation side panel for the viewer: table of contents (the file's own outline) and page thumbnails. Starts on the reading side (right in Hebrew, left in English);
// the person can move it to the other side, widen/narrow it (buttons, drag, arrow keys) and hide it completely. Settings persist on this device only.
import { h, setChildren } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { readJson, writeJson } from '../store.js';
import { renderPage } from '../pdf/engine.js';
import { outlineOf } from '../pdf/outline.js';
export const SIDE_MIN = 180, SIDE_MAX = 520, SIDE_WIDE = 380, SIDE_COMPACT = 220;
const clamp = (n) => Math.min(SIDE_MAX, Math.max(SIDE_MIN, Math.round(Number(n) || 260)));
export const loadSide = () => { const s = readJson('side', {}); return { open: typeof s.open === 'boolean' ? s.open : !matchMedia('(max-width: 700px)').matches, w: clamp(s.w), end: s.end === true, tab: s.tab === 'pages' ? 'pages' : 'toc' }; };
const saveSide = (s) => writeJson('side', { open: s.open, w: s.w, end: s.end, tab: s.tab });
/** Builds `<div class="vwrap">` holding the panel and the page column. @returns {{el:HTMLElement, setPage:(n:number)=>void, toggle:()=>void, destroy:()=>void, isOpen:()=>boolean}} */
export function mountSidebar({ host, pdf, count, goto, onToggle, onReorder }) {
  const st = loadSide(); let outline = null, page = 1, alive = true, thumbs = null;
  const wrap = h('div', { class: 'vwrap' }), body = h('div', { class: 'side-body' });
  const tabBtn = (id, label) => h('button', { type: 'button', class: 'chip', role: 'tab', 'aria-selected': String(st.tab === id), 'data-tab': id, onclick: () => { st.tab = id; saveSide(st); paint(); } }, label);
  const tabs = h('div', { class: 'side-tabs', role: 'tablist', 'aria-label': t('nav.title') });
  const aside = h('aside', { class: 'side', 'aria-label': t('nav.title') });
  const swap = h('button', { type: 'button', class: 'iconbtn', 'aria-label': t('nav.swap'), title: t('nav.swap'), onclick: () => { st.end = !st.end; saveSide(st); apply(); } }, icon('swap'));
  const wide = h('button', { type: 'button', class: 'iconbtn', onclick: () => { st.w = st.w >= SIDE_WIDE - 20 ? SIDE_COMPACT : SIDE_WIDE; saveSide(st); apply(); } }, icon('expand'));
  const hide = h('button', { type: 'button', class: 'iconbtn', 'aria-label': t('nav.hide'), title: t('nav.hide'), onclick: () => toggle(false) }, icon('x'));
  const grip = h('div', { class: 'side-grip', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': t('nav.resize'), tabindex: '0' });
  aside.append(h('div', { class: 'side-head' }, tabs, h('span', { class: 'grow' }), wide, swap, hide), body, grip);
  wrap.append(aside, host);
  function apply() {
    wrap.classList.toggle('end', st.end); wrap.classList.toggle('closed', !st.open); aside.hidden = !st.open; aside.style.setProperty('--sw', `${st.w}px`); grip.setAttribute('aria-valuenow', String(st.w)); grip.setAttribute('aria-valuemin', String(SIDE_MIN)); grip.setAttribute('aria-valuemax', String(SIDE_MAX));
    const wideNow = st.w >= SIDE_WIDE - 20; wide.setAttribute('aria-label', t(wideNow ? 'nav.narrow' : 'nav.widen')); wide.title = t(wideNow ? 'nav.narrow' : 'nav.widen'); wide.classList.toggle('flip', wideNow);
    onToggle?.(st.open);
  }
  function toggle(on = !st.open) { st.open = on; saveSide(st); apply(); if (on) paint(); }
  const panelLeft = () => (getComputedStyle(wrap).direction === 'rtl') === st.end; // the panel sits on the physical left
  // resize: the grip sits on the edge facing the pages; dragging towards the pages widens. Direction-aware (RTL, side swap).
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault(); grip.setPointerCapture(e.pointerId); const x0 = e.clientX, w0 = st.w, dir = panelLeft() ? 1 : -1;
    const mv = (m) => { st.w = clamp(w0 + dir * (m.clientX - x0)); aside.style.setProperty('--sw', `${st.w}px`); }, up = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); saveSide(st); apply(); };
    grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  });
  grip.addEventListener('keydown', (e) => { const k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!k) return; e.preventDefault(); st.w = clamp(st.w + k * (panelLeft() ? 1 : -1) * 24); saveSide(st); apply(); });
  function entry(label, n, level) { const b = h('button', { type: 'button', class: 'nav-it', 'data-page': n, 'aria-current': n === page ? 'true' : null, onclick: () => { if (n) { goto(n); if (matchMedia('(max-width: 700px)').matches) toggle(false); } } }, h('span', { class: 'nav-t' }, label), n ? h('span', { class: 'nav-p' }, String(n)) : null); b.style.paddingInlineStart = `${10 + level * 14}px`; if (!n) b.disabled = true; return b; }
  async function paint() {
    setChildren(tabs, tabBtn('toc', t('nav.toc')), tabBtn('pages', t('nav.pages'))); thumbs?.disconnect(); thumbs = null;
    if (!st.open) return;
    if (st.tab === 'toc') {
      if (!outline) { setChildren(body, h('p', { class: 'muted pad' }, t('nav.loading'))); outline = await outlineOf(pdf); if (!alive) return; }
      if (st.tab !== 'toc') return;
      if (!outline.length) { setChildren(body, h('p', { class: 'muted pad' }, t('nav.noToc')), h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { st.tab = 'pages'; saveSide(st); paint(); } }, t('nav.pages'))); return; }
      setChildren(body, h('nav', { 'aria-label': t('nav.toc'), class: 'nav-list' }, ...outline.map((o) => entry(o.title, o.page, o.level))));
    } else {
      const list = h('nav', { 'aria-label': t('nav.pages'), class: 'nav-list thumbs' }); let q = Promise.resolve();
      const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); const c = e.target.querySelector('canvas'), n = +e.target.dataset.page; q = q.then(() => alive && thumbs === io ? renderPage(pdf, n, c, 96, 1).catch(() => {}) : null); } }, { root: body, rootMargin: '200px' });
      for (let n = 1; n <= count; n++) { const b = h('button', { type: 'button', class: 'thumb', 'data-page': n, 'aria-current': n === page ? 'true' : null, 'aria-label': t('nav.goto', { n }), onclick: () => { goto(n); if (matchMedia('(max-width: 700px)').matches) toggle(false); } }, h('canvas', { 'aria-hidden': 'true', width: 1, height: 1 }), h('span', null, String(n))); list.append(b); io.observe(b); }
      thumbs = io; const tools = onReorder ? reorderTools(list) : null; setChildren(body, ...(tools ? [tools, list] : [list]));
    }
  }
  /** "Reorder pages": drag a page (or Alt + arrow keys) to a new place, then make a new file in that order. */
  function reorderTools(list) {
    let on = false, drag = null; const order = () => [...list.children].map((b) => +b.dataset.page), changed = () => order().some((n, i) => n !== i + 1);
    const info = h('p', { class: 'muted pad', hidden: true }), apply1 = h('button', { type: 'button', class: 'btn btn-primary', hidden: true, onclick: () => onReorder(order()) }, t('ro.apply')), undo1 = h('button', { type: 'button', class: 'btn btn-ghost', hidden: true, onclick: () => { [...list.children].sort((a, b) => +a.dataset.page - +b.dataset.page).forEach((b) => list.append(b)); sync(); } }, t('ro.reset'));
    const sync = () => { const c = changed(); apply1.hidden = undo1.hidden = !c; info.hidden = !on; info.textContent = c ? t('ro.changed') : t('ro.hint'); };
    const toggleBtn = h('button', { type: 'button', class: 'btn btn-ghost', 'aria-pressed': 'false', onclick: () => { on = !on; toggleBtn.setAttribute('aria-pressed', String(on)); list.classList.toggle('reorder', on); list.setAttribute('aria-roledescription', on ? t('ro.mode') : ''); sync(); } }, icon('swap'), t('ro.btn'));
    const move = (b, to) => { if (!to || to === b) return; const kids = [...list.children]; if (kids.indexOf(to) < kids.indexOf(b)) list.insertBefore(b, to); else to.after(b); };
    list.addEventListener('pointerdown', (e) => { const b = e.target.closest('.thumb'); if (!on || !b) return; drag = { b, x: e.clientX, y: e.clientY, moved: false }; b.setPointerCapture(e.pointerId); });
    list.addEventListener('pointermove', (e) => { if (!drag) return; if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return; drag.moved = true; drag.b.classList.add('drag'); const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.thumb'); if (el && list.contains(el)) move(drag.b, el); });
    const end = () => { if (!drag) return; const d = drag; drag = null; d.b.classList.remove('drag'); if (d.moved) { d.b.dataset.swallow = '1'; sync(); } };
    list.addEventListener('pointerup', end); list.addEventListener('pointercancel', end);
    list.addEventListener('click', (e) => { const b = e.target.closest('.thumb'); if (!b) return; if (b.dataset.swallow) { delete b.dataset.swallow; e.stopImmediatePropagation(); e.preventDefault(); } else if (on) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    list.addEventListener('keydown', (e) => { const b = e.target.closest?.('.thumb'); if (!on || !b || !e.altKey || !/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return; e.preventDefault(); const prev = /Up|Left/.test(e.key); move(b, prev ? b.previousElementSibling : b.nextElementSibling); b.focus(); sync(); });
    return h('div', { class: 'reorder-tools' }, toggleBtn, info, h('div', { class: 'actions' }, undo1, apply1));
  }
  apply(); paint();
  return {
    el: wrap, toggle, isOpen: () => st.open,
    setPage(n) { page = n; for (const b of body.querySelectorAll('[data-page]')) b.setAttribute('aria-current', String(+b.dataset.page === n)); const cur = body.querySelector('[aria-current="true"]'); cur?.scrollIntoView?.({ block: 'nearest' }); },
    destroy() { alive = false; thumbs?.disconnect(); },
  };
}
