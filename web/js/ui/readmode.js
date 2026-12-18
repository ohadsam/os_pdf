// "Easy reading": the text of one page in big, high-contrast letters (size adjustable), with the sentence being read aloud highlighted. For children, older eyes and tired ones. Needs a PDF with real text.
import { h, setChildren, toast } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { cur } from '../doc.js';
import { openSheet } from './sheet.js';
import { chunk, langOf, canSpeak } from '../speak.js';
import { readJson, writeJson } from '../store.js';
export function readingMode(startPage = 1) {
  if (!cur.pdf) return; let page = Math.min(cur.pdf.numPages, Math.max(1, startPage)), size = Math.min(64, Math.max(20, +(readJson('readSize', { v: 32 }).v) || 32)), live = 0;
  const body = h('div', { class: 'rm-body', dir: 'auto', tabindex: '0', role: 'region', 'aria-label': t('rm.title') }), info = h('span', { class: 'grow', role: 'status' }), speak = h('button', { class: 'btn btn-primary', type: 'button', id: 'rm-speak' }, icon('sound'), t('rm.read'));
  const stop = () => { live++; if (canSpeak()) speechSynthesis.cancel(); setChildren(speak, icon('sound'), t('rm.read')); };
  const load = async () => {
    stop(); const { pageText } = await import('../pdf/engine.js'); let tx = ''; try { tx = await pageText(cur.pdf, page); } catch { /* unreadable */ }
    info.textContent = t('ra.page', { n: page, m: cur.pdf.numPages }); body.style.fontSize = `${size}px`; body.scrollTop = 0;
    const parts = chunk(tx, 160); if (!parts.length) { setChildren(body, h('p', { class: 'note' }, t('rm.none'))); return; } setChildren(body, ...parts.map((p) => h('p', { class: 'rm-s' }, p)));
  };
  const play = async () => {
    if (!canSpeak()) { toast(t('ra.unsupported')); return; } const my = ++live; setChildren(speak, icon('stop'), t('ra.stop'));
    for (const el of [...body.querySelectorAll('.rm-s')]) { if (my !== live) return; body.querySelectorAll('.rm-on').forEach((x) => x.classList.remove('rm-on')); el.classList.add('rm-on'); el.scrollIntoView?.({ block: 'center' }); await new Promise((res) => { const u = new SpeechSynthesisUtterance(el.textContent); u.lang = langOf(el.textContent); u.onend = res; u.onerror = res; speechSynthesis.speak(u); }); }
    if (my === live) { body.querySelectorAll('.rm-on').forEach((x) => x.classList.remove('rm-on')); setChildren(speak, icon('sound'), t('rm.read')); }
  };
  speak.addEventListener('click', () => { if (speak.textContent.includes(t('ra.stop'))) stop(); else play(); });
  const setSize = (d) => { size = Math.min(64, Math.max(20, size + d)); writeJson('readSize', { v: size }); body.style.fontSize = `${size}px`; };
  const s = openSheet((close) => [h('h2', null, t('rm.title')), h('div', { class: 'rm-bar' }, h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('rm.prev'), onclick: () => { if (page > 1) { page--; load(); } } }, icon('back', 'flip-rtl')), info, h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('rm.next'), onclick: () => { if (page < cur.pdf.numPages) { page++; load(); } } }, icon('back', 'flip-rtl-r')),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('rm.smaller'), id: 'rm-small', onclick: () => setSize(-4) }, icon('minus')), h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('rm.bigger'), id: 'rm-big', onclick: () => setSize(4) }, icon('plus'))), body, h('div', { class: 'actions' }, speak, h('button', { class: 'btn btn-ghost', type: 'button', onclick: close }, t('close')))], { label: t('rm.title') });
  s.box.classList.add('rm-sheet'); new MutationObserver((_, o) => { if (!s.box.isConnected) { o.disconnect(); stop(); } }).observe(document.body, { childList: true, subtree: true }); load();
}
