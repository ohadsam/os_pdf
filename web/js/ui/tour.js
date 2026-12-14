// First-run tour: three short steps (open, edit and sign, convert and print). Shown once, on the very first run only; skippable; reachable again from the guide.
import { h, setChildren } from '../util.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { openSheet } from './sheet.js';
import { setTourSeen } from '../store.js';
const STEPS = [['open', 'tour.1'], ['sign', 'tour.2'], ['convert', 'tour.3']];
export function tourSheet() {
  let i = 0;
  const s = openSheet((close) => {
    const title = h('h2', { id: 'tour-t' }), body = h('p', { class: 'lead' }), dots = h('div', { class: 'dots', 'aria-hidden': 'true' }), ic = h('div', { class: 'tour-ic', 'aria-hidden': 'true' });
    const next = h('button', { class: 'btn btn-primary', type: 'button', autofocus: true }), skip = h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { setTourSeen(); close(); } }, t('tour.skip'));
    const paint = () => { const [ico, key] = STEPS[i]; title.textContent = t(`${key}.t`); body.textContent = t(`${key}.b`); setChildren(ic, icon(ico)); dots.textContent = STEPS.map((_, k) => (k === i ? '●' : '○')).join(' '); next.textContent = t(i === STEPS.length - 1 ? 'tour.done' : 'tour.next'); };
    next.addEventListener('click', () => { if (i === STEPS.length - 1) { setTourSeen(); close(); } else { i++; paint(); } }); paint();
    return [ic, title, body, dots, h('div', { class: 'actions' }, skip, next)];
  }, { label: t('tour.t') });
  return s;
}
