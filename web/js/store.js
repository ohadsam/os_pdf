// Per-device preferences (language, theme, update + what's-new state). localStorage with a memory fallback; sanitised on read.
// Templates live in templates.js (separate key, size-capped). Must not touch the DOM.
const mem = new Map();
const get = (k) => { try { return localStorage.getItem(`pdfos.${k}`); } catch { return mem.get(k) ?? null; } };
const set = (k, v) => { try { localStorage.setItem(`pdfos.${k}`, v); } catch { mem.set(k, v); } };
export const readJson = (k, fallback) => { try { const v = JSON.parse(get(k)); return v && typeof v === 'object' ? v : fallback; } catch { return fallback; } };
export const writeJson = (k, v) => { try { const s = JSON.stringify(v); set(k, s); return true; } catch { return false; } };

export const getLang = () => (get('lang') === 'en' ? 'en' : 'he');
export const setLang = (l) => set('lang', l === 'en' ? 'en' : 'he');
export const getTheme = () => { const v = get('theme'); return v === 'light' || v === 'dark' || v === 'warm' ? v : 'auto'; };
export const setTheme = (v) => set('theme', v === 'light' || v === 'dark' || v === 'warm' ? v : 'auto'); // warm = a dark, brown reading theme for the evening
export const getAutoUpdate = () => get('autoUpdate') !== '0';
export const setAutoUpdate = (on) => set('autoUpdate', on ? '1' : '0');
const ver = (s) => (typeof s === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(s) ? s : null);
/** Last version whose What's New was shown; null = first run (never show the sheet then). */
export const getSeenVersion = () => ver(get('seenVersion'));
export const setSeenVersion = (v) => { if (ver(v)) set('seenVersion', v); };
export const getLastCheck = () => { const n = Number(get('lastCheck')); return Number.isFinite(n) && n > 0 ? n : 0; };
export const setLastCheck = (t) => set('lastCheck', String(Math.floor(t)));
/** The version the person chose to skip in the automatic prompt. */
export const getSkipped = () => ver(get('skipVersion'));
export const setSkipped = (v) => set('skipVersion', ver(v) || '');

/** Reading comfort (per device): larger text and higher contrast. */
export const getTextSize = () => (get('textSize') === 'large' ? 'large' : 'normal');
export const setTextSize = (v) => set('textSize', v === 'large' ? 'large' : 'normal');
export const TBPOS = ['top', 'bottom', 'float', 'side'], TBSTYLE = ['menus', 'all'];
export const getTbPos = () => (TBPOS.includes(get('tbpos')) ? get('tbpos') : 'top');
export const setTbPos = (v) => set('tbpos', TBPOS.includes(v) ? v : 'top');
export const getTbStyle = () => (TBSTYLE.includes(get('tbstyle')) ? get('tbstyle') : 'menus');
export const setTbStyle = (v) => set('tbstyle', TBSTYLE.includes(v) ? v : 'menus');
export const getProfile = () => (['me', 'partner', 'work'].includes(get('profile')) ? get('profile') : 'me');
export const setProfile = (v) => set('profile', ['me', 'partner', 'work'].includes(v) ? v : 'me');
export const ACCENTS = ['red', 'blue', 'green', 'purple'];
export const getAccent = () => (ACCENTS.includes(get('accent')) ? get('accent') : 'red');
export const setAccent = (v) => set('accent', ACCENTS.includes(v) ? v : 'red');
export const getContrast = () => get('contrast') === 'high';
export const setContrast = (on) => set('contrast', on ? 'high' : 'normal');
export const getSafeOpen = () => get('safeOpen') === '1';
export const setSafeOpen = (on) => set('safeOpen', on ? '1' : '0');
export const getNight = () => get('night') === '1';
export const setNight = (on) => set('night', on ? '1' : '0');
export const getRecent = () => get('recent') !== '0';
export const setRecent = (on) => set('recent', on ? '1' : '0');
/** Days a recently opened file is kept (0 = until deleted by hand). */
export const getRecentDays = () => { const v = get('recentDays'); return v == null ? 30 : [0, 7, 30].includes(+v) ? +v : 30; };
export const setRecentDays = (d) => set('recentDays', String(d));
export const getTourSeen = () => get('tour') === '1';
export const setTourSeen = () => set('tour', '1');

/** Vibration feedback (on by default) and the scanner's auto-capture choice. */
export const getSimple = () => get('simple') === '1';
export const setSimple = (v) => set('simple', v ? '1' : '0');
export const getHaptics = () => get('haptics') !== '0';
export const setHaptics = (on) => set('haptics', on ? '1' : '0');
export const getScanAuto = () => get('scanAuto') === '1';
export const setScanAuto = (on) => set('scanAuto', on ? '1' : '0');
export const getLock = () => get('lock') === '1';
export const setLock = (on) => set('lock', on ? '1' : '0');
