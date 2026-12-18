// "Make something": photo collage / passport photos, address labels, writing practice, word search and a little picture book. Pages are drawn on a canvas (so Hebrew and English look right) and saved as a PDF to print. Nothing leaves the device.
import { h, toast } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { pickFiles, readFile, cur } from '../doc.js';
import { openSheet } from './sheet.js';
import { run } from './viewer.js';
import { checkImage } from '../convert/scan.js';
import { cellsOf, fitIn, pagesFor, A4, SHEETS, MM } from '../pdf/layouts.js';
import { makeWordSearch, wordsFromText } from '../pdf/wordsearch.js';
import { coloringPage } from '../pdf/coloring.js';
import { profileFrom } from '../templates.js';
const PXK = 200 / 72, PW = Math.round(A4.w * PXK), PH = Math.round(A4.h * PXK), HEB = /[֐-׿]/;
const pageCanvas = () => { const c = document.createElement('canvas'); c.width = PW; c.height = PH; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, PW, PH); g.fillStyle = '#111'; g.textBaseline = 'alphabetic'; return [c, g]; };
const bytesOf = async (c, type) => new Uint8Array(await (await new Promise((r) => c.toBlob(r, type, 0.9))).arrayBuffer());
async function pdfOfPages(pages, type = 'image/png') { const { imagesToPdf } = await import('../pdf/build.js'); const imgs = []; for (const c of pages) { imgs.push({ bytes: await bytesOf(c, type), type, page: [A4.w, A4.h] }); c.width = c.height = 1; } return imagesToPdf(imgs); }
const loadPics = async (files, max) => { const out = []; for (const f of files.slice(0, max)) { try { const r = await readFile(f); checkImage(r.bytes.subarray(0, 4194304)); out.push(await createImageBitmap(new Blob([r.bytes]))); } catch { /* skip an unreadable picture */ } } return out; };
const seg = (label, items, get, set) => h('div', { class: 'seg', role: 'group', 'aria-label': t(label) }, h('span', { class: 'muted' }, t(label)), ...items.map(([k, v]) => { const b = h('button', { class: 'btn btn-ghost', type: 'button', 'aria-pressed': String(get() === v), onclick: () => { set(v); b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); } }, t(k)); return b; }));
const makeBtn = (fn) => h('button', { class: 'btn btn-primary', type: 'button', id: 'mk-make', onclick: fn }, icon('image'), t('mk.make'));
const txtArea = (id, label, value, rows = 5) => { const a = h('textarea', { id, rows, maxlength: 1200, dir: 'auto', 'aria-label': t(label) }); a.value = value; return a; };
/** A name on a file made by these tools. */
const outName = (key) => `${t(key)}.pdf`;

// ---- photo collage / passport photos ---------------------------------------------------------
export async function collageFlow() {
  const files = await pickFiles({ accept: 'image/png,image/jpeg', multiple: true }); if (!files.length) return; const pics = await loadPics(files, 40); if (!pics.length) { toast(t('err.image')); return; }
  const o = { sheet: pics.length === 1 ? 'passport' : 'g4', cover: false };
  openSheet((close) => [h('h2', null, t('mk.collage')), h('p', { class: 'muted' }, t('mk.collageHint', { n: pics.length })),
    seg('mk.layout', [['mk.g2', 'g2'], ['mk.g4', 'g4'], ['mk.g6', 'g6'], ['mk.g9', 'g9'], ['mk.passport', 'passport']], () => o.sheet, (v) => { o.sheet = v; }),
    h('label', { class: 'row', for: 'mk-cover' }, h('input', { type: 'checkbox', id: 'mk-cover', onchange: (e) => { o.cover = e.target.checked; } }), t('mk.cover')), h('p', { class: 'muted' }, t('mk.passportHint')),
    h('div', { class: 'actions' }, makeBtn(() => { close(); run(t('mk.making'), async () => {
      const sh = SHEETS[o.sheet], cells = cellsOf(o.sheet), per = cells.length, items = sh.kind === 'repeat' ? Array(per).fill(pics[0]) : pics, pages = [];
      for (let p = 0; p * per < items.length; p++) { const [c, g] = pageCanvas();
        cells.forEach((cell, i) => { const im = items[p * per + i]; if (!im) return; const r = fitIn(cell, im.width, im.height, o.cover || sh.kind === 'repeat' ? 'cover' : 'contain'); g.save(); g.beginPath(); g.rect(cell.x * PXK, cell.y * PXK, cell.w * PXK, cell.h * PXK); g.clip(); g.drawImage(im, r.x * PXK, r.y * PXK, r.w * PXK, r.h * PXK); g.restore(); if (sh.kind === 'repeat') { g.strokeStyle = '#bbb'; g.lineWidth = 1; g.strokeRect(cell.x * PXK, cell.y * PXK, cell.w * PXK, cell.h * PXK); } });
        pages.push(c); }
      pics.forEach((b) => b.close?.()); return { bytes: await pdfOfPages(pages, 'image/jpeg'), name: outName('mk.collageName'), mime: 'application/pdf' };
    }, true); }), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('mk.collage') });
}

// ---- address labels ---------------------------------------------------------------------------
export function labelsFlow() {
  const p = profileFrom(), start = [p.name, p.address, p.phone].filter(Boolean).join('\n'), o = { sheet: 'l24', copies: 24 }, ta = txtArea('mk-text', 'mk.labelText', start);
  const copies = h('input', { type: 'number', id: 'mk-copies', min: 1, max: 200, value: 24, 'aria-label': t('mk.copies'), oninput: (e) => { o.copies = Math.min(200, Math.max(1, +e.target.value || 1)); } });
  openSheet((close) => [h('h2', null, t('mk.labels')), h('p', { class: 'muted' }, t('mk.labelsHint')), ta, seg('mk.sheet', [['mk.l24', 'l24'], ['mk.l21', 'l21'], ['mk.l14', 'l14']], () => o.sheet, (v) => { o.sheet = v; }),
    h('label', { class: 'f', for: 'mk-copies' }, t('mk.copies'), copies),
    h('div', { class: 'actions' }, makeBtn(() => { const blocks = ta.value.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean); if (!blocks.length) { toast(t('mk.empty')); return; } close(); run(t('mk.making'), async () => {
      const cells = cellsOf(o.sheet), labels = blocks.flatMap((b) => Array(o.copies).fill(b)).slice(0, 600), pages = [];
      for (let pg = 0; pg * cells.length < labels.length; pg++) { const [c, g] = pageCanvas();
        cells.forEach((cell, i) => { const text = labels[pg * cells.length + i]; if (!text) return; const lines = text.split('\n').slice(0, 6), rtl = HEB.test(text), pad = 8 * PXK, w = cell.w * PXK - 2 * pad, hh = cell.h * PXK - 2 * pad; let size = Math.min(48, hh / lines.length / 1.25); g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = rtl ? 'right' : 'left';
          for (; size > 14; size -= 2) { g.font = `${size}px sans-serif`; if (lines.every((l) => g.measureText(l).width <= w) && size * 1.25 * lines.length <= hh) break; }
          g.font = `${size}px sans-serif`; const top = cell.y * PXK + pad + (hh - size * 1.25 * lines.length) / 2; lines.forEach((l, k) => g.fillText(l, rtl ? cell.x * PXK + cell.w * PXK - pad : cell.x * PXK + pad, top + size * 1.0 + k * size * 1.25)); });
        pages.push(c); }
      return { bytes: await pdfOfPages(pages), name: outName('mk.labelsName'), mime: 'application/pdf' };
    }, true); }), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('mk.labels') });
  void MM; void pagesFor;
}

// ---- writing practice -------------------------------------------------------------------------
export function practiceFlow() {
  const o = { size: 110 }, ta = txtArea('mk-text', 'mk.practiceText', getLanguage() === 'he' ? 'אבא\nשלום' : 'Dana\nHello', 4);
  openSheet((close) => [h('h2', null, t('mk.practice')), h('p', { class: 'muted' }, t('mk.practiceHint')), ta, seg('mk.size', [['mk.small', 80], ['mk.medium', 110], ['mk.large', 150]], () => o.size, (v) => { o.size = v; }),
    h('div', { class: 'actions' }, makeBtn(() => { const words = ta.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12); if (!words.length) { toast(t('mk.empty')); return; } close(); run(t('mk.making'), async () => {
      const [c0, g0] = [null, null]; void c0; void g0; const rowH = o.size * 1.7, perPage = Math.max(1, Math.floor((PH - 240) / (rowH * 3))), pages = [];
      for (let i = 0; i < words.length; i += perPage) { const [c, g] = pageCanvas(); g.font = '34px sans-serif'; g.fillStyle = '#555'; g.textAlign = 'left'; g.direction = 'ltr'; g.fillText(t('mk.practiceTitle'), 120, 110);
        words.slice(i, i + perPage).forEach((w, k) => { const y0 = 200 + k * rowH * 3, rtl = HEB.test(w);
          for (let r = 0; r < 3; r++) { const base = y0 + r * rowH + o.size, x1 = 120, x2 = PW - 120; g.lineWidth = 2; g.setLineDash([]); g.strokeStyle = '#9ec5e8'; g.beginPath(); g.moveTo(x1, base); g.lineTo(x2, base); g.stroke(); g.setLineDash([10, 10]); g.strokeStyle = '#d6e6f5'; g.beginPath(); g.moveTo(x1, base - o.size * 0.55); g.lineTo(x2, base - o.size * 0.55); g.moveTo(x1, base - o.size * 1.0); g.lineTo(x2, base - o.size * 1.0); g.stroke();
            if (r < 2) { g.font = `${o.size}px sans-serif`; g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = rtl ? 'right' : 'left'; g.setLineDash(r === 0 ? [] : [7, 9]); g.lineWidth = 3; g.strokeStyle = r === 0 ? '#444' : '#999'; if (r === 0) { g.fillStyle = '#e6e6e6'; g.fillText(w, rtl ? x2 : x1, base); } g.strokeText(w, rtl ? x2 : x1, base); } } });
        g.setLineDash([]); pages.push(c); }
      return { bytes: await pdfOfPages(pages), name: outName('mk.practiceName'), mime: 'application/pdf' };
    }, true); }), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('mk.practice') });
}

// ---- word search ------------------------------------------------------------------------------
export async function wordSearchFlow() {
  const o = { size: 12, key: true }, ta = txtArea('mk-text', 'mk.words', getLanguage() === 'he' ? 'שלום\nבית\nספר\nחתול\nגינה\nשמש' : 'apple\nbanana\ncherry\nlemon\ngrape\npeach', 6), title = h('input', { type: 'text', id: 'mk-title', maxlength: 60, 'aria-label': t('mk.wsTitle'), value: t('mk.ws') });
  openSheet((close) => [h('h2', null, t('mk.ws')), h('p', { class: 'muted' }, t('mk.wsHint')), h('label', { class: 'f', for: 'mk-title' }, t('mk.wsTitle'), title), ta,
    cur.pdf && h('button', { class: 'btn btn-ghost', type: 'button', id: 'mk-fromfile', onclick: async () => { const { pageText } = await import('../pdf/engine.js'); let tx = ''; for (let n = 1; n <= Math.min(5, cur.pdf.numPages); n++) tx += `${await pageText(cur.pdf, n).catch(() => '')}\n`; const w = wordsFromText(tx, 12); if (w.length) ta.value = w.join('\n'); else toast(t('sm.none')); } }, icon('file'), t('mk.fromFile')),
    seg('mk.gridSize', [['mk.s10', 10], ['mk.s12', 12], ['mk.s15', 15]], () => o.size, (v) => { o.size = v; }),
    h('label', { class: 'row', for: 'mk-key' }, h('input', { type: 'checkbox', id: 'mk-key', checked: true, onchange: (e) => { o.key = e.target.checked; } }), t('mk.key')),
    h('div', { class: 'actions' }, makeBtn(() => { const words = ta.value.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean); if (words.length < 2) { toast(t('mk.empty')); return; } close(); run(t('mk.making'), async () => {
      const r = makeWordSearch(words, o.size, Math.floor(Math.random() * 1e9)), n = o.size, cell = Math.min(110, (PW - 240) / n), x0 = (PW - cell * n) / 2, y0 = 330, rtl = HEB.test(words.join(''));
      const draw = (key) => { const [c, g] = pageCanvas(); g.textAlign = 'center'; g.direction = 'ltr'; g.font = 'bold 64px sans-serif'; g.fillText(key ? `${title.value} - ${t('mk.keyWord')}` : title.value, PW / 2, 170);
        if (key) { g.strokeStyle = 'rgba(220,40,40,.45)'; g.lineWidth = cell * 0.7; g.lineCap = 'round'; for (const p of r.placed) { g.beginPath(); g.moveTo(x0 + (p.c + 0.5) * cell, y0 + (p.r + 0.5) * cell); g.lineTo(x0 + (p.c + p.dc * (p.word.length - 1) + 0.5) * cell, y0 + (p.r + p.dr * (p.word.length - 1) + 0.5) * cell); g.stroke(); } }
        g.fillStyle = '#111'; g.font = `bold ${Math.round(cell * 0.62)}px sans-serif`; g.textBaseline = 'middle'; r.grid.forEach((row, ri) => row.forEach((ch, ci) => g.fillText(ch, x0 + (ci + 0.5) * cell, y0 + (ri + 0.5) * cell + 3))); g.textBaseline = 'alphabetic';
        g.strokeStyle = '#333'; g.lineWidth = 3; g.strokeRect(x0, y0, cell * n, cell * n);
        const list = r.placed.map((p) => p.word), colW = (PW - 240) / 3, yy = y0 + cell * n + 120; g.font = '44px sans-serif'; g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = rtl ? 'right' : 'left'; list.forEach((w, i) => g.fillText(w, rtl ? PW - 120 - (i % 3) * colW : 120 + (i % 3) * colW, yy + Math.floor(i / 3) * 70)); return c; };
      const pages = [draw(false)]; if (o.key) pages.push(draw(true));
      if (r.skipped.length) toast(t('mk.skipped', { n: r.skipped.length }));
      return { bytes: await pdfOfPages(pages), name: outName('mk.wsName'), mime: 'application/pdf' };
    }, true); }), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('mk.ws') });
}

// ---- picture book -----------------------------------------------------------------------------
export async function bookFlow() {
  const files = await pickFiles({ accept: 'image/png,image/jpeg', multiple: true }); if (!files.length) return; const pics = await loadPics(files, 20); if (!pics.length) { toast(t('err.image')); return; }
  const o = { color: true }, title = h('input', { type: 'text', id: 'mk-title', maxlength: 60, 'aria-label': t('mk.bookTitle'), value: t('mk.bookName') }), caps = pics.map((_, i) => h('input', { type: 'text', id: `mk-cap-${i}`, maxlength: 80, dir: 'auto', 'aria-label': `${t('mk.caption')} ${i + 1}`, placeholder: t('mk.caption') }));
  openSheet((close) => [h('h2', null, t('mk.book')), h('p', { class: 'muted' }, t('mk.bookHint', { n: pics.length })), h('label', { class: 'f', for: 'mk-title' }, t('mk.bookTitle'), title),
    h('div', { class: 'list ss-list' }, ...pics.map((_, i) => h('label', { class: 'item ss-row', for: `mk-cap-${i}` }, h('b', null, `${i + 1}`), caps[i]))),
    h('label', { class: 'row', for: 'mk-color' }, h('input', { type: 'checkbox', id: 'mk-color', checked: true, onchange: (e) => { o.color = e.target.checked; } }), t('mk.bookColor')),
    h('div', { class: 'actions' }, makeBtn(() => { close(); run(t('mk.making'), async () => {
      const pages = []; { const [c, g] = pageCanvas(); g.textAlign = 'center'; g.direction = HEB.test(title.value) ? 'rtl' : 'ltr'; g.font = 'bold 120px sans-serif'; const words = title.value.split(' '); let line = '', y = PH * 0.38; const rows = []; for (const w of words) { if (g.measureText(`${line} ${w}`).width > PW - 300 && line) { rows.push(line); line = w; } else line = line ? `${line} ${w}` : w; } rows.push(line); rows.forEach((l, i) => g.fillText(l, PW / 2, y + i * 150)); g.fillStyle = '#c42f21'; g.fillRect(PW / 2 - 160, y + rows.length * 150 + 20, 320, 12); pages.push(c); }
      for (let i = 0; i < pics.length; i++) { const im = pics[i], box = { x: 110, y: 110, w: PW - 220, h: PH * 0.68 }, r = fitIn(box, im.width, im.height); const [c, g] = pageCanvas(); g.drawImage(im, r.x, r.y, r.w, r.h); const cap = caps[i].value.trim(); if (cap) { g.textAlign = 'center'; g.direction = HEB.test(cap) ? 'rtl' : 'ltr'; g.font = '84px sans-serif'; g.fillText(cap, PW / 2, PH * 0.68 + 330, PW - 240); } pages.push(c);
        if (o.color) { const [c2, g2] = pageCanvas(), k = Math.min(1, 1500 / Math.max(r.w, r.h)), sw = Math.max(1, Math.round(r.w * k)), sh = Math.max(1, Math.round(r.h * k)), tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh; const tg = tmp.getContext('2d'); tg.fillStyle = '#fff'; tg.fillRect(0, 0, sw, sh); tg.drawImage(im, 0, 0, sw, sh); const out = coloringPage(tg.getImageData(0, 0, sw, sh).data, sw, sh, { detail: 0.5, thick: 1, smooth: 2 }); tg.putImageData(new ImageData(out, sw, sh), 0, 0); g2.drawImage(tmp, r.x, r.y, r.w, r.h); if (cap) { g2.textAlign = 'center'; g2.font = '60px sans-serif'; g2.fillStyle = '#888'; g2.direction = HEB.test(cap) ? 'rtl' : 'ltr'; g2.fillText(cap, PW / 2, PH * 0.68 + 300, PW - 240); } pages.push(c2); } }
      pics.forEach((b) => b.close?.()); return { bytes: await pdfOfPages(pages, 'image/jpeg'), name: `${title.value.trim().slice(0, 40) || t('mk.bookName')}.pdf`, mime: 'application/pdf' };
    }, true); }), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('mk.book') });
}

/** The hub: one list of everything here. */
export function makeHub() {
  const r = (ic, key, fn) => h('button', { class: 'item', type: 'button', id: `mk-${key}`, onclick: () => { fn(); } }, icon(ic), h('span', { class: 'grow' }, h('b', null, t(`mk.${key}`)), h('br'), h('span', { class: 'muted' }, t(`mk.${key}H`))));
  openSheet((close) => [h('h2', null, t('mk.title')), h('p', { class: 'muted' }, t('mk.lead')), h('div', { class: 'list' },
    r('image', 'book', () => { close(); bookFlow(); }), r('copy', 'collage', () => { close(); collageFlow(); }), r('edit', 'practice', () => { close(); practiceFlow(); }), r('search', 'ws', () => { close(); wordSearchFlow(); }), r('mail', 'labels', () => { close(); labelsFlow(); }),
    r('note', 'receipts', async () => { close(); (await import('./receipts.js')).receiptsSheet(); }), r('scan', 'qr', async () => { close(); (await import('./qrpage.js')).qrOnPageFlow(); })),
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('mk.title') });
}
