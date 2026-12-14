// Runs the scanner maths off the page's thread so the camera preview and buttons stay smooth. Same code as the page would run (docscan.js).
import { detectQuad, scanPixels } from './docscan.js';
self.onmessage = (e) => {
  const { id, op, src, opts } = e.data;
  try {
    if (op === 'detect') self.postMessage({ id, r: detectQuad(src.data, src.w, src.h) });
    else { const r = scanPixels(src, opts); self.postMessage({ id, r }, [r.data.buffer]); }
  } catch (err) { self.postMessage({ id, error: String(err && err.message || 'broken') }); }
};
