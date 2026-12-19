// "All highlights and notes": lists what the file's own highlights and notes say, page by page, to read, copy or send to the writer.
import { h, toast, baseName } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur } from '../doc.js';
import { go } from '../router.js';
import { openSheet } from './sheet.js';
import { textItems } from '../pdf/engine.js';
import { listHighlights } from '../pdf/highlights.js';
export async function highlightsSheet() {
  let list = null; const busy = h('p', { class: 'muted', role: 'status' }, t('hl.looking')), body = h('div');
  const s = openSheet((close) => [h('h2', null, t('hl.title')), busy, body, h('div', { class: 'actions', id: 'hl-actions' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('hl.title') });
  try { list = await listHighlights(cur.pdf, textItems); } catch { list = []; }
  if (!s.box.isConnected) return; busy.remove();
  if (!list.length) { body.append(h('p', { class: 'note' }, t('hl.none'))); return; }
  const md = list.map((x) => `- ${x.kind === 'note' ? `**${t('hl.note')}** ` : ''}${x.text} _(${t('rec.page', { n: x.page })})_`).join('\n');
  body.append(h('p', { class: 'muted' }, t('hl.count', { n: list.length })), h('ul', { class: 'list hl-list' }, ...list.map((x) => h('li', { class: 'item' }, icon(x.kind === 'note' ? 'note' : 'wand'), h('span', { class: 'grow', dir: 'auto' }, x.text, h('span', { class: 'muted' }, ` · ${t('rec.page', { n: x.page })}`))))));
  document.getElementById('hl-actions')?.prepend(h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => { const { setDraft } = await import('./compose.js'); setDraft({ name: t('hl.title'), text: `# ${t('hl.title')}\n\n${md}\n`, images: {} }); s.close(); go('/write'); toast(t('v.toWriterDone')); } }, icon('fEdit'), t('hl.toWriter')),
    h('button', { class: 'btn btn-ghost', type: 'button', id: 'hl-file', onclick: async () => { const { resultSheet } = await import('./shareSheet.js'); resultSheet({ bytes: new TextEncoder().encode(`# ${t('hl.title')}\n\n${md}\n`), name: `${baseName(cur.name)}-highlights.md`, mime: 'text/markdown' }, { title: t('hl.fileReady') }); } }, icon('save'), t('hl.file')),
    h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(list.map((x) => x.text).join('\n')); toast(t('hl.copied')); } catch { toast(t('pc.denied')); } } }, icon('copy'), t('hl.copy')));
}
