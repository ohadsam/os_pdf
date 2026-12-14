// "New document" screen: a simple Markdown writing tool (formatting buttons, pictures, live preview) that saves a styled PDF or a .md file. The draft is kept on the device, so nothing is lost on reload.
// Markdown is the file format; the person never has to learn it: the buttons insert it. Hebrew/English text takes its own direction (dir=auto).
import { h, setChildren, toast, baseName } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { readJson, writeJson } from '../store.js';
import { parseMd } from '../convert/markdown.js';
import { blocksToPdf } from '../pdf/build.js';
import { renderMd } from './mdPreview.js';
import { run } from './viewer.js';
import { resultSheet } from './shareSheet.js';
import { confirmSheet, openSheet } from './sheet.js';
import { pickFiles } from '../doc.js';
import { fileToDataUrl } from './imageTools.js';
import { go } from '../router.js';
const KEY = 'draft', IMG_URL = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/, uid = () => Math.random().toString(36).slice(2, 9);
const cleanImages = (m) => { const o = {}; if (m && typeof m === 'object') for (const [k, v] of Object.entries(m).slice(0, 30)) if (/^[A-Za-z0-9_-]{1,24}$/.test(k) && typeof v === 'string' && v.length < 1.6e6 && IMG_URL.test(v)) o[k] = v; return o; };
export function getDraft() { const d = readJson(KEY, {}); return { name: String(d.name || '').slice(0, 80), text: String(d.text || '').slice(0, 2e6), images: cleanImages(d.images) }; }
export const setDraft = (d) => writeJson(KEY, { name: String(d.name || '').slice(0, 80), text: String(d.text || '').slice(0, 2e6), images: cleanImages(d.images) });
/** Markdown with the draft's own picture table inlined, so the .md file is self-contained. */
export const inlineImages = (text, images) => text.replace(/\]\(img:([A-Za-z0-9_-]{1,24})\)/g, (m, id) => (images[id] ? `](${images[id]})` : m));
let flush = null; addEventListener('pagehide', () => flush?.()); addEventListener('visibilitychange', () => { if (document.hidden) flush?.(); });
export function composePage(main) {
  const d = getDraft(); let tab = 'write', pt = 0, st = 0;
  const name = h('input', { type: 'text', id: 'md-name', maxlength: 80, value: d.name, placeholder: t('w.untitled'), autocomplete: 'off' }), ta = h('textarea', { id: 'md-in', dir: 'auto', rows: 14, maxlength: 2000000, 'aria-label': t('w.text'), placeholder: t('w.placeholder'), spellcheck: 'true' }, ''); ta.value = d.text;
  const prev = h('div', { class: 'md-pane', id: 'md-preview', role: 'region', 'aria-label': t('w.preview'), tabindex: '0' }), pane = h('div', { class: 'compose' }), wrap = h('div', { class: 'md-pane-w' }, ta);
  const save = () => setDraft({ name: name.value, text: ta.value, images: d.images }), name0 = () => name.value.trim() || t('w.untitled');
  const renderPrev = () => { setChildren(prev, ta.value.trim() ? renderMd(parseMd(ta.value, d.images)) : h('p', { class: 'muted' }, t('w.empty'))); };
  const changed = () => { clearTimeout(st); st = setTimeout(save, 400); if (tab === 'preview' || matchMedia('(min-width: 900px)').matches) { clearTimeout(pt); pt = setTimeout(renderPrev, 250); } };
  flush = save; ta.addEventListener('blur', save); ta.addEventListener('input', changed); name.addEventListener('input', changed);
  const edit = (fn) => { const s = ta.selectionStart, e = ta.selectionEnd; fn(s, e, ta.value.slice(s, e)); ta.focus(); ta.dispatchEvent(new Event('input')); };
  const wrapSel = (a, b, ph) => edit((s, e, sel) => { const txt = sel || ph; ta.setRangeText(a + txt + b, s, e, 'end'); ta.setSelectionRange(s + a.length, s + a.length + txt.length); });
  const lines = (fn) => edit((s, e) => { const from = ta.value.lastIndexOf('\n', s - 1) + 1; let to = ta.value.indexOf('\n', e); if (to < 0) to = ta.value.length; const block = ta.value.slice(from, to).split('\n').map(fn).join('\n'); ta.setRangeText(block, from, to, 'end'); });
  const heading = () => lines((l) => { const m = /^(#{1,3})\s+/.exec(l); return m ? (m[1].length >= 3 ? l.replace(/^#+\s+/, '') : `#${l}`) : `# ${l}`; });
  let n = 0; const numbered = () => { n = 0; lines((l) => `${++n}. ${l.replace(/^\s*(\d+[.)]|[-*+])\s+/, '')}`); };
  const table = () => edit((s, e) => { const tpl = `\n| ${t('w.col')} 1 | ${t('w.col')} 2 |\n| --- | --- |\n| | |\n| | |\n`; ta.setRangeText(tpl, s, e, 'end'); });
  const picture = async () => { const [f] = await pickFiles({ accept: 'image/png,image/jpeg' }); if (!f) return; try { const id = uid(); d.images[id] = await fileToDataUrl(f, 1000); edit((s, e) => ta.setRangeText(`\n\n![${baseName(f.name).replace(/[\[\]]/g, '')}](img:${id})\n\n`, s, e, 'end')); } catch { toast(t('err.image')); } };
  const btn = (ic, label, fn) => h('button', { class: 'tb', type: 'button', 'aria-label': label, onclick: fn }, icon(ic), h('span', null, label));
  const bar = h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': t('w.tools') }, btn('text', t('w.heading'), heading), btn('bold', t('e.bold'), () => wrapSel('**', '**', t('w.bold'))), btn('style', t('w.italic'), () => wrapSel('*', '*', t('w.italic'))),
    btn('alignL', t('w.bullets'), () => lines((l) => `- ${l.replace(/^\s*([-*+]|\d+[.)])\s+/, '')}`)), btn('alignC', t('w.numbers'), numbered), btn('alignR', t('w.quote'), () => lines((l) => `> ${l.replace(/^>\s?/, '')}`)), btn('convert', t('w.table'), table), btn('image', t('e.image'), picture), btn('minus', t('w.line'), () => edit((s, e) => ta.setRangeText('\n\n---\n\n', s, e, 'end'))));
  const showTab = (x) => { tab = x; pane.dataset.tab = x; tabs.forEach(([k, b]) => b.setAttribute('aria-pressed', String(k === x))); if (x === 'preview') renderPrev(); }, tabs = [['write', h('button', { class: 'chip', type: 'button', onclick: () => showTab('write') }, t('w.write'))], ['preview', h('button', { class: 'chip', type: 'button', onclick: () => showTab('preview') }, t('w.preview'))]];
  const asPdf = async () => { if (!ta.value.trim()) { toast(t('w.empty')); return; } save(); await run(t('v.making'), async () => ({ bytes: await blocksToPdf(parseMd(ta.value, d.images)), name: `${baseName(name0())}.pdf`, mime: 'application/pdf' }), true); };
  const asMd = () => { if (!ta.value.trim()) { toast(t('w.empty')); return; } save(); resultSheet({ bytes: new TextEncoder().encode(inlineImages(ta.value, d.images)), name: `${baseName(name0())}.md`, mime: 'text/markdown' }, { title: t('w.saveMd') }); };
  const openMd = async () => { const [f] = await pickFiles({ accept: '.md,.markdown,.txt,text/markdown,text/plain' }); if (!f) return; if (f.size > 3e6) { toast(t('err.tooBig')); return; } ta.value = (await f.text()).replace(/^﻿/, ''); name.value = baseName(f.name); d.images = {}; save(); changed(); renderPrev(); };
  const fromTpl = async () => { const { MD_TEMPLATES } = await import('./mdTemplates.js'), lang = getLanguage(); openSheet((close) => [h('h2', null, t('w.tpl')), h('p', { class: 'muted' }, t('w.tplHint')), h('div', { class: 'list' }, ...MD_TEMPLATES.map((m) => h('button', { class: 'item', type: 'button', onclick: async () => { if (ta.value.trim() && !(await confirmSheet({ title: t('w.newQ'), text: t('w.newText'), ok: t('w.tplUse'), cancel: t('cancel'), danger: true }))) return; close(); ta.value = m[lang].text; name.value = m[lang].name; d.images = {}; save(); renderPrev(); ta.focus(); } }, icon('file'), h('span', { class: 'grow' }, h('b', null, m[lang].name), h('br'), h('span', { class: 'muted' }, m[lang].hint))))), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('cancel'))], { label: t('w.tpl') }); };
  const fresh = async () => { if (ta.value.trim() && !(await confirmSheet({ title: t('w.newQ'), text: t('w.newText'), ok: t('w.new'), cancel: t('cancel'), danger: true }))) return; ta.value = ''; name.value = ''; d.images = {}; save(); renderPrev(); };
  setChildren(main, h('section', { class: 'page wide-page' }, h('h1', null, t('w.title')), h('label', { class: 'f', for: 'md-name' }, t('w.name'), name), bar,
    h('div', { class: 'seg tabs', role: 'group', 'aria-label': t('w.view') }, ...tabs.map(([, b]) => b)), pane,
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: asPdf }, icon('save'), t('w.savePdf')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: asMd }, icon('file'), t('w.saveMd')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: openMd }, icon('open'), t('w.open')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: fromTpl }, icon('stamp'), t('w.tpl')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: fresh }, icon('plus'), t('w.new'))),
    h('p', { class: 'muted' }, t('w.hint')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => go('/') }, t('back'))));
  pane.append(wrap, prev); showTab('write'); renderPrev();
}
