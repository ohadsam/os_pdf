// Browser side of the scanner: decode a photo (size-checked first), turn pixels back into picture files. DOM only here; the maths is in docscan.js.
import { checkImage } from './scan.js';
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
/** Blob/bytes -> {data,w,h} (RGBA, long side <= max). Refuses decompression bombs by looking at the header first. */
export async function decodeImage(blob, max = 3200) {
  const head = new Uint8Array(await blob.slice(0, 1 << 20).arrayBuffer()); checkImage(head);
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }), k = Math.min(1, max / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k)), c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(bmp, 0, 0, w, h); bmp.close?.(); const im = x.getImageData(0, 0, w, h); c.width = c.height = 1; return { data: im.data, w, h };
}
/** {data,w,h} -> Blob (image/jpeg or image/png). */
export async function encodeImage({ data, w, h }, type = 'image/jpeg', q = 0.88) {
  const c = canvasOf(w, h); c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
  const b = await new Promise((res, rej) => c.toBlob((x) => (x ? res(x) : rej(new Error('broken'))), type, q)); c.width = c.height = 1; return b;
}
