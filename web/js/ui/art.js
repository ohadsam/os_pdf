// Brand pictures (art/brand/*): one <img> per colour scheme, CSS shows the right one (light/dark follows the theme setting). Decorative: alt is empty.
import { h } from '../util.js';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Illustration pair, e.g. art('locked-file', 'art-sm'). */
export const art = (name, cls = '') => h('span', { class: `art ${cls}`, 'aria-hidden': 'true' }, ...['light', 'dark'].map((m) => h('img', { class: m === 'light' ? 'art-l' : 'art-d', src: `art/brand/illustrations/${name}-${m}.svg`, alt: '', width: 320, height: 240, decoding: 'async' })));
/** Small animation (`sent-check`, `working`, `signature-draw`, `page-flip`); the still first frame when the person prefers calm. */
export const anim = (name, size = 56) => h('img', { class: 'anim', src: `art/brand/animations/${name}${calm() ? '-static' : ''}.svg`, alt: '', width: size, height: size, 'aria-hidden': 'true' });
/** Same pair idea for files named `<base>-light.svg` / `<base>-dark.svg` in a brand folder (hero, logo). */
export const brandArt = (dir, base, cls = '') => h('span', { class: `art ${cls}`, 'aria-hidden': 'true' }, ...['light', 'dark'].map((m) => h('img', { class: m === 'light' ? 'art-l' : 'art-d', src: `art/brand/${dir}/${base}-${m}.svg`, alt: '', decoding: 'async' })));
