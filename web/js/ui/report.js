// "Report a problem": remembers the last error in memory only and builds a text the person can copy or send themselves. Nothing is sent by the app.
import { h, toast } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { openSheet } from './sheet.js';
let last = '';
/** Starts remembering the last error (message only, never file contents). */
export function watchErrors() {
  addEventListener('error', (e) => { last = `${e.message || 'error'} @${String(e.filename || '').split('/').pop()}:${e.lineno || 0}`; });
  addEventListener('unhandledrejection', (e) => { last = `rejected: ${String(e.reason?.message || e.reason || '').slice(0, 160)}`; });
}
export const lastError = () => last;
/** @param {[string,string][]} facts @returns {string} plain text for support */
export function reportText(facts, err) { return ['pdfOS problem report', ...facts.map(([k, v]) => `${k}: ${v}`), `last error: ${err || '-'}`, 'what happened: '].join('\n'); }
export async function reportSheet() {
  const { diagnostics } = await import('./about.js'), text = reportText(await diagnostics(), last) + (typeof window.__deviceCheck === 'function' ? `\n${window.__deviceCheck()}` : ''), ta = h('textarea', { class: 'rp-text', rows: 10, 'aria-label': t('rp.title'), spellcheck: 'false' }); ta.value = text;
  const share = h('button', { class: 'btn btn-ghost', type: 'button', id: 'rp-share', onclick: async () => { try { await navigator.share({ title: 'pdfOS', text: ta.value }); } catch { /* cancelled */ } } }, icon('share'), t('rp.share'));
  if (!navigator.share) share.hidden = true;
  openSheet((close) => [h('h2', null, t('rp.title')), h('p', { class: 'muted' }, t('rp.hint')), ta, h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', id: 'rp-copy', onclick: async () => { try { await navigator.clipboard.writeText(ta.value); toast(t('hl.copied')); } catch { ta.select(); toast(t('pc.denied')); } } }, icon('copy'), t('hl.copy')), share, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('rp.title') });
}
