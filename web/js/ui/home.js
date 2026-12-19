// Home: one big primary action (open a PDF), a drop zone for big screens, and tiles for convert / templates / guide. Plus the "new version" banner.
import { h, setChildren, toast, fmtSize, shortName } from '../util.js';
import { unlock } from '../lock.js';
import { pendingScan, discardScan } from './scan.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { pickFiles, readFile, openDoc, cur, priv } from '../doc.js';
import { go } from '../router.js';
import { detectKind, convertToPdf } from '../convert/toPdf.js';
import { openSheet } from './sheet.js';
import { updateBanner } from './updateUi.js';
import { run } from './viewer.js';
import { quickBlock } from './quick.js';
import { getMeta, setMeta, view, matchPages, TAGS } from '../recentmeta.js';
import { getSafeOpen, getRecent, getRecentDays, getSimple } from '../store.js';
import { recentList, recentLoad, recentClear } from '../recent.js';
import { art, brandArt } from './art.js';
import { orderTiles, tileUse, countTile, hiddenTiles, setHiddenTiles, resetTiles } from '../tiles.js';
const ERR = { 'not-pdf': 'err.notPdf', 'too-big': 'err.tooBig', broken: 'err.broken', password: 'err.password' };
/** Opens a File/{name,bytes}: a PDF opens in the viewer, any other supported type is offered for conversion. */
export async function openAny(file) {
  try {
    const f = file instanceof File ? await readFile(file) : file, kind = detectKind(f.name, f.bytes);
    if (kind === 'pdf') { await openDoc(f.name, f.bytes, askPassword); if (getSafeOpen()) { try { const { safeCopy } = await import('../convert/fromPdf.js'), s = await safeCopy(cur.pdf, f.name); await openDoc(s.name, s.bytes, askPassword); toast(t('set.safeOpened')); } catch { toast(t('set.safeFailed')); } } go('/view'); return; }
    if (kind === 'md') { const { setDraft } = await import('./compose.js'); setDraft({ name: f.name.replace(/\.[^.]+$/, ''), text: new TextDecoder().decode(f.bytes).replace(/^\ufeff/, ''), images: {} }); go('/write'); return; }
    if (!kind) { toast(t('err.unsupported')); return; }
    await run(t('c.converting'), async () => { const r = await convertToPdf([f]); return { ...r, mime: 'application/pdf' }; }, true);
  } catch (e) { if (e.message === 'broken' && file) { const f = file instanceof File ? await readFile(file).catch(() => null) : file; if (f && detectKind(f.name, f.bytes) === 'pdf') { const { confirmSheet } = await import('./sheet.js'); if (await confirmSheet({ title: t('rp.q'), text: t('rp.qText'), ok: t('rp.try'), cancel: t('cancel') })) { const { repairFlow } = await import('./goals.js'); await repairFlow(f); } return; } } toast(t(ERR[e.message] || 'err.broken')); }
}
export function askPassword(retry) {
  return new Promise((res) => { let done = false; const fin = (v, close) => { if (!done) { done = true; close(); res(v); } };
    const s = openSheet((close) => { const inp = h('input', { type: 'password', id: 'pw', autofocus: true, autocomplete: 'off' }); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') fin(inp.value, close); });
      return [art('locked-file', 'art-sm'), h('h2', null, t('pw.title')), retry && h('p', { class: 'note warn' }, t('pw.wrong')), h('label', { class: 'f', for: 'pw' }, t('pw.label'), inp), h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => fin(null, close) }, t('cancel')), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => fin(inp.value, close) }, t('ok')))]; }, { label: t('pw.title') });
    new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); if (!done) { done = true; res(null); } } }).observe(document.body, { childList: true, subtree: true });
  });
}
export async function mergeFiles() {
  const fs = await pickFiles({ accept: '.pdf,application/pdf', multiple: true }); if (!fs.length) return;
  try { const f = await readFile(fs[0]); await openDoc(f.name, f.bytes, askPassword); cur.merge = fs.slice(1); go('/organize'); } catch (e) { toast(t(ERR[e.message] || 'err.broken')); }
}
/** "Sign and send": choose a PDF, tap where to sign, then save and send - the editor does the rest. */
export async function signAndSend() {
  const [f] = await pickFiles({ accept: '.pdf,application/pdf' }); if (!f) return;
  try { const r = await readFile(f); await openDoc(r.name, r.bytes, askPassword); cur.signFlow = true; go('/edit'); } catch (e) { toast(t(ERR[e.message] || 'err.broken')); }
}
/** Pictures to PDF / Polish a document: the scanner screen does the work. */
async function flow(kind) { const { importFlow } = await import('./scan.js'); if (await importFlow(kind)) go('/scan'); }
/** Dropped files: several pictures become one PDF (scanner screen), several PDFs open the first and queue the rest for merging, anything else opens the first. */
export async function dropFiles(files) {
  if (!files.length) return; const isImg = (f) => /^image\//.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name), isPdf = (f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);
  if (files.length > 1 && files.every(isImg)) { const { importFiles } = await import('./scan.js'); if (await importFiles('pics', files)) go('/scan'); return; }
  if (files.length > 1 && files.every(isPdf)) { try { const f = await readFile(files[0]); await openDoc(f.name, f.bytes, askPassword); cur.merge = files.slice(1); go('/organize'); } catch (e) { toast(t(ERR[e.message] || 'err.broken')); } return; }
  await openAny(files[0]);
}
/** An unfinished scan (kept in memory only): continue it or drop it. */
function pendingBlock() {
  const n = pendingScan(); if (!n) return null; const box = h('div', { class: 'card pending', role: 'status' });
  setChildren(box, h('h2', null, t('sc.pending', { n })), h('p', { class: 'muted' }, t('sc.pendingHint')), h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => go('/scan') }, icon('scan'), t('sc.continue')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { discardScan(); box.remove(); } }, t('sc.discard'))));
  return box;
}
/** Pin a file to the top and/or give it a colour tag. */
function tagSheet(e, meta, repaint) {
  openSheet((close) => { const m = meta[e.id] || {}; return [h('h2', { dir: 'auto' }, e.name), h('div', { class: 'list' }, h('button', { class: 'item', type: 'button', onclick: () => { setMeta(e.id, { pin: !m.pin }); close(); repaint(); } }, icon('star'), h('span', { class: 'grow' }, t(m.pin ? 'rt.unpin' : 'rt.pin')))),
    h('p', { class: 'muted' }, t('rt.tag')), h('div', { class: 'seg', role: 'group', 'aria-label': t('rt.tag') }, ...TAGS.map((k) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(m.tag === k), onclick: () => { setMeta(e.id, { tag: m.tag === k ? '' : k }); close(); repaint(); } }, t(`rt.${k}`)))),
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))]; }, { label: t('rt.manage') });
}
/** Looks for a word in the recent files (first pages of each), one by one, on the device. */
function insideSheet(files, openIt) {
  const q = h('input', { type: 'search', id: 'rt-q', 'aria-label': t('rt.inside'), placeholder: t('rt.insidePh'), autocomplete: 'off', maxlength: 60 }), out = h('div', { class: 'list' }), bar = h('i'), prog = h('div', { class: 'progress', role: 'progressbar', 'aria-label': t('rt.inside'), hidden: true }, bar), info = h('p', { class: 'muted', role: 'status' }); let run = 0;
  const go1 = async () => {
    const text = q.value.trim(); if (text.length < 2) { info.textContent = t('rt.short'); return; } const id = ++run; setChildren(out); prog.hidden = false; let found = 0;
    for (let i = 0; i < files.length && id === run; i++) {
      bar.style.inlineSize = `${Math.round((i / files.length) * 100)}%`; info.textContent = t('rt.looking', { name: files[i].name });
      try { const r = await recentLoad(files[i].id); if (!r) continue; const { openPdf, pageText } = await import('../pdf/engine.js'), pdf = await openPdf(r.bytes, async () => null), pages = []; for (let n = 1; n <= Math.min(pdf.numPages, 40); n++) pages.push(await pageText(pdf, n).catch(() => '')); pdf.destroy?.();
        for (const m of matchPages(pages, text)) { found++; out.append(h('button', { class: 'item', type: 'button', onclick: async () => { const e = files[i]; await openIt(e, m.page); } }, icon('file'), h('span', { class: 'grow' }, h('b', { dir: 'auto' }, files[i].name), h('div', { class: 'muted', dir: 'auto' }, `${t('rec.page', { n: m.page })}: ${m.snip}`)))); }
      } catch { /* a file that cannot be read is skipped */ }
    }
    if (id === run) { prog.hidden = true; info.textContent = found ? t('rt.found', { n: found }) : t('rt.none'); }
  };
  openSheet((close) => [h('h2', null, t('rt.inside')), h('p', { class: 'muted' }, t('rt.insideHint')), q, h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: go1 }, icon('search'), t('rt.go')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { run++; close(); } }, t('close'))), prog, info, out], { label: t('rt.inside') });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') go1(); });
}
/** The "recently opened" list (only when the person keeps it on and there are files). */
function recentBlock() {
  const box = h('div', { class: 'card', hidden: true }); if (!getRecent()) return box;
  recentList(getRecentDays()).then((l) => {
    if (!l.length) return; box.hidden = false;
    const meta = getMeta(); let tag = '';
    const openIt = async (e, pg = 0) => { if (!(await unlock())) return; const r = await recentLoad(e.id); if (!r) { toast(t('rec.gone')); return; } try { await openDoc(r.name, r.bytes, askPassword); cur.jump = (pg || r.page) > 1 ? (pg || r.page) : 0; go('/view'); } catch (x) { toast(t(ERR[x.message] || 'err.broken')); } };
    const label = (e) => h('span', { class: 'grow' }, h('b', null, meta[e.id]?.pin && '📌 ', e.name), h('br'), h('span', { class: 'muted' }, `${fmtSize(e.size)}${e.page > 1 ? ` · ${t('rec.page', { n: e.page })}` : ''}${meta[e.id]?.tag ? ` · ${t(`rt.${meta[e.id].tag}`)}` : ''}`));
    const row = (e) => h('div', { class: 'rec-row', 'data-name': e.name.toLowerCase() }, h('button', { class: 'item', type: 'button', onclick: () => openIt(e) }, icon('file'), label(e)), h('button', { class: 'iconbtn', type: 'button', 'aria-label': `${t('rt.manage')}: ${e.name}`, title: t('rt.manage'), onclick: () => tagSheet(e, meta, paint) }, icon('more')));
    const list = h('div', { class: 'list' }), chips = h('div', { class: 'seg', role: 'group', 'aria-label': t('rt.filter') });
    const paint = () => { Object.assign(meta, getMeta()); for (const k of Object.keys(meta)) if (!l.some((e) => e.id === k)) delete meta[k]; setChildren(list, ...view(l, meta, tag).map(row)); setChildren(chips, ...['', ...TAGS].map((k) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(tag === k), onclick: () => { tag = k; paint(); } }, k ? t(`rt.${k}`) : t('rt.all')))); chips.hidden = !l.some((e) => meta[e.id]?.tag); };
    paint();
    const find = l.length > 5 && h('input', { type: 'search', class: 'rec-find', 'aria-label': t('rec.find'), placeholder: t('rec.find'), autocomplete: 'off', oninput: (e) => { const q = e.target.value.trim().toLowerCase(); for (const b of list.children) b.hidden = !!q && !b.dataset.name.includes(q); } });
    const inside = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => insideSheet(l, openIt) }, icon('search'), t('rt.inside'));
    setChildren(box, h('h2', null, t('rec.title')), find, chips, list, inside, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => { await recentClear(); box.hidden = true; } }, t('rec.clear')));
  });
  return box;
}
/** The home tiles in the person's order, with a small "customise" sheet (hide / show / reset). */
function tilesBlock(tile) {
  const ALL = [['goals', 'sparkle', 'gl.title', 'gl.tile', async () => (await import('./goals.js')).goalsSheet()], ['write', 'fEdit', 'home.write', 'home.writeHint', () => go('/write')], ['convert', 'fConv', 'home.convert', 'home.convertHint', () => go('/convert')], ['merge', 'copy', 'home.merge', 'home.mergeHint', mergeFiles], ['scan', 'scan', 'home.scan', 'home.scanHint', () => go('/scan')], ['pics', 'fPic', 'home.pics', 'home.picsHint', () => flow('pics')], ['polish', 'sparkle', 'home.polish', 'home.polishHint', () => flow('polish')], ['sign', 'fSign', 'home.sign', 'home.signHint', signAndSend], ['templates', 'fTpl', 'home.templates', 'home.templatesHint', () => go('/templates')], ['make', 'sparkle', 'mk.title', 'mk.lead', async () => (await import('./make.js')).makeHub()], ['guide', 'book', 'home.guide', 'home.guideHint', () => go('/guide')]];
  const box = h('div'), grid = h('div', { class: 'tiles' });
  const paint = () => { const hide = hiddenTiles(), ids = orderTiles(ALL.map((x) => x[0]), tileUse(), hide); setChildren(grid, ...ids.map((id) => { const [, ic, ti, hi, fn] = ALL.find((x) => x[0] === id); return tile(ic, t(ti), t(hi), () => { countTile(id); fn(); }); })); };
  paint();
  const edit = () => openSheet((close) => [h('h2', null, t('tl.title')), h('p', { class: 'muted' }, t('tl.hint')), h('div', { class: 'list' }, ...ALL.map(([id, ic, ti]) => h('label', { class: 'item', for: `tl-${id}` }, icon(ic), h('span', { class: 'grow' }, h('b', null, t(ti))), h('input', { type: 'checkbox', id: `tl-${id}`, checked: !hiddenTiles().includes(id) || null, 'aria-label': t(ti), onchange: (e) => { const hid = hiddenTiles().filter((x) => x !== id); if (!e.target.checked) hid.push(id); setHiddenTiles(hid); paint(); } })))),
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { resetTiles(); paint(); close(); } }, t('tl.reset')), h('button', { class: 'btn btn-primary', type: 'button', onclick: close }, t('close')))], { label: t('tl.title') });
  box.append(grid, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', id: 'tl-edit', onclick: edit }, icon('settings'), t('tl.title')));
  return box;
}
export function homePage(main, update) {
  const openPrivately = async () => { priv.next = true; try { await choose(); } finally { priv.next = false; } };
  const choose = async () => { const [f] = await pickFiles({ accept: '.pdf,application/pdf,.docx,.doc,.png,.jpg,.jpeg,.csv,.xlsx,.xls,.txt,.md,.markdown,.html,.htm,.pptx,.ppt' }); if (f) await openAny(f); };
  const drop = h('div', { class: 'drop', role: 'group', 'aria-label': t('home.drop') }, art('empty-home', 'art-sm'), h('p', { class: 'muted' }, t('home.drop')));
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); }); drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); dropFiles([...(e.dataTransfer?.files || [])]); });
  const tile = (ic, title, hint, fn) => h('button', { class: 'tile', type: 'button', onclick: fn }, icon(ic), h('b', null, title), h('span', null, hint));
  if (getSimple()) { // simple mode: four big buttons and nothing else
    const big = (ic, label, fn) => h('button', { class: 'btn btn-primary big', type: 'button', onclick: fn }, icon(ic), label);
    setChildren(main, h('section', { class: 'page simple' }, update && updateBanner(update), h('h1', null, t('home.title')), cur.pdf && h('button', { class: 'btn btn-ghost big', type: 'button', onclick: () => go('/view') }, icon('fView'), t('home.continue', { name: shortName(cur.name) })),
      h('div', { class: 'bigs' }, big('open', t('home.open'), choose), big('scan', t('home.scan'), () => go('/scan')), big('fSign', t('home.sign'), signAndSend), big('sparkle', t('gl.title'), async () => (await import('./goals.js')).goalsSheet())), pendingBlock(), h('p', { class: 'muted' }, icon('lock'), ' ', t('home.privacy')))); return;
  }
  setChildren(main, h('section', { class: 'page' }, update && updateBanner(update),
    h('div', { class: 'hero' }, brandArt('hero', 'home-hero', 'hero-art'), h('h1', null, t('home.title')), h('p', { class: 'lead' }, t('home.lead')), h('div', { class: 'hero-actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: choose }, icon('open'), t('home.open')), h('button', { class: 'btn btn-primary', type: 'button', onclick: openPrivately }, icon('lock'), t('home.private')), h('button', { class: 'btn btn-primary scan-cta', type: 'button', onclick: () => go('/scan') }, icon('scan'), t('home.scan'))),
      cur.pdf && h('button', { class: 'btn btn-primary', type: 'button', onclick: () => go('/view') }, icon('fView'), t('home.continue', { name: shortName(cur.name) }))),
    pendingBlock(),
    quickBlock(),
    tilesBlock(tile),
    recentBlock(), matchMedia('(pointer:fine)').matches && drop, h('p', { class: 'muted' }, icon('lock'), ' ', t('home.privacy'))));
}
