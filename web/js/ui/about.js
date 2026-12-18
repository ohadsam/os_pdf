// About: version, share the app (WhatsApp / e-mail / share sheet / copy), what's new, rights + AI notice + contact. The notices must never be removed (owner's rule).
import { h, setChildren, toast } from '../util.js';
import { t, getLanguage } from '../i18n.js';
import { icon } from '../icons.js';
import { runningVersion, REPO, APK_NAME } from '../update.js';
import { whatsNewSheet } from './whatsnew.js';
import { isNative, openExternal } from '../native.js';
import { go } from '../router.js';
import { brandArt } from './art.js';
/** A QR code of the app's address: someone points their camera at it and opens the app. Drawn here, nothing is sent anywhere. */
async function qrSheet(url) {
  const { qrMatrix, drawQr } = await import('../qr.js'), { openSheet } = await import('./sheet.js'); let m; try { m = qrMatrix(url, 'M'); } catch { toast(url); return; }
  const c = h('canvas', { class: 'qr', role: 'img', 'aria-label': t('qr.label') }); drawQr(c, m, 8);
  openSheet((close) => [h('h2', null, t('qr.title')), h('p', { class: 'muted' }, t('qr.hint')), c, h('p', { class: 'muted', dir: 'ltr' }, url), h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: close }, t('close')))], { label: t('qr.title') });
}
export const SITE = 'https://ohadsam.github.io/os_pdf/', APK = `https://github.com/${REPO}/releases/latest/download/${APK_NAME}`, CONTACT = 'https://github.com/ohadsam/os_pdf/issues';
/** Pure: the share links for the app in a language. */
export function shareLinks(kind, lang) {
  const url = kind === 'apk' ? APK : SITE, text = t(kind === 'apk' ? 'share.apk' : 'share.web', { url }, lang), subject = t('share.subject', {}, lang);
  return { url, text, subject, whatsapp: `https://wa.me/?text=${encodeURIComponent(text)}`, mail: `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}` };
}
/** Local facts for support; nothing is sent anywhere. */
export async function diagnostics() {
  const keys = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('pdfos.')) keys.push([k, (localStorage.getItem(k) || '').length]); } } catch { /* storage blocked */ }
  let sw = 'no'; try { sw = (await navigator.serviceWorker?.getRegistration()) ? 'yes' : 'no'; } catch { /* none */ }
  return [['version', runningVersion()], ['mode', isNative() ? 'Android app' : matchMedia('(display-mode: standalone)').matches ? 'installed web app' : 'browser'], ['language', getLanguage()], ['offline cache', sw], ['stored items', String(keys.length)], ['stored size (chars)', String(keys.reduce((s, [, n]) => s + n, 0))], ['screen', `${innerWidth}x${innerHeight} @${devicePixelRatio}`], ['browser', navigator.userAgent.slice(0, 120)]];
}
export function aboutPage(main) {
  const lang = getLanguage(), block = (kind) => { const l = shareLinks(kind, lang);
    return h('div', { class: 'card' }, h('h2', null, t(`share.${kind}Title`)), h('p', { class: 'muted' }, t(`share.${kind}Hint`)),
      h('div', { class: 'row' }, h('a', { class: 'btn btn-ghost', href: l.whatsapp, target: '_blank', rel: 'noopener' }, icon('whatsapp'), 'WhatsApp'), h('a', { class: 'btn btn-ghost', href: l.mail }, icon('mail'), t('share.mail')),
        navigator.share && h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => navigator.share({ title: 'pdfOS', text: l.text }).catch(() => {}) }, icon('share'), t('share.more')),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(l.url); toast(t('share.copied')); } catch { toast(l.url); } } }, t('share.copy')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => qrSheet(l.url) }, icon('scan'), t('qr.btn')))); };
  setChildren(main, h('section', { class: 'page' }, h('h1', { class: 'sr-only' }, 'pdfOS'), brandArt('logo', 'logo-horizontal', 'logo-art'), h('p', { class: 'lead' }, t('about.lead')), h('p', { class: 'muted' }, t('upd.version', { v: runningVersion() })),
    h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => whatsNewSheet() }, icon('star'), t('wn.open')), h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => go('/guide') }, icon('book'), t('home.guide'))),
    !isNative() && block('apk'), block('web'),
    h('div', { class: 'card' }, h('h2', null, icon('shield'), ' ', t('about.security')), h('ul', { class: 'bul' }, ...[1, 2, 3, 4, 5].map((i) => h('li', null, t(`about.sec${i}`))))),
    h('details', { class: 'sec', ontoggle: async (e) => { const box = e.currentTarget.querySelector('dl'); if (e.currentTarget.open && !box.childElementCount) for (const [k, v] of await diagnostics()) box.append(h('dt', null, k), h('dd', null, v)); } }, h('summary', null, icon('info'), t('diag.title')), h('div', null, h('p', { class: 'muted' }, t('diag.hint')), h('dl', { class: 'kv' }), h('button', { class: 'btn btn-ghost', type: 'button', id: 'rp-open', onclick: async () => (await import('./report.js')).reportSheet() }, icon('info'), t('rp.btn')), h('button', { class: 'btn btn-ghost', type: 'button', id: 'dc-open', onclick: async () => (await import('./devicecheck.js')).deviceCheckSheet() }, icon('wand'), t('dc.title')))),
    h('div', { class: 'card' }, h('p', null, t('footer.rights', { year: new Date().getFullYear() })), h('p', null, t('footer.ai')), h('p', null, t('footer.contact'), ' ', h('a', { href: CONTACT, target: '_blank', rel: 'noopener', onclick: (e) => { if (isNative() && openExternal(CONTACT)) e.preventDefault(); } }, t('footer.contactLink'))),
      h('p', { class: 'muted' }, t('about.licenses')))));
}
