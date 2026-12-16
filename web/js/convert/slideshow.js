// Pictures -> a slide deck (one picture per slide, optional caption) in the shape that pdf/build.js slidesToPdf draws. Pure.
export const SLIDE_W = 960, SLIDE_H = 540, MAX_SLIDES = 60;
/** items: [{data:Uint8Array, mime:'image/png'|'image/jpeg', w, h, caption}] */
export function slideshowPres(items) {
  const slides = items.slice(0, MAX_SLIDES).map((it) => {
    const cap = String(it.caption || '').trim().slice(0, 140), room = cap ? 64 : 0, bw = SLIDE_W - 48, bh = SLIDE_H - 32 - room, k = Math.min(bw / (it.w || 1), bh / (it.h || 1)), w = Math.max(1, Math.round((it.w || 1) * k)), h = Math.max(1, Math.round((it.h || 1) * k));
    const shapes = [{ type: 'img', mime: it.mime, data: it.data, x: Math.round((SLIDE_W - w) / 2), y: 16 + Math.round((bh - h) / 2), w, h }];
    if (cap) shapes.push({ type: 'text', x: 24, y: SLIDE_H - room - 4, w: SLIDE_W - 48, h: room, anchor: 'ctr', paras: [{ text: cap, size: 26, bold: false, level: 0, bullet: false, color: '#FFFFFF' }] });
    return { bg: '#111111', shapes };
  });
  return { w: SLIDE_W, h: SLIDE_H, slides };
}
