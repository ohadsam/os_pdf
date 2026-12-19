// Two small page tools on a copy of the open file: "Numbers and watermark" (page numbers, header/footer, diagonal watermark) and "Smaller file" (re-saves pages as pictures at a lower quality).
import { h, baseName } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { cur } from '../doc.js';
import { openSheet } from './sheet.js';
import { run } from './viewer.js';
import { stampPdf, POSITIONS, NUMBER_FORMATS, STAMP_WORDS, numberText } from '../pdf/stamp.js';
import { pagesToBlobs } from '../pdf/engine.js';
import { stripMeta, cropPages, searchablePdf } from '../pdf/searchable.js';
import { recognize } from '../convert/ocr.js';
import { toast } from '../util.js';
import { splitPlan, buildFrom } from '../pdf/organize.js';
import { parseRange } from '../pdf/printplan.js';
import { loadPdfLib, loadZip } from '../pdf/vendor.js';
import { planReplace, allLines, replaceInPdf } from '../pdf/findreplace.js';
import { confirmSheet } from './sheet.js';
export const SHRINK = { light: { width: 1600, quality: 0.8 }, chat: { width: 1000, quality: 0.6 }, medium: { width: 1240, quality: 0.7 }, strong: { width: 900, quality: 0.5 } };
export function stampSheet() {
  openSheet((close) => {
    const on = h('input', { type: 'checkbox', id: 'st-num', checked: true }), pos = h('select', { id: 'st-pos' }, ...POSITIONS.map((p) => h('option', { value: p, selected: p === 'bc' || null }, t(`st.pos.${p}`)))), fmt = h('select', { id: 'st-fmt' }, ...NUMBER_FORMATS.map((f) => h('option', { value: f }, numberText(f, 3, 12, getLanguage())))), start = h('input', { type: 'number', id: 'st-start', value: '1', min: '1', max: '9999', inputmode: 'numeric' });
    const prefix = h('input', { type: 'text', id: 'st-prefix', maxlength: 12, placeholder: 'ABC-', dir: 'ltr' }), head = h('input', { type: 'text', id: 'st-head', maxlength: 80 }), foot = h('input', { type: 'text', id: 'st-foot', maxlength: 80 }), wm = h('input', { type: 'text', id: 'st-wm', maxlength: 30, placeholder: t('st.wmEx') });
    const f = (id, label, el) => h('label', { class: 'f', for: id }, label, el);
    return [h('h2', null, t('st.title')), h('p', { class: 'muted' }, t('st.lead')), h('label', { class: 'row', for: 'st-num' }, on, t('st.numbers')), f('st-pos', t('st.where'), pos), f('st-fmt', t('st.format'), fmt), f('st-prefix', t('st.prefix'), prefix), f('st-start', t('st.start'), start), f('st-head', t('st.header'), head), f('st-foot', t('st.footer'), foot), f('st-wm', t('st.watermark'), wm), h('div', { class: 'seg', role: 'group', 'aria-label': t('st.words') }, ...STAMP_WORDS.map((w) => h('button', { class: 'chip', type: 'button', onclick: () => { wm.value = t(`st.w.${w}`); } }, t(`st.w.${w}`)))),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => {
        const o = { numbers: on.checked ? { pos: pos.value, fmt: fmt.value, start: Math.max(1, Math.min(9999, Math.round(+start.value) || 1)), prefix: prefix.value } : null, header: head.value.trim(), footer: foot.value.trim(), watermark: wm.value.trim(), lang: getLanguage() };
        close(); run(t('st.making'), async () => ({ bytes: await stampPdf(cur.bytes, o), name: `${baseName(cur.name)}-stamped.pdf`, mime: 'application/pdf' }), true);
      } }, t('st.go')))];
  }, { label: t('st.title') });
}
export function shrinkSheet() {
  openSheet((close) => [h('h2', null, t('cp.title')), h('p', { class: 'muted' }, t('cp.lead')),
    h('div', { class: 'list' }, ...Object.keys(SHRINK).map((k) => h('button', { class: 'item', type: 'button', onclick: () => { close(); go(k); } }, h('span', { class: 'grow' }, h('b', null, t(`cp.${k}`)), h('br'), h('span', { class: 'muted' }, t(`cp.${k}.h`)))))),
    h('button', { class: 'item', type: 'button', onclick: () => { close(); targetSheet(); } }, h('span', { class: 'grow' }, h('b', null, t('cp.target')), h('br'), h('span', { class: 'muted' }, t('cp.target.h')))),
    h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel'))], { label: t('cp.title') });
  function go(level) {
    run(t('v.making'), async (p) => {
      const { flattenToPdf } = await import('../pdf/build.js'), pages = await pagesToBlobs(cur.pdf, { ...SHRINK[level], type: 'image/jpeg', onProgress: p }), out = await Promise.all(pages.map(async (x) => ({ bytes: new Uint8Array(await x.blob.arrayBuffer()), w: x.w, h: x.h }))), bytes = await flattenToPdf(out);
      if (bytes.length >= cur.bytes.length) throw new Error('already-small');
      return { bytes, name: `${baseName(cur.name)}-small.pdf`, mime: 'application/pdf' };
    }, true);
  }
}
/** New copy without author, title, software and dates. */
export const metaFlow = () => run(t('v.making'), async () => ({ bytes: await stripMeta(cur.bytes), name: `${baseName(cur.name)}-clean.pdf`, mime: 'application/pdf' }), true);
/** Trim the margins of every page (millimetres, as seen on screen). */
export function cropSheet() {
  openSheet((close) => {
    const f = (k) => { const i = h('input', { type: 'number', id: `cr-${k}`, min: 0, max: 200, step: 1, value: '0', inputmode: 'numeric' }); return [h('label', { class: 'f', for: `cr-${k}` }, t(`crop.${k}`), i), i]; };
    const fs = { top: f('top'), bottom: f('bottom'), left: f('left'), right: f('right') }, val = (k) => Math.max(0, Math.min(200, +fs[k][1].value || 0));
    const pv = h('canvas', { 'aria-hidden': 'true', class: 'crop-pv' }), shade = (c) => h('i', { class: `crop-sh ${c}`, 'aria-hidden': 'true' }), sh = { top: shade('t'), bottom: shade('b'), left: shade('l'), right: shade('r') }, wrap = h('div', { class: 'crop-wrap', role: 'img', 'aria-label': t('crop.preview') }, pv, ...Object.values(sh));
    const sz = cur.sizes[0], upd = () => { if (!sz) return; const k = 2.8346; sh.top.style.blockSize = `${Math.min(100, (val('top') * k / sz.h) * 100)}%`; sh.bottom.style.blockSize = `${Math.min(100, (val('bottom') * k / sz.h) * 100)}%`; sh.left.style.inlineSize = `${Math.min(100, (val('left') * k / sz.w) * 100)}%`; sh.right.style.inlineSize = `${Math.min(100, (val('right') * k / sz.w) * 100)}%`; };
    for (const k of Object.keys(fs)) fs[k][1].addEventListener('input', upd); import('../pdf/engine.js').then((m) => m.renderPage(cur.pdf, 1, pv, 220, 1)).then(upd).catch(() => { wrap.hidden = true; });
    return [h('h2', null, t('v.crop')), h('p', { class: 'muted' }, t('v.cropHint')), wrap, ...Object.values(fs).map((x) => x[0]),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { const mm = { top: val('top'), bottom: val('bottom'), left: val('left'), right: val('right') }; close(); run(t('v.making'), async () => ({ bytes: await cropPages(cur.bytes, mm), name: `${baseName(cur.name)}-trimmed.pdf`, mime: 'application/pdf' }), true); } }, t('crop.go')))];
  }, { label: t('v.crop') });
}
/** Picture pages + an invisible text layer from OCR, so the copy can be searched and copied from. */
export function searchableFlow() {
  run(t('ocr.preparing'), async (p) => {
    const n = Math.min(cur.sizes.length, 30); if (cur.sizes.length > n) toast(t('sc.full', { n }));
    const pages = await pagesToBlobs(cur.pdf, { width: 1800, only: Array.from({ length: n }, (_, k) => k + 1) }), ocr = await recognize(pages.map((x) => x.blob), { detail: true, langs: getLanguage() === 'he' ? 'heb+eng' : 'eng+heb', onProgress: (i, m) => p(i, m + 1) });
    const items = await Promise.all(pages.map(async (x, i) => ({ bytes: new Uint8Array(await x.blob.arrayBuffer()), type: 'image/jpeg', w: 1800, h: Math.round((1800 * x.h) / x.w), page: [x.w, x.h], words: ocr[i].words })));
    return { bytes: await searchablePdf(items), name: `${baseName(cur.name)}-searchable.pdf`, mime: 'application/pdf' };
  }, true);
}

/** "Smaller than N MB": tries the quality steps from gentle to strong and keeps the first result that fits (or the smallest one, with a note). */
const LADDER = [{ width: 1600, quality: 0.8 }, { width: 1240, quality: 0.7 }, { width: 1000, quality: 0.6 }, { width: 900, quality: 0.5 }, { width: 700, quality: 0.4 }, { width: 560, quality: 0.3 }];
function targetSheet() {
  openSheet((close) => {
    const mb = h('input', { type: 'number', id: 'tg-mb', min: 0.1, max: 50, step: 0.1, value: '1', inputmode: 'decimal', dir: 'ltr' });
    return [h('h2', null, t('cp.target')), h('p', { class: 'muted' }, t('cp.target.lead')), h('div', { class: 'seg' }, ...[[1], [2, 'tg.gov'], [5], [10, 'tg.mail'], [16, 'tg.wa']].map(([n, k]) => h('button', { class: 'chip', type: 'button', onclick: () => { mb.value = String(n); } }, k ? `${t(k)} · ${n} MB` : `${n} MB`))), h('label', { class: 'f', for: 'tg-mb' }, t('cp.target.mb'), mb),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { const limit = Math.round(Math.min(50, Math.max(0.1, +mb.value || 1)) * 1e6); close(); shrinkTo(limit); } }, t('cp.target.go')))];
  }, { label: t('cp.target') });
}
function shrinkTo(limit) {
  run(t('v.making'), async (p) => {
    const { flattenToPdf } = await import('../pdf/build.js'); let best = null;
    for (let i = 0; i < LADDER.length; i++) {
      const pages = await pagesToBlobs(cur.pdf, { ...LADDER[i], type: 'image/jpeg', onProgress: (k, m) => p(i * m + k, LADDER.length * m) }), bytes = await flattenToPdf(await Promise.all(pages.map(async (x) => ({ bytes: new Uint8Array(await x.blob.arrayBuffer()), w: x.w, h: x.h }))));
      if (!best || bytes.length < best.length) best = bytes; if (bytes.length <= limit) break;
    }
    if (best.length >= cur.bytes.length) throw new Error('already-small'); if (best.length > limit) toast(t('cp.target.no', { mb: (best.length / 1e6).toFixed(1) }));
    return { bytes: best, name: `${baseName(cur.name)}-small.pdf`, mime: 'application/pdf' };
  }, true);
}
/** Cut the file into several: every N pages, or by page ranges. The result is one .zip. */
export function splitSheet() {
  openSheet((close) => {
    const every = h('input', { type: 'number', id: 'sp-n', min: 1, max: 500, step: 1, value: '1', inputmode: 'numeric', dir: 'ltr' }), ranges = h('input', { type: 'text', id: 'sp-r', placeholder: '1-3, 4, 5-9', dir: 'ltr', autocomplete: 'off', maxlength: 200 });
    const go = (spec) => { const plan = splitPlan(cur.sizes.length, spec); if (!plan) { toast(t('sp.bad')); return; } close(); run(t('v.making'), async (p) => {
      const lib = await loadPdfLib(), { zipSync } = await loadZip(), files = {}; let k = 0;
      for (const pages of plan) { files[`${baseName(cur.name)}-${String(++k).padStart(2, '0')}.pdf`] = [await buildFrom(lib, [cur.bytes], pages.map((n) => ({ src: 0, n, rot: 0 }))), { level: 0 }]; p(k, plan.length); }
      return { bytes: zipSync(files), name: `${baseName(cur.name)}-parts.zip`, mime: 'application/zip' };
    }, true); };
    return [h('h2', null, t('sp.title')), h('p', { class: 'muted' }, t('sp.lead', { n: cur.sizes.length })), h('label', { class: 'f', for: 'sp-n' }, t('sp.every'), every), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => go({ every: every.value }) }, t('sp.goEvery')),
      h('label', { class: 'f', for: 'sp-r' }, t('sp.ranges'), ranges), h('p', { class: 'muted' }, t('sp.rangesHint')), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => go({ ranges: ranges.value }) }, t('sp.goRanges')),
      h('h3', null, t('sp.smart')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'sp-bm', onclick: async () => { const m = await import('./pdfextra.js'), r = await m.rangesAtBookmarks().catch(() => ''); if (!r) { toast(t('sp.noBm')); return; } go({ ranges: r }); } }, t('sp.byBm')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'sp-bl', onclick: async () => { const m = await import('./pdfextra.js'), r = await m.rangesAtBlanks().catch(() => ''); if (!r) { toast(t('sp.noBl')); return; } go({ ranges: r }); } }, t('sp.byBl')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel'))];
  }, { label: t('sp.title') });
}
/** Pages as pictures (PNG or JPEG), one file or a .zip. */
export function imagesSheet() {
  openSheet((close) => {
    let fmt = 'image/png'; const pages = h('input', { type: 'text', id: 'im-p', placeholder: t('im.all'), dir: 'ltr', autocomplete: 'off', maxlength: 200 }), chips = ['image/png', 'image/jpeg'].map((m) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(m === fmt), onclick: () => { fmt = m; chips.forEach((c, i) => c.setAttribute('aria-pressed', String(['image/png', 'image/jpeg'][i] === fmt))); } }, m === 'image/png' ? 'PNG' : 'JPEG'));
    return [h('h2', null, t('im.title')), h('p', { class: 'muted' }, t('im.lead')), h('div', { class: 'seg', role: 'group', 'aria-label': t('im.format') }, ...chips), h('label', { class: 'f', for: 'im-p' }, t('im.pages'), pages),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => {
        const list = parseRange(pages.value, cur.sizes.length); if (!list || !list.length) { toast(t('im.bad')); return; } if (list.length > 100) { toast(t('sc.full', { n: 100 })); return; } const type = fmt; close();
        run(t('v.making'), async (p) => {
          const ext = type === 'image/png' ? 'png' : 'jpg', out = await pagesToBlobs(cur.pdf, { width: 1800, type, quality: 0.92, only: list, onProgress: p }), base = baseName(cur.name);
          if (out.length === 1) return { bytes: new Uint8Array(await out[0].blob.arrayBuffer()), name: `${base}-page-${list[0]}.${ext}`, mime: type };
          const { zipSync } = await loadZip(), files = {}; for (let i = 0; i < out.length; i++) files[`${base}-page-${String(list[i]).padStart(3, '0')}.${ext}`] = [new Uint8Array(await out[i].blob.arrayBuffer()), { level: 0 }];
          return { bytes: zipSync(files), name: `${base}-pages.zip`, mime: 'application/zip' };
        }, true);
      } }, t('im.go')))];
  }, { label: t('im.title') });
}

/** Find and replace across the whole file (covers the old words with the new ones; the person chooses whether to remove the old text for good). */
export function replaceSheet() {
  openSheet((close) => {
    const a = h('input', { type: 'text', id: 'fr-find', maxlength: 120, autocomplete: 'off' }), b = h('input', { type: 'text', id: 'fr-repl', maxlength: 120, autocomplete: 'off' }), mc = h('input', { type: 'checkbox', id: 'fr-case' }), info = h('p', { class: 'muted', role: 'status' }, t('fr.wait'));
    let lines = null; allLines(cur.pdf).then((l) => { lines = l; upd(); }).catch(() => { lines = []; upd(); });
    const plan = () => (lines ? planReplace(lines, a.value, b.value, mc.checked) : []), upd = () => { info.textContent = !lines ? t('fr.wait') : !lines.length ? t('fr.none') : a.value ? t('fr.count', { n: plan().length }) : t('fr.hint'); go.disabled = !lines || !a.value || !plan().length; };
    const go = h('button', { class: 'btn btn-primary', type: 'button', disabled: true, onclick: async () => { const p = plan(); if (!p.length) return; const flat = await confirmSheet({ title: t('e.flatTitle'), text: t('e.flatText'), ok: t('e.flatYes'), cancel: t('e.flatNo') }); close();
      run(t('fr.making'), async () => ({ bytes: await replaceInPdf(cur.pdf, cur.bytes, p, flat, () => Math.random().toString(36).slice(2, 9)), name: `${baseName(cur.name)}-edited.pdf`, mime: 'application/pdf' }), true); } }, t('fr.go'));
    [a, b, mc].forEach((x) => x.addEventListener('input', upd));
    return [h('h2', null, t('fr.title')), h('p', { class: 'muted' }, t('fr.lead')), h('label', { class: 'f', for: 'fr-find' }, t('fr.find'), a), h('label', { class: 'f', for: 'fr-repl' }, t('fr.with'), b), h('label', { class: 'row', for: 'fr-case' }, mc, t('fr.case')), info,
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')), go)];
  }, { label: t('fr.title') });
}
