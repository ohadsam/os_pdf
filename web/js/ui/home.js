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
import { getSafeOpen, getRecent, getRecentDays, getSimple } from '../store.js';
import { recentList, recentLoad, recentClear } from '../recent.js';
import { art, brandArt } from './art.js';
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
/** The "recently opened" list (only when the person keeps it on and there are files). */
function recentBlock() {
  const box = h('div', { class: 'card', hidden: true }); if (!getRecent()) return box;
  recentList(getRecentDays()).then((l) => {
    if (!l.length) return; box.hidden = false;
    const row = (e) => h('button', { class: 'item', type: 'button', 'data-name': e.name.toLowerCase(), onclick: async () => { if (!(await unlock())) return; const r = await recentLoad(e.id); if (!r) { toast(t('rec.gone')); return; } try { await openDoc(r.name, r.bytes, askPassword); cur.jump = r.page > 1 ? r.page : 0; go('/view'); } catch (x) { toast(t(ERR[x.message] || 'err.broken')); } } }, icon('file'), h('span', { class: 'grow' }, h('b', null, e.name), h('br'), h('span', { class: 'muted' }, `${fmtSize(e.size)}${e.page > 1 ? ` · ${t('rec.page', { n: e.page })}` : ''}`)));
    const list = h('div', { class: 'list' }, ...l.map(row)), find = l.length > 5 && h('input', { type: 'search', class: 'rec-find', 'aria-label': t('rec.find'), placeholder: t('rec.find'), autocomplete: 'off', oninput: (e) => { const q = e.target.value.trim().toLowerCase(); for (const b of list.children) b.hidden = !!q && !b.dataset.name.includes(q); } });
    setChildren(box, h('h2', null, t('rec.title')), find, list, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => { await recentClear(); box.hidden = true; } }, t('rec.clear')));
  });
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
    h('div', { class: 'tiles' }, tile('sparkle', t('gl.title'), t('gl.tile'), async () => (await import('./goals.js')).goalsSheet()), tile('fEdit', t('home.write'), t('home.writeHint'), () => go('/write')), tile('fConv', t('home.convert'), t('home.convertHint'), () => go('/convert')), tile('copy', t('home.merge'), t('home.mergeHint'), mergeFiles), tile('scan', t('home.scan'), t('home.scanHint'), () => go('/scan')), tile('fPic', t('home.pics'), t('home.picsHint'), () => flow('pics')), tile('sparkle', t('home.polish'), t('home.polishHint'), () => flow('polish')), tile('fSign', t('home.sign'), t('home.signHint'), signAndSend), tile('fTpl', t('home.templates'), t('home.templatesHint'), () => go('/templates')), tile('book', t('home.guide'), t('home.guideHint'), () => go('/guide'))),
    recentBlock(), matchMedia('(pointer:fine)').matches && drop, h('p', { class: 'muted' }, icon('lock'), ' ', t('home.privacy'))));
}
