// Hash router helpers (kept apart so screens can navigate without importing app.js).
export const go = (path) => { const h = `#${path}`; if (location.hash === h) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = h; };
export const route = () => (location.hash.slice(1) || '/').split('?')[0];
