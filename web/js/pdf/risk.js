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
