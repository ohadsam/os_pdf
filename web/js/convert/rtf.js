// Pure: .rtf text -> paragraphs (array of strings). Handles \par \line \tab, \'hh bytes (Hebrew windows-1255 by default for \ansicpg1255), \uN, and skips fonts/colours/styles/pictures/headers.
const SKIP = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'header', 'footer', 'headerl', 'headerr', 'footerl', 'footerr', 'themedata', 'colorschememapping', 'latentstyles', 'datastore', 'listtable', 'listoverridetable', 'rsidtbl', 'generator', 'fldinst', 'object', 'bkmkstart', 'bkmkend']);
const CP = { 1255: 'windows-1255', 1252: 'windows-1252', 1251: 'windows-1251', 1250: 'windows-1250', 1256: 'windows-1256', 1253: 'windows-1253', 1254: 'windows-1254' };
export function rtfToParagraphs(src) {
  if (typeof src !== 'string' || !/^\s*\{\\rtf/.test(src)) throw new Error('broken');
  let cp = 'windows-1252'; const mcp = /\\ansicpg(\d+)/.exec(src.slice(0, 2000)); if (mcp && CP[mcp[1]]) cp = CP[mcp[1]];
  const dec = new TextDecoder(cp), out = []; let cur = '', depth = 0; const st = [{ skip: false, uc: 1 }]; let top = st[0], pend = [];
  const flush = () => { if (pend.length) { cur += dec.decode(Uint8Array.from(pend)); pend = []; } };
  const para = () => { flush(); out.push(cur); cur = ''; };
  let i = 0; const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '{') { flush(); if (++depth > 200) throw new Error('broken'); top = { ...top }; st.push(top); i++; continue; }
    if (c === '}') { flush(); if (st.length > 1) st.pop(); top = st[st.length - 1]; depth--; i++; continue; }
    if (c === '\r' || c === '\n') { i++; continue; }
    if (c !== '\\') { if (!top.skip) { flush(); cur += c; } i++; continue; }
    const nx = src[i + 1];
    if (nx === "'") { const v = parseInt(src.slice(i + 2, i + 4), 16); if (!top.skip && Number.isFinite(v)) pend.push(v); i += 4; continue; }
    if (nx === '\\' || nx === '{' || nx === '}') { if (!top.skip) { flush(); cur += nx; } i += 2; continue; }
    if (nx === '~') { if (!top.skip) cur += '\u00a0'; i += 2; continue; }
    if (nx === '_' || nx === '-') { if (!top.skip) cur += nx === '_' ? '-' : ''; i += 2; continue; }
    if (nx === '*') { top.skip = true; i += 2; continue; }
    const m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(src.slice(i, i + 40)); if (!m) { i++; continue; }
    i += m[0].length; const w = m[1], v = m[2] === undefined ? null : parseInt(m[2], 10);
    if (SKIP.has(w)) { top.skip = true; continue; }
    if (top.skip) continue;
    if (w === 'par' || w === 'line' || w === 'sect' || w === 'page') para(); else if (w === 'tab') { flush(); cur += '\t'; } else if (w === 'uc' && v !== null) top.uc = v;
    else if (w === 'u' && v !== null) { flush(); cur += String.fromCharCode(v < 0 ? v + 65536 : v); let k = top.uc; while (k-- > 0 && i < n) { if (src[i] === '\\' && src[i + 1] === "'") i += 4; else if (src[i] !== '\\' && src[i] !== '{' && src[i] !== '}') i++; } }
    else if (w === 'emdash') cur += '—'; else if (w === 'endash') cur += '–'; else if (w === 'bullet') cur += '•';
  }
  flush(); if (cur) out.push(cur);
  const res = []; for (const p of out) { const s = p.replace(/\s+$/, ''); if (s || res.length && res[res.length - 1]) res.push(s); }
  while (res.length && !res[res.length - 1]) res.pop();
  if (!res.length) throw new Error('broken'); return res;
}
