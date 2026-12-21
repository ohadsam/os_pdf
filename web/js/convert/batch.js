// Pure: convert many files, one PDF each, into one zip. A file that cannot be converted is listed, not fatal. Names never collide.
export async function convertEach(files, convert, zipSync, onProgress = () => {}) {
  const out = {}, bad = []; let ok = 0, i = 0;
  for (const f of files) {
    onProgress(i++, files.length);
    try { const r = await convert([f]); let n = r.name, k = 1; while (out[n]) n = r.name.replace(/(\.pdf)?$/i, ` (${++k}).pdf`); out[n] = r.bytes; ok++; } catch (e) { bad.push({ name: f.name, why: e.message }); }
  }
  return { zip: ok ? zipSync(out, { level: 0 }) : null, ok, bad };
}
