// Calls the scanner maths in a Worker (cancelable); falls back to the page's own thread when workers are unavailable. One shared worker, jobs are matched by id.
let worker = null, failed = false, seq = 0; const pending = new Map();
const drop = (err) => { for (const p of pending.values()) p.rej(err); pending.clear(); };
function start() {
  if (worker || failed || typeof Worker === 'undefined') return worker;
  try {
    worker = new Worker(new URL('./scan.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); if (e.data.error) p.rej(new Error(e.data.error)); else p.res(e.data.r); };
    worker.onerror = () => { failed = true; worker = null; drop(new Error('worker')); };
  } catch { failed = true; worker = null; }
  return worker;
}
/** op: 'detect' -> {found, corners, score}; 'scan' -> {data,w,h,mode}. src = {data,w,h}. */
export async function runScan(op, src, opts) {
  const w = start();
  if (w) { try { return await new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); w.postMessage({ id, op, src, opts }); }); } catch (e) { if (e.message === 'cancelled') throw e; /* worker died: fall through */ } }
  const m = await import('./docscan.js'); return op === 'detect' ? m.detectQuad(src.data, src.w, src.h) : m.scanPixels(src, opts);
}
/** Stops everything running (the person pressed Cancel or left the screen). Pending calls reject with 'cancelled'. */
export function cancelScans() { if (worker) { worker.terminate(); worker = null; } drop(new Error('cancelled')); }
