// Looks for active content in a PDF's raw bytes (best effort - compressed object streams can hide names): JavaScript, launch actions, attached files.
// Pure. The viewer only reads the file (nothing runs), but the person is told before sharing it on and offered a clean "safe copy".
const NAMES = { js: /\/(?:JavaScript|JS)\b/, launch: /\/Launch\b/, embedded: /\/EmbeddedFile\b/ };
/** @param {Uint8Array} bytes @returns {{js:boolean, launch:boolean, embedded:boolean, any:boolean}} */
export function scanRisks(bytes) {
  const out = { js: false, launch: false, embedded: false, any: false }, step = 4 << 20, td = new TextDecoder('latin1');
  for (let o = 0; o < bytes.length && o < 160 << 20; o += step) {
    const s = td.decode(bytes.subarray(o, Math.min(bytes.length, o + step + 32))); // 32 bytes of overlap so a name is never cut in two
    for (const k of Object.keys(NAMES)) if (!out[k] && NAMES[k].test(s)) out[k] = true;
  }
  out.any = out.js || out.launch || out.embedded; return out;
}

/** Same check inside compressed streams (object streams can hide the names). Inflates at most 300 streams, 2 MB each and 24 MB in all; anything unreadable is skipped. */
export async function scanRisksDeep(bytes) {
  const out = scanRisks(bytes); if (out.any || typeof DecompressionStream === 'undefined' || bytes.length > 80 << 20) return out;
  const text = new TextDecoder('latin1').decode(bytes), re = /stream\r?\n/g; let m, n = 0, budget = 24 << 20;
  while ((m = re.exec(text)) && n < 300 && budget > 0) {
    const start = m.index + m[0].length, end = text.indexOf('endstream', start); if (end < 0) break; re.lastIndex = end;
    if (text.slice(Math.max(0, m.index - 400), m.index).lastIndexOf('/FlateDecode') < 0 || end - start > 8 << 20) continue;
    n++; const inflated = await inflate(bytes.subarray(start, end), Math.min(2 << 20, budget)); if (!inflated) continue; budget -= inflated.length;
    const r = scanRisks(inflated); for (const k of ['js', 'launch', 'embedded']) out[k] ||= r[k];
  }
  out.any = out.js || out.launch || out.embedded; return out;
}
async function inflate(chunk, cap) { // trailing bytes after the stream (the line break before "endstream") make the decoder throw at the very end: keep what was read
  const rd = new Blob([chunk]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(), parts = []; let size = 0;
  try { for (;;) { const { done, value } = await rd.read(); if (done) break; size += value.length; if (size > cap) return null; parts.push(value); } } catch { /* damaged or trailing data */ }
  const all = new Uint8Array(size); let o = 0; for (const v of parts) { all.set(v, o); o += v.length; } return size ? all : null;
}
