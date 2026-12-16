// Turns a photo of a signature on paper into a clean signature: the paper becomes transparent, the ink becomes one dark blue. Pure (works on RGBA bytes), so it is unit-tested.
/** In place. @param {Uint8ClampedArray} d RGBA @param {number} n pixel count @returns {number} share of pixels that are ink (0..1) */
export function inkAlpha(d, n) {
  const hist = new Uint32Array(256), step = Math.max(1, Math.floor(n / 40000)); let seen = 0;
  const luma = (i) => Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
  for (let p = 0; p < n; p += step) { hist[luma(p * 4)]++; seen++; }
  let acc = 0, paper = 255; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= seen * 0.5) { paper = v; break; } } // the paper is the common bright level (the median, as most of the photo is paper)
  const top = Math.max(60, paper), lo = top * 0.45, hi = top * 0.8; let ink = 0; // darker than 80% of the paper starts to count, darker than 45% is solid
  for (let p = 0; p < n; p++) {
    const i = p * 4, a = Math.max(0, Math.min(1, (hi - luma(i)) / (hi - lo)));
    d[i] = 0x14; d[i + 1] = 0x21; d[i + 2] = 0x3d; d[i + 3] = Math.round(a * 255); if (a > 0.5) ink++;
  }
  return ink / n;
}
