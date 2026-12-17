// Document scanner screen (#/scan): live camera that outlines the page, capture (button or automatic), straighten + clean up, adjust the corners, many pages, save as PDF or PNG.
// Pictures stay on the device. The maths is in convert/docscan.js (run in a Worker through scanRunner.js); this file is only screens and glue.
import { h, setChildren, toast, announce } from '../util.js';
import { art } from './art.js';
import { t, getLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { pickFiles, readFile } from '../doc.js';
import { run } from './viewer.js';
import { SCAN_MODES, PAGE_SIZES, ORIENTS, FITS, FIXABLE, PRESETS, advice, stackTwo, trim, FULL } from '../convert/docscan.js';
import { runScan, cancelScans } from '../convert/scanRunner.js';
import { decodeImage, encodeImage } from '../convert/scanimg.js';
import { exifTaken, sortByTaken } from '../convert/exif.js';
import { imagesToPdf } from '../pdf/build.js';
import { pagesToBlobs, openPdf } from '../pdf/engine.js';
import { loadZip } from '../pdf/vendor.js';
import { buzz } from '../haptic.js';
import { ocrFlow } from './ocr.js';
import { getScanAuto, setScanAuto } from '../store.js';
const MAX_PAGES = 40, MAX_TOTAL = 150e6, NS = 'http://www.w3.org/2000/svg', PREVIEW = 1100, NONE = { page: null, src: null };
/** Survives language switches and trips to other screens (memory only; nothing is stored on disk). */
const S = { pages: [], i: 0, view: 'cam', tab: 'result', mode: 'auto', busy: false, card: false, idMode: false, retake: null, adjOpen: false, layout: { size: 'auto', orient: 'auto', fit: 'fit' } };
const WHOLE = () => [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], ADJ = () => ({ bright: 0, contrast: 0, sharp: 1, shadows: true });
/** What the Worker needs to render a page: its own corners/mode/turns/adjustments plus the shared page layout. */
const optsOf = (p, max) => ({ corners: p.corners, found: p.found, mode: p.mode, turns: p.turns, max, ...p.adj, ...S.layout });
let root = null, alive = false, stream = null, timer = null, cache = NONE;
const svg = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); return e; };
const overlay = (points) => { const poly = svg('polygon', { class: 'cam-poly', points }), ov = svg('svg', { class: 'cam-ov', viewBox: '0 0 1 1', preserveAspectRatio: 'none', 'aria-hidden': 'true' }); ov.append(poly); return { poly, ov }; };
const pts = (c) => c.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`).join(' ');
const bytesTotal = () => S.pages.reduce((s, p) => s + p.blob.size, 0);

export function scanPage(main) {
  alive = true; main.classList.add('wide'); root = h('section', { class: 'scan' }); setChildren(main, h('h1', { class: 'sr-only' }, t('sc.title')), root);
  if (S.pages.length && S.view === 'edit') edit(); else cam();
}
/** Pages of an unfinished scan kept in memory (the Home screen offers to continue or drop them). */
export const pendingScan = () => S.pages.length;
export const discardScan = () => { cancelScans(); reset(); };
export function unmountScan() { alive = false; stopCam(); cancelScans(); S.busy = false; cache = NONE; root = null; }

// ---------- pages ----------
async function previewOf(p) { // result picture at preview size, from the (cached) decoded photo
  if (cache.page !== p) cache = { page: p, src: await decodeImage(p.blob, PREVIEW) };
  const r = await runScan('scan', cache.src, optsOf(p, PREVIEW)), old = p.prevUrl; p.q = p.exact ? null : { ...r.quality, px: r.srcLong };
  p.prevUrl = URL.createObjectURL(await encodeImage(r, 'image/jpeg', 0.85)); if (old) URL.revokeObjectURL(old);
}
/** Adds a photo: find the page, straighten and clean it. Returns true when added. */
async function addBlob(blob, { exact = false, mode } = {}) {
  if (S.pages.length >= MAX_PAGES) { toast(t('sc.full', { n: MAX_PAGES })); return false; }
  if (bytesTotal() + blob.size > MAX_TOTAL) { toast(t('err.tooBig')); return false; }
  S.busy = true;
  try {
    const src = await decodeImage(blob, PREVIEW), d = exact ? { found: true } : await runScan('detect', src), corners = exact ? WHOLE() : d.found ? trim(d.corners, 0.012) : FULL();
    const taken = blob.type === 'image/jpeg' || /jpe?g/i.test(blob.name || '') ? exifTaken(new Uint8Array(await blob.slice(0, 131072).arrayBuffer())) : null, p = { blob, taken, corners, auto: corners.map((c) => ({ ...c })), turns: 0, found: d.found, exact, adj: ADJ(), fixed: false, mode: mode || S.mode, vw: src.w, vh: src.h, viewUrl: URL.createObjectURL(await encodeImage(src, 'image/jpeg', 0.8)), prevUrl: '' };
    cache = { page: p, src }; await previewOf(p); const at = S.retake; if (at != null && S.pages[at]) { URL.revokeObjectURL(S.pages[at].prevUrl); URL.revokeObjectURL(S.pages[at].viewUrl); S.pages[at] = p; S.i = at; S.retake = null; } else { S.pages.push(p); S.i = S.pages.length - 1; } return true;
  } catch (e) { if (e.message !== 'cancelled') toast(t(e.message === 'too-big' ? 'err.tooBig' : 'err.broken')); return false; } finally { S.busy = false; }
}
const imgType = (name, b) => (b[0] === 0x89 ? 'image/png' : /\.webp$/i.test(name) ? 'image/webp' : 'image/jpeg');
/** Adds pictures or PDFs. `exact`: keep pictures as they are (screenshots, gallery) - no page search. PDF pages are always taken whole. */
async function addFiles(files, { exact = false, mode } = {}) {
  let n = 0;
  for (const f of files) {
    try {
      const r = await readFile(f);
      if (r.bytes[0] === 0x25) n += await addPdf(r.bytes, mode); // "%PDF"
      else if (await addBlob(new Blob([r.bytes], { type: imgType(r.name, r.bytes) }), { exact, mode })) n++;
    } catch (e) { toast(t(e.message === 'password' ? 'err.password' : 'err.tooBig')); }
  }
  return n;
}
/** Renders the pages of a PDF as pictures and adds them whole (the document's own page is the "photo"). */
async function addPdf(bytes, mode) {
  const doc = await openPdf(bytes), left = MAX_PAGES - S.pages.length, count = Math.min(doc.numPages, left); let n = 0;
  if (doc.numPages > left) toast(t('sc.full', { n: MAX_PAGES }));
  for (const x of await pagesToBlobs(doc, { width: 2200, quality: 0.92, only: Array.from({ length: count }, (_, k) => k + 1) })) if (await addBlob(x.blob, { exact: true, mode: mode || 'auto' })) n++;
  doc.destroy?.(); return n;
}
/** From the open file (viewer "Polish the pages"): its pages go into the scanner as they are. */
export async function polishOpen(pdf) {
  reset(); S.busy = true; try { const n = Math.min(pdf.numPages, MAX_PAGES); for (const x of await pagesToBlobs(pdf, { width: 2200, quality: 0.92, only: Array.from({ length: n }, (_, k) => k + 1) })) await addBlob(x.blob, { exact: true, mode: 'auto' }); } finally { S.busy = false; }
  S.i = 0; S.view = 'edit';
}
/** Home tiles: "Polish a document" (PDF or pictures; photos are straightened) and "Pictures to PDF" (kept exactly as they are). Returns true when something was added. */
export async function importFlow(kind) { return importFiles(kind, await pickFiles({ accept: kind === 'pics' ? 'image/*' : 'application/pdf,image/*', multiple: true })); }
export async function importFiles(kind, files) {
  if (!files.length) return false; reset(); S.busy = true; let n = 0; try { n = await addFiles(files, kind === 'pics' ? { exact: true, mode: 'photo' } : {}); } finally { S.busy = false; }
  if (!n) return false; S.i = 0; S.view = 'edit'; if (kind === 'pics') S.layout = { size: 'a4', orient: 'auto', fit: 'fit' }; return true;
}
function reset() { for (const q of S.pages) { URL.revokeObjectURL(q.prevUrl); URL.revokeObjectURL(q.viewUrl); } S.pages = []; S.i = 0; S.retake = null; S.card = false; S.idMode = false; cache = NONE; S.layout = { size: 'auto', orient: 'auto', fit: 'fit' }; }

// ---------- live camera ----------
function stopCam() { if (timer) clearTimeout(timer); timer = null; if (stream) stream.getTracks().forEach((x) => x.stop()); stream = null; }
function cam() {
  S.view = 'cam'; stopCam();
  const video = h('video', { class: 'cam-video', autoplay: true, playsinline: true, 'aria-label': t('sc.live') }); video.muted = true;
  const { poly, ov } = overlay(''), frame = h('div', { class: 'cam-frame' }, video, ov), status = h('p', { class: 'cam-status', role: 'status' }, t('sc.search')), lead = h('p', { class: 'muted' }, S.retake != null ? t('sc.retaking', { n: S.retake + 1 }) : t('sc.live'));
  const done = h('button', { class: 'btn btn-primary', type: 'button', onclick: edit }), shoot = h('button', { class: 'shoot', type: 'button', 'aria-label': t('sc.shoot'), onclick: () => capture() }, icon('camera'));
  const refresh = () => { done.hidden = !S.pages.length; setChildren(done, icon('check'), h('span', null, t('sc.done', { n: S.pages.length }))); }; refresh();
  const auto = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(getScanAuto()), onclick: () => { setScanAuto(!getScanAuto()); auto.setAttribute('aria-pressed', String(getScanAuto())); } }, t('sc.auto'));
  const idc = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(S.idMode), onclick: () => { S.idMode = !S.idMode; idc.setAttribute('aria-pressed', String(S.idMode)); status.textContent = S.idMode ? t('sc.idFront') : t('sc.search'); } }, icon('fSign'), t('sc.idMode'));
  const gallery = h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => { if (await addFiles(await pickFiles({ accept: 'application/pdf,image/*', multiple: true }))) edit(); } }, icon('image'), h('span', null, t('sc.gallery')));
  setChildren(root, h('div', { class: 'scan-top' }, lead, auto, idc), frame, status, h('div', { class: 'cam-bar' }, gallery, shoot, done));
  async function capture() {
    if (S.busy || !stream || !video.videoWidth) return; const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)); c.width = c.height = 1; if (!blob) return;
    buzz('tap'); shoot.disabled = true; status.textContent = t('sc.working'); frame.classList.add('flash'); setTimeout(() => frame.classList.remove('flash'), 180);
    const re = S.retake != null, ok = await addBlob(blob); if (!alive || S.view !== 'cam') return; if (ok && re) { edit(); return; } shoot.disabled = false; refresh();
    if (ok && S.idMode) { if (S.pages.length === 1) { status.textContent = t('sc.idBack'); announce(status.textContent); buzz('ok'); return; } if (S.pages.length >= 2) { S.card = true; S.idMode = false; edit(); return; } }
    status.textContent = ok ? t('sc.page', { n: S.pages.length, m: S.pages.length }) : t('sc.search'); if (ok) { buzz('ok'); announce(status.textContent); }
  }
  watch(video, frame, poly, status, capture).catch(() => {
    if (!alive || S.view !== 'cam') return; frame.hidden = status.hidden = shoot.hidden = true; lead.textContent = t('sc.noCam'); root.prepend(art('scanned-no-text', 'art-sm'));
    root.append(h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => { if (await addFiles(await pickFiles({ accept: 'image/*', capture: 'environment' }))) edit(); } }, icon('camera'), t('sc.camApp')));
  });
}
/** Opens the camera and, every ~300 ms, asks the Worker where the page is (for the outline and for automatic capture). */
async function watch(video, frame, poly, status, capture) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('nocam');
  const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
  if (!alive || S.view !== 'cam') { s.getTracks().forEach((x) => x.stop()); return; }
  stream = s; video.srcObject = s; await video.play();
  const probe = document.createElement('canvas'), ctx = probe.getContext('2d', { willReadFrequently: true }); let last = null, stable = 0, cool = 0;
  const tick = async () => {
    timer = null; if (!stream) return;
    try {
      if (video.videoWidth && !S.busy) {
        frame.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`; const k = 320 / Math.max(video.videoWidth, video.videoHeight), w = Math.max(8, Math.round(video.videoWidth * k)), hh = Math.max(8, Math.round(video.videoHeight * k)); probe.width = w; probe.height = hh; ctx.drawImage(video, 0, 0, w, hh);
        const im = ctx.getImageData(0, 0, w, hh), d = await runScan('detect', { data: im.data, w, h: hh }); if (!stream) return;
        const ok = d.found && d.score > 0.2; poly.setAttribute('points', ok ? pts(d.corners) : ''); frame.classList.toggle('found', ok);
        stable = ok && last && d.corners.every((c, i) => Math.abs(c.x - last[i].x) < 0.025 && Math.abs(c.y - last[i].y) < 0.025) ? stable + 1 : 0; last = ok ? d.corners : null;
        status.textContent = !ok ? t('sc.search') : stable >= 2 ? t('sc.hold') : t('sc.found');
        if (ok && getScanAuto() && stable >= 4 && Date.now() > cool) { cool = Date.now() + 3000; stable = 0; capture(); }
      }
    } catch (e) { if (e.message === 'cancelled') return; }
    if (stream) timer = setTimeout(tick, 300);
  };
  tick();
}

// ---------- review and adjust ----------
function edit() {
  S.view = 'edit'; stopCam(); const p = S.pages[S.i]; if (!p) { cam(); return; }
  const busy = async (fn) => { if (S.busy) return; S.busy = true; try { await fn(); } catch (e) { if (e.message !== 'cancelled') toast(t('err.broken')); } finally { S.busy = false; if (alive && S.view === 'edit') edit(); } };
  const tabs = h('div', { class: 'seg', role: 'group', 'aria-label': t('sc.title') }, ...['result', 'edges'].map((k) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(S.tab === k), onclick: () => { S.tab = k; edit(); } }, t(`sc.${k}`))));
  const adv = advice(p.q, p.q?.px), tips = adv.tips.filter((k) => !(p.fixed && FIXABLE.includes(k))), fixable = !p.fixed && adv.tips.some((k) => FIXABLE.includes(k)) || (!p.fixed && !p.found && !p.exact);
  const stage = S.tab === 'edges' ? edges(p, busy) : swipeable(h('div', { class: 'scan-stage' }, h('img', { class: 'scan-img', draggable: 'false', src: p.prevUrl, alt: t('sc.page', { n: S.i + 1, m: S.pages.length }) })));
  const tool = (ic, key, fn, flip) => h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: fn }, icon(ic, flip ? 'flip-rtl' : ''), h('span', null, t(key)));
  const turn = (d) => () => busy(async () => { p.turns = (p.turns + d + 4) % 4; await previewOf(p); });
  const modes = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': t('sc.mode') }, ...SCAN_MODES.map((m) => h('button', { class: `chip${p.mode === m ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(p.mode === m), onclick: () => busy(async () => { p.mode = m; S.mode = m; await previewOf(p); }) }, t(`sc.mode.${m}`))));
  const strip = h('div', { class: 'strip', role: 'group', 'aria-label': t('sc.pages') }, ...S.pages.map((q, n) => h('button', { class: `thumb${n === S.i ? ' cur' : ''}`, type: 'button', 'aria-current': n === S.i ? 'true' : null, 'aria-label': t('sc.page', { n: n + 1, m: S.pages.length }), onclick: () => { S.i = n; edit(); } }, h('img', { src: q.prevUrl, alt: '' }))));
  const remove = () => { URL.revokeObjectURL(p.prevUrl); URL.revokeObjectURL(p.viewUrl); S.pages.splice(S.i, 1); S.i = Math.max(0, S.i - 1); cache = NONE; S.pages.length ? edit() : cam(); };
  const all = () => busy(async () => { for (const q of S.pages) { q.mode = p.mode; q.adj = { ...p.adj }; if (q !== p) await previewOf(q); } cache = NONE; });
  const byTime = () => { const cur = S.pages[S.i]; S.pages = sortByTaken(S.pages); S.i = Math.max(0, S.pages.indexOf(cur)); toast(t('sc.sorted')); edit(); };
  const move = (d) => { const [x] = S.pages.splice(S.i, 1); S.i += d; S.pages.splice(S.i, 0, x); edit(); };
  setChildren(root, h('div', { class: 'scan-top' }, h('b', null, t('sc.page', { n: S.i + 1, m: S.pages.length })), tabs), stage,
    h('div', { class: 'scan-tools' }, tool('update', 'sc.rotR', turn(1)), tool('update', 'sc.rotL', turn(-1), true), tool('camera', 'sc.retake', () => { S.retake = S.i; cam(); }), tool('trash', 'sc.del', remove), tool('plus', 'sc.add', () => { S.retake = null; cam(); }), S.i > 0 && tool('update', 'sc.earlier', () => move(-1)), S.i < S.pages.length - 1 && tool('update', 'sc.later', () => move(1)), S.pages.length > 1 && S.pages.some((q) => q.taken != null) && tool('calendar', 'sc.byTime', byTime)),
    quality(p, adv, tips, fixable, busy), adjustPanel(p, busy),
    h('p', { class: 'muted' }, t('sc.mode')), modes, S.pages.length > 1 && h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: all }, t('sc.allMode')),
    strip, h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => save('pdf') }, icon('save'), t('sc.savePdf')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => save('png') }, icon('image'), t('sc.savePng')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => save('search') }, icon('search'), t('v.searchable')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: text }, icon('text'), t('sc.saveText'))));
}
/** A sideways swipe on the picture moves to the neighbouring page (direction follows the reading direction); the thumbnails and buttons remain for everyone else. */
function swipeable(stage) {
  let x0 = 0, y0 = 0;
  stage.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; });
  stage.addEventListener('pointerup', (e) => {
    const dx = e.clientX - x0, dy = e.clientY - y0; if (Math.abs(dx) < 70 || Math.abs(dy) > 45 || S.busy) return;
    const next = (dx < 0) !== (getComputedStyle(document.documentElement).direction === 'rtl'), n = S.i + (next ? 1 : -1);
    if (n >= 0 && n < S.pages.length) { S.i = n; buzz('tap'); edit(); }
  });
  return stage;
}
/** How good the scan is, what to do about it, and a one-tap automatic improvement. */
function quality(p, adv, tips, fixable, busy) {
  if (!p.q) return null;
  const fix = () => busy(async () => { p.adj = { ...ADJ(), bright: p.q.light < 120 ? 25 : 0, contrast: p.q.light < 120 ? 10 : 0, sharp: p.q.sharp < 20 ? 1.6 : 1, shadows: true }; if (!p.found) p.corners = p.auto.map((c) => ({ ...c })); p.fixed = true; await previewOf(p); buzz('ok'); });
  const level = p.fixed && adv.level === 'fair' && !tips.length ? 'good' : adv.level;
  return h('div', { class: `quality ${level}`, role: 'status' }, h('b', null, t(`sc.q.${level}`)), p.fixed && h('p', { class: 'muted' }, t('sc.fixed')),
    tips.length > 0 && h('ul', { 'aria-label': t('sc.tips') }, ...tips.map((k) => h('li', null, t(`sc.tip.${k}`)))),
    fixable && h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: fix }, icon('check'), h('span', null, t('sc.fix'))));
}
/** Page size / orientation / fit (shared by all pages) and brightness, contrast, sharpness, shadows (per page, can be copied to all). */
function adjustPanel(p, busy) {
  const redo = () => busy(async () => { await previewOf(p); for (const q of S.pages) if (q !== p) await previewOf(q); cache = NONE; });
  const sel = (key, list, id) => { const s = h('select', { id: `sc-${key}`, onchange: () => { S.layout[key] = s.value; redo(); } }, ...list.map((v) => h('option', { value: v }, t(`sc.${key}.${v}`)))); s.value = S.layout[key]; return h('label', { class: 'f', for: `sc-${key}` }, t(`sc.${key}`), s); };
  const range = (key, min, max, step) => { const r = h('input', { type: 'range', id: `sc-${key}`, min, max, step }); r.value = p.adj[key]; r.addEventListener('change', () => { p.adj[key] = +r.value; busy(async () => { await previewOf(p); }); }); return h('label', { class: 'f', for: `sc-${key}` }, t(`sc.${key}`), r); };
  const shadows = (() => { const r = h('input', { type: 'range', id: 'sc-shadows', min: 0, max: 1, step: 0.25, 'aria-valuetext': '' }); r.value = String(p.adj.shadows === true ? 1 : +p.adj.shadows || 0); r.addEventListener('change', () => { p.adj.shadows = +r.value; busy(async () => { await previewOf(p); }); }); return r; })();
  const d = h('details', { class: 'adj' }, h('summary', null, t('sc.adjust')), sel('size', Object.keys(PAGE_SIZES)), sel('orient', ORIENTS), sel('fit', FITS), range('bright', -50, 50, 5), range('contrast', -50, 50, 5), range('sharp', 0, 2, 0.2),
    h('label', { class: 'f', for: 'sc-shadows' }, t('sc.shadows'), shadows), S.pages.length > 1 && h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => busy(async () => { for (const q of S.pages) { q.adj = { ...p.adj }; if (q !== p) await previewOf(q); } cache = NONE; }) }, t('sc.applyAll')));
  const presets = h('div', { class: 'presets', role: 'group', 'aria-label': t('sc.preset') }, ...[...Object.keys(PRESETS), 'reset'].map((k) => h('button', { class: 'chip', type: 'button', onclick: () => busy(async () => { const x = PRESETS[k]; p.mode = x ? x.mode : 'auto'; p.adj = x ? { ...x.adj } : ADJ(); p.fixed = false; await previewOf(p); }) }, t(`sc.preset.${k}`))));
  d.prepend(presets); d.append(...(S.pages.length === 2 ? [h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'sc-card', checked: S.card || null, onchange: (e) => { S.card = e.target.checked; } }), h('span', null, t('sc.card')))] : []));
  d.open = S.adjOpen; d.addEventListener('toggle', () => { S.adjOpen = d.open; }); return d;
}
/** Source photo with the detected outline and four draggable corners (also movable with the arrow keys). */
function edges(p, busy) {
  const { poly, ov } = overlay(pts(p.corners)), box = h('div', { class: 'edges' }, h('img', { src: p.viewUrl, alt: '' }), ov); box.style.aspectRatio = `${p.vw} / ${p.vh}`;
  let tid = 0; const later = () => { clearTimeout(tid); tid = setTimeout(() => { if (!S.busy && alive) { S.busy = true; previewOf(p).catch(() => {}).finally(() => { S.busy = false; }); } }, 350); };
  const place = (b, c) => { b.style.left = `${c.x * 100}%`; b.style.top = `${c.y * 100}%`; poly.setAttribute('points', pts(p.corners)); };
  p.corners.forEach((c, i) => {
    const b = h('button', { class: 'handle', type: 'button', 'aria-label': t('sc.corner', { n: i + 1 }) }); place(b, c);
    const move = (x, y) => { p.corners[i] = { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) }; place(b, p.corners[i]); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', (e) => { if (!b.hasPointerCapture(e.pointerId)) return; const r = box.getBoundingClientRect(); move((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
    b.addEventListener('pointerup', (e) => { b.releasePointerCapture?.(e.pointerId); later(); });
    b.addEventListener('keydown', (e) => { const k = e.shiftKey ? 0.02 : 0.005, d = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] }[e.key]; if (!d) return; e.preventDefault(); move(p.corners[i].x + d[0], p.corners[i].y + d[1]); later(); });
    box.append(b);
  });
  return h('div', { class: 'scan-stage' }, h('p', { class: 'muted' }, t('sc.edgesHint')), box, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => busy(async () => { p.corners = p.auto.map((c) => ({ ...c })); await previewOf(p); }) }, t('sc.reset')));
}

// ---------- saving ----------
/** Recognise the text of all scanned pages (OCR) and open it in the writer. */
function text() {
  const pages = S.pages.slice();
  ocrFlow(t('sc.title'), async () => { const out = []; for (const pg of pages) { const src = await decodeImage(pg.blob, 2400), r = await runScan('scan', src, { corners: pg.corners, mode: 'bw', turns: pg.turns, max: 2000 }); out.push(await encodeImage(r, 'image/png')); } return out; });
}
function save(kind) {
  const pages = S.pages.slice(), date = new Date().toISOString().slice(0, 10), ext = kind === 'png' ? 'png' : 'jpg', layout = { ...S.layout }, card = S.card && S.pages.length === 2;
  run(t('sc.saving'), async (progress) => {
    let res = [];
    for (let i = 0; i < pages.length; i++) { progress(i, pages.length + 1); const pg = pages[i], src = await decodeImage(pg.blob, 3200); res.push(await runScan('scan', src, { ...optsOf(pg, 2600), ...layout })); }
    if (card && res.length === 2) res = [stackTwo(res[0], res[1])];
    const out = []; for (const [i, r] of res.entries()) { const b = await encodeImage(r, kind === 'png' ? 'image/png' : 'image/jpeg', 0.85); out.push({ name: `scan-${i + 1}.${ext}`, bytes: new Uint8Array(await b.arrayBuffer()), type: kind === 'png' ? 'image/png' : 'image/jpeg', page: r.page, w: r.w, h: r.h }); }
    if (kind === 'search') {
      const { recognize } = await import('../convert/ocr.js'), { searchablePdf } = await import('../pdf/searchable.js'), ocr = await recognize(out.map((o) => new Blob([o.bytes], { type: o.type })), { detail: true, langs: getLanguage() === 'he' ? 'heb+eng' : 'eng+heb', onProgress: (i, m) => progress(i, m + 1) });
      return { bytes: await searchablePdf(out.map((o, i) => ({ ...o, words: ocr[i].words }))), name: `scan-${date}-searchable.pdf`, mime: 'application/pdf' };
    }
    progress(pages.length, pages.length + 1); buzz('ok');
    if (kind === 'pdf') return { bytes: await imagesToPdf(out), name: `scan-${date}.pdf`, mime: 'application/pdf' };
    if (out.length === 1) return { bytes: out[0].bytes, name: `scan-${date}.png`, mime: 'image/png' };
    const { zipSync } = await loadZip(), files = {}; out.forEach((o) => { files[o.name] = [o.bytes, { level: 0 }]; }); return { bytes: zipSync(files), name: `scan-${date}.zip`, mime: 'application/zip' };
  }, kind === 'pdf');
}
