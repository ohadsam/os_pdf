// "What do you want to do?": big plain-language goals that open the right tool, plus the helpers behind them - clean up blank/duplicate pages,
// repair a damaged file, make an unprotected copy, and run one action on many files (result: one ZIP). Everything stays on the device.
import { h, toast, baseName } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { cur, pickFiles, readFile, openDoc } from '../doc.js';
import { go } from '../router.js';
import { openSheet } from './sheet.js';
import { run } from './viewer.js';
import { resultSheet } from './shareSheet.js';
import { askPassword, mergeFiles, signAndSend } from './home.js';
import { loadPdfLib, loadZip } from '../pdf/vendor.js';
import { buildFrom } from '../pdf/organize.js';
import { pageSignatures, analyze } from '../pdf/cleanup.js';
import { repairPdf, withTrailer } from '../pdf/repair.js';
import { stripMeta } from '../pdf/searchable.js';
import { stampPdf } from '../pdf/stamp.js';
const PDF = '.pdf,application/pdf';
/** Choose one PDF, open it, then run [then]. */
async function withFile(then) { const [f] = await pickFiles({ accept: PDF }); if (!f) return; try { const r = await readFile(f); await openDoc(r.name, r.bytes, askPassword); await then(); } catch { toast(t('err.broken')); } }
export function goalsSheet() {
  openSheet((close) => {
    const g = (ic, title, hint, fn) => h('button', { class: 'item', type: 'button', onclick: async () => { close(); await fn(); } }, icon(ic), h('span', { class: 'grow' }, h('b', null, title), h('br'), h('span', { class: 'muted' }, hint)));
    const pt = async (name) => (await import('./pagetools.js'))[name]();
    return [h('h2', null, t('gl.title')), h('p', { class: 'muted' }, t('gl.lead')), h('div', { class: 'list' },
      g('download', t('gl.shrink'), t('gl.shrinkH'), () => withFile(() => pt('shrinkSheet'))), g('sign', t('gl.sign'), t('gl.signH'), signAndSend), g('copy', t('gl.merge'), t('gl.mergeH'), mergeFiles),
      g('pages', t('gl.split'), t('gl.splitH'), () => withFile(() => pt('splitSheet'))), g('fConv', t('gl.convert'), t('gl.convertH'), () => go('/convert')), g('stamp', t('gl.number'), t('gl.numberH'), () => withFile(() => pt('stampSheet'))),
      g('eraser', t('gl.clean'), t('gl.cleanH'), () => withFile(cleanSheet)), g('fEdit', t('gl.replace'), t('gl.replaceH'), () => withFile(() => pt('replaceSheet'))), g('copy', t('gl.batch'), t('gl.batchH'), batchSheet), g('shield', t('gl.repair'), t('gl.repairH'), repairPick)),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close'))];
  }, { label: t('gl.title') });
}
/** Blank and repeated pages of the open file: show what was found, remove on request. */
export function cleanSheet() {
  const info = h('p', { class: 'muted', role: 'status' }, t('cl.wait')), bar = h('i'), prog = h('div', { class: 'progress', role: 'progressbar', 'aria-label': t('cl.wait') }, bar); let found = [];
  const go2 = h('button', { class: 'btn btn-primary', type: 'button', disabled: true }, t('cl.remove'));
  const s = openSheet((close) => { go2.onclick = () => { close(); removePages(found); };
    return [h('h2', null, t('cl.title')), h('p', { class: 'muted' }, t('cl.lead')), prog, info, h('div', { class: 'actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel')), go2)]; }, { label: t('cl.title') });
  pageSignatures(cur.pdf, (i, n) => { bar.style.inlineSize = `${Math.round((i / n) * 100)}%`; }).then((sigs) => {
    if (!s.box.isConnected) return; const a = analyze(sigs); found = [...new Set([...a.blank, ...a.dupes])].sort((x, y) => x - y); prog.hidden = true;
    info.textContent = found.length ? t('cl.found', { b: a.blank.length, d: a.dupes.length, pages: found.map((i) => i + 1).join(', ') }) : t('cl.none'); go2.disabled = !found.length || found.length >= cur.pdf.numPages;
  }).catch(() => { info.textContent = t('err.broken'); });
}
function removePages(drop) {
  const keep = []; for (let i = 0; i < cur.pdf.numPages; i++) if (!drop.includes(i)) keep.push({ src: 0, n: i + 1, rot: 0 });
  run(t('cl.making'), async () => ({ bytes: await buildFrom(await loadPdfLib(), [cur.bytes], keep), name: `${baseName(cur.name)}-clean.pdf`, mime: 'application/pdf' }), true);
}
/** Damaged file: let pdf-lib rewrite it; otherwise rebuild the readable pages as pictures. */
export async function repairFlow(f) {
  toast(t('rp.working')); let r = await repairPdf(f.bytes), name = `${baseName(f.name)}-repaired.pdf`;
  if (!r) { try { const { openPdf } = await import('../pdf/engine.js'), { safeCopy } = await import('../convert/fromPdf.js'), d = await openPdf(f.bytes, askPassword).catch(async (e) => { const fixed = withTrailer(f.bytes); if (!fixed) throw e; return openPdf(fixed, askPassword); }), s = await safeCopy(d, f.name); r = { bytes: s.bytes, pages: d.numPages }; name = s.name; } catch { /* nothing readable */ } }
  if (!r) { toast(t('rp.fail')); return; }
  resultSheet({ bytes: r.bytes, name, mime: 'application/pdf' }, { title: t('rp.done', { n: r.pages }), onOpen: async () => { await openDoc(name, r.bytes, askPassword); go('/view'); } });
}
export async function repairPick() { const [f] = await pickFiles({ accept: PDF }); if (!f) return; try { await repairFlow(await readFile(f)); } catch { toast(t('rp.fail')); } }
/** A copy without the password: the pages are rebuilt as pictures (the file's own protection cannot be edited out). */
export async function unprotectedCopy() {
  await run(t('up.making'), async () => { const { safeCopy } = await import('../convert/fromPdf.js'); const s = await safeCopy(cur.pdf, cur.name); return { ...s, name: `${baseName(cur.name)}-unlocked.pdf` }; }, true);
}
export const BATCH = { meta: async (b) => stripMeta(b), numbers: async (b) => stampPdf(b, { numbers: { pos: 'bc', fmt: 'n/N', start: 1 }, lang: getLanguage() }) };
/** One action, many files, one ZIP. */
export async function batchSheet() {
  const fs = await pickFiles({ accept: PDF, multiple: true }); if (!fs.length) return; if (fs.length > 30) { toast(t('bt.many')); return; }
  openSheet((close) => [h('h2', null, t('bt.title', { n: fs.length })), h('p', { class: 'muted' }, t('bt.lead')), h('div', { class: 'list' },
    ...[['meta', 'eraser', 'bt.meta'], ['numbers', 'stamp', 'bt.numbers']].map(([k, ic, key]) => h('button', { class: 'item', type: 'button', onclick: () => { close(); run(t('bt.working'), async (prog) => {
      const { zipSync } = await loadZip(), out = {}; let i = 0, bad = 0; for (const f of fs) { try { const r = await readFile(f); out[`${baseName(r.name)}-${k}.pdf`] = [await BATCH[k](r.bytes), { level: 0 }]; } catch { bad++; } prog(++i, fs.length); }
      if (!Object.keys(out).length) throw new Error('broken'); if (bad) toast(t('bt.skipped', { n: bad })); return { bytes: zipSync(out), name: 'pdfos-files.zip', mime: 'application/zip' }; }); } }, icon(ic), h('span', { class: 'grow' }, h('b', null, t(key)), h('br'), h('span', { class: 'muted' }, t(`${key}H`)))))),
    h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel'))], { label: t('bt.title', { n: fs.length }) });
}
