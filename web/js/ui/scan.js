// Document scanner screen (#/scan): live camera that outlines the page, capture (button or automatic), straighten + clean up, adjust the corners, many pages, save as PDF or PNG.
// Pictures stay on the device. The maths is in convert/docscan.js (run in a Worker through scanRunner.js); this file is only screens and glue.
import { h, setChildren, toast, announce } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { pickFiles, readFile } from '../doc.js';
import { run } from './viewer.js';
import { SCAN_MODES, trim, FULL } from '../convert/docscan.js';
import { runScan, cancelScans } from '../convert/scanRunner.js';
import { decodeImage, encodeImage } from '../convert/scanimg.js';
import { convertToPdf } from '../convert/toPdf.js';
import { loadZip } from '../pdf/vendor.js';
import { buzz } from '../haptic.js';
import { ocrFlow } from './ocr.js';
import { getScanAuto, setScanAuto } from '../store.js';
const MAX_PAGES = 40, MAX_TOTAL = 150e6, NS = 'http://www.w3.org/2000/svg', PREVIEW = 1100, NONE = { page: null, src: null };
/** Survives language switches and trips to other screens (memory only; nothing is stored on disk). */
const S = { pages: [], i: 0, view: 'cam', tab: 'result', mode: 'auto', busy: false };
let root = null, alive = false, stream = null, timer = null, cache = NONE;
const svg = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); return e; };
const overlay = (points) => { const poly = svg('polygon', { class: 'cam-poly', points }), ov = svg('svg', { class: 'cam-ov', viewBox: '0 0 1 1', preserveAspectRatio: 'none', 'aria-hidden': 'true' }); ov.append(poly); return { poly, ov }; };
const pts = (c) => c.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`).join(' ');
const bytesTotal = () => S.pages.reduce((s, p) => s + p.blob.size, 0);

export function scanPage(main) {
  alive = true; main.classList.add('wide'); root = h('section', { class: 'scan' }); setChildren(main, h('h1', { class: 'sr-only' }, t('sc.title')), root);
  if (S.pages.length && S.view === 'edit') edit(); else cam();
}
export function unmountScan() { alive = false; stopCam(); cancelScans(); S.busy = false; cache = NONE; root = null; }

// ---------- pages ----------
async function previewOf(p) { // result picture at preview size, from the (cached) decoded photo
  if (cache.page !== p) cache = { page: p, src: await decodeImage(p.blob, PREVIEW) };
  const r = await runScan('scan', cache.src, { corners: p.corners, mode: p.mode, turns: p.turns, max: PREVIEW }), old = p.prevUrl;
  p.prevUrl = URL.createObjectURL(await encodeImage(r, 'image/jpeg', 0.85)); if (old) URL.revokeObjectURL(old);
}
/** Adds a photo: find the page, straighten and clean it. Returns true when added. */
async function addBlob(blob) {
  if (S.pages.length >= MAX_PAGES) { toast(t('sc.full', { n: MAX_PAGES })); return false; }
  if (bytesTotal() + blob.size > MAX_TOTAL) { toast(t('err.tooBig')); return false; }
  S.busy = true;
  try {
    const src = await decodeImage(blob, PREVIEW), d = await runScan('detect', src), corners = d.found ? trim(d.corners, 0.012) : FULL();
    const p = { blob, corners, auto: corners.map((c) => ({ ...c })), turns: 0, mode: S.mode, vw: src.w, vh: src.h, viewUrl: URL.createObjectURL(await encodeImage(src, 'image/jpeg', 0.8)), prevUrl: '' };
    cache = { page: p, src }; await previewOf(p); S.pages.push(p); S.i = S.pages.length - 1; return true;
  } catch (e) { if (e.message !== 'cancelled') toast(t(e.message === 'too-big' ? 'err.tooBig' : 'err.broken')); return false; } finally { S.busy = false; }
}
async function addFiles(files) {
  let n = 0; for (const f of files) { try { const r = await readFile(f); if (await addBlob(new Blob([r.bytes], { type: /png$/i.test(r.name) ? 'image/png' : 'image/jpeg' }))) n++; } catch { toast(t('err.tooBig')); } }
  return n;
}

// ---------- live camera ----------
function stopCam() { if (timer) clearTimeout(timer); timer = null; if (stream) stream.getTracks().forEach((x) => x.stop()); stream = null; }
function cam() {
  S.view = 'cam'; stopCam();
  const video = h('video', { class: 'cam-video', autoplay: true, playsinline: true, 'aria-label': t('sc.live') }); video.muted = true;
  const { poly, ov } = overlay(''), frame = h('div', { class: 'cam-frame' }, video, ov), status = h('p', { class: 'cam-status', role: 'status' }, t('sc.search')), lead = h('p', { class: 'muted' }, t('sc.live'));
  const done = h('button', { class: 'btn btn-primary', type: 'button', onclick: edit }), shoot = h('button', { class: 'shoot', type: 'button', 'aria-label': t('sc.shoot'), onclick: () => capture() }, icon('camera'));
  const refresh = () => { done.hidden = !S.pages.length; setChildren(done, icon('check'), h('span', null, t('sc.done', { n: S.pages.length }))); }; refresh();
  const auto = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(getScanAuto()), onclick: () => { setScanAuto(!getScanAuto()); auto.setAttribute('aria-pressed', String(getScanAuto())); } }, t('sc.auto'));
  const gallery = h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => { if (await addFiles(await pickFiles({ accept: 'image/png,image/jpeg', multiple: true }))) edit(); } }, icon('image'), h('span', null, t('sc.gallery')));
  setChildren(root, h('div', { class: 'scan-top' }, lead, auto), frame, status, h('div', { class: 'cam-bar' }, gallery, shoot, done));
  async function capture() {
    if (S.busy || !stream || !video.videoWidth) return; const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)); c.width = c.height = 1; if (!blob) return;
    buzz('tap'); shoot.disabled = true; status.textContent = t('sc.working'); frame.classList.add('flash'); setTimeout(() => frame.classList.remove('flash'), 180);
    const ok = await addBlob(blob); if (!alive || S.view !== 'cam') return; shoot.disabled = false; refresh();
    status.textContent = ok ? t('sc.page', { n: S.pages.length, m: S.pages.length }) : t('sc.search'); if (ok) { buzz('ok'); announce(status.textContent); }
  }
  watch(video, frame, poly, status, capture).catch(() => {
    if (!alive || S.view !== 'cam') return; frame.hidden = status.hidden = shoot.hidden = true; lead.textContent = t('sc.noCam');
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
  const stage = S.tab === 'edges' ? edges(p, busy) : h('div', { class: 'scan-stage' }, h('img', { class: 'scan-img', src: p.prevUrl, alt: t('sc.page', { n: S.i + 1, m: S.pages.length }) }));
  const tool = (ic, key, fn, flip) => h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: fn }, icon(ic, flip ? 'flip-rtl' : ''), h('span', null, t(key)));
  const turn = (d) => () => busy(async () => { p.turns = (p.turns + d + 4) % 4; await previewOf(p); });
  const modes = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': t('sc.mode') }, ...SCAN_MODES.map((m) => h('button', { class: `chip${p.mode === m ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(p.mode === m), onclick: () => busy(async () => { p.mode = m; S.mode = m; await previewOf(p); }) }, t(`sc.mode.${m}`))));
  const strip = h('div', { class: 'strip', role: 'group', 'aria-label': t('sc.pages') }, ...S.pages.map((q, n) => h('button', { class: `thumb${n === S.i ? ' cur' : ''}`, type: 'button', 'aria-current': n === S.i ? 'true' : null, 'aria-label': t('sc.page', { n: n + 1, m: S.pages.length }), onclick: () => { S.i = n; edit(); } }, h('img', { src: q.prevUrl, alt: '' }))));
  const remove = () => { URL.revokeObjectURL(p.prevUrl); URL.revokeObjectURL(p.viewUrl); S.pages.splice(S.i, 1); S.i = Math.max(0, S.i - 1); cache = NONE; S.pages.length ? edit() : cam(); };
  const all = () => busy(async () => { for (const q of S.pages) { q.mode = p.mode; if (q !== p) await previewOf(q); } cache = NONE; });
  setChildren(root, h('div', { class: 'scan-top' }, h('b', null, t('sc.page', { n: S.i + 1, m: S.pages.length })), tabs), stage,
    h('div', { class: 'scan-tools' }, tool('update', 'sc.rotR', turn(1)), tool('update', 'sc.rotL', turn(-1), true), tool('trash', 'sc.del', remove), tool('plus', 'sc.add', cam)),
    h('p', { class: 'muted' }, t('sc.mode')), modes, S.pages.length > 1 && h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: all }, t('sc.allMode')),
    strip, h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => save('pdf') }, icon('save'), t('sc.savePdf')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => save('png') }, icon('image'), t('sc.savePng')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: text }, icon('text'), t('sc.saveText'))));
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
  const pages = S.pages.slice(), date = new Date().toISOString().slice(0, 10), ext = kind === 'png' ? 'png' : 'jpg';
  run(t('sc.saving'), async (progress) => {
    const out = [];
    for (let i = 0; i < pages.length; i++) {
      progress(i, pages.length + 1); const pg = pages[i], src = await decodeImage(pg.blob, 3200), r = await runScan('scan', src, { corners: pg.corners, mode: pg.mode, turns: pg.turns, max: 2600 });
      const b = await encodeImage(r, kind === 'png' ? 'image/png' : 'image/jpeg', 0.85); out.push({ name: `scan-${i + 1}.${ext}`, bytes: new Uint8Array(await b.arrayBuffer()) });
    }
    progress(pages.length, pages.length + 1); buzz('ok');
    if (kind === 'pdf') { const r = await convertToPdf(out); return { ...r, name: `scan-${date}.pdf`, mime: 'application/pdf' }; }
    if (out.length === 1) return { bytes: out[0].bytes, name: `scan-${date}.png`, mime: 'image/png' };
    const { zipSync } = await loadZip(), files = {}; out.forEach((o) => { files[o.name] = [o.bytes, { level: 0 }]; }); return { bytes: zipSync(files), name: `scan-${date}.zip`, mime: 'application/zip' };
  }, kind === 'pdf');
}
