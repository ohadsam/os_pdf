// Design studio data: a project is a canvas size + a stack of layers (picture, text, shape, sticker). Pure: no DOM. Positions are fractions of the canvas so a project can be exported at any size.
export const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten'];
export const FONTS = ['sans-serif', 'serif', 'monospace', 'cursive'];
export const SHAPES = ['rect', 'round', 'ell', 'line', 'star'];
export const LAYER_TYPES = ['image', 'text', 'shape', 'sticker'];
export const MAX_LAYERS = 60;
const num = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const color = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : d);
let seq = 0; export const newId = () => `L${Date.now().toString(36)}${(seq++).toString(36)}`;
/** Makes any layer-like object safe and complete (used for new layers and for loaded projects). */
export function cleanLayer(l) {
  if (!l || !LAYER_TYPES.includes(l.type)) return null;
  const o = { id: /^[\w-]{1,24}$/.test(l.id || '') ? l.id : newId(), type: l.type, x: num(l.x, 0.25, -1, 2), y: num(l.y, 0.25, -1, 2), w: num(l.w, 0.5, 0.01, 3), h: num(l.h, 0.5, 0.01, 3), rot: num(l.rot, 0, -360, 360), opacity: num(l.opacity, 1, 0, 1), blend: BLENDS.includes(l.blend) ? l.blend : 'normal', visible: l.visible !== false, locked: !!l.locked, name: String(l.name || '').slice(0, 40) };
  if (l.type === 'image') Object.assign(o, { asset: String(l.asset || '').slice(0, 40), flip: !!l.flip, radius: num(l.radius, 0, 0, 0.5) });
  if (l.type === 'text') Object.assign(o, { text: String(l.text ?? '').slice(0, 300), size: num(l.size, 0.08, 0.01, 0.5), color: color(l.color, '#111111'), bold: !!l.bold, font: FONTS.includes(l.font) ? l.font : 'sans-serif', align: ['left', 'center', 'right'].includes(l.align) ? l.align : 'center', outline: !!l.outline });
  if (l.type === 'shape') Object.assign(o, { shape: SHAPES.includes(l.shape) ? l.shape : 'rect', fill: color(l.fill, '#1b3fa0'), stroke: color(l.stroke, '#000000'), sw: num(l.sw, 0, 0, 0.05) });
  if (l.type === 'sticker') Object.assign(o, { char: String(l.char || '★').slice(0, 4) });
  return o;
}
export function createProject(w = 1080, h = 1080, bg = '#ffffff') { return { v: 1, w: Math.round(num(w, 1080, 100, 4000)), h: Math.round(num(h, 1080, 100, 4000)), bg: color(bg, '#ffffff'), layers: [] }; }
export function cleanProject(p) { if (!p || typeof p !== 'object') return null; const o = createProject(p.w, p.h, p.bg); o.layers = (Array.isArray(p.layers) ? p.layers : []).slice(0, MAX_LAYERS).map(cleanLayer).filter(Boolean); return o; }
export function addLayer(p, l) { if (p.layers.length >= MAX_LAYERS) return null; const c = cleanLayer(l); if (!c) return null; p.layers.push(c); return c; }
/** Moves a layer one step towards the front (+1) or back (-1). Returns false when it cannot move. */
export function stepLayer(p, id, d) { const i = p.layers.findIndex((l) => l.id === id), j = i + d; if (i < 0 || j < 0 || j >= p.layers.length) return false; [p.layers[i], p.layers[j]] = [p.layers[j], p.layers[i]]; return true; }
export const removeLayer = (p, id) => { const n = p.layers.length; p.layers = p.layers.filter((l) => l.id !== id); return p.layers.length < n; };
export function duplicateLayer(p, id) { const l = p.layers.find((x) => x.id === id); if (!l || p.layers.length >= MAX_LAYERS) return null; const c = cleanLayer({ ...l, id: newId(), x: l.x + 0.03, y: l.y + 0.03, name: l.name }); p.layers.splice(p.layers.indexOf(l) + 1, 0, c); return c; }
/** Top-most visible, unlocked layer under the point (canvas fractions). Rotation is respected. */
export function hitLayer(p, fx, fy) {
  const ar = p.w / p.h;
  for (let i = p.layers.length - 1; i >= 0; i--) { const l = p.layers[i]; if (!l.visible || l.locked) continue; const cx = l.x + l.w / 2, cy = l.y + l.h / 2, a = (-l.rot * Math.PI) / 180, dx = (fx - cx) * ar, dy = fy - cy, rx = (dx * Math.cos(a) - dy * Math.sin(a)) / ar, ry = dx * Math.sin(a) + dy * Math.cos(a); if (Math.abs(rx) <= l.w / 2 && Math.abs(ry) <= l.h / 2) return l; }
  return null;
}
/** Ready-made starting points: [id, width, height, layers]. Text is filled by the screen from i18n. */
export const TEMPLATES = [
  ['card', 1080, 1080, [{ type: 'shape', shape: 'rect', x: 0, y: 0, w: 1, h: 1, fill: '#fff3b0' }, { type: 'shape', shape: 'round', x: 0.08, y: 0.08, w: 0.84, h: 0.84, fill: '#ffffff', stroke: '#1b3fa0', sw: 0.01 }, { type: 'text', key: 'title', x: 0.12, y: 0.3, w: 0.76, h: 0.2, size: 0.1, bold: true, color: '#1b3fa0' }, { type: 'text', key: 'sub', x: 0.12, y: 0.52, w: 0.76, h: 0.12, size: 0.05, color: '#444444' }, { type: 'sticker', char: '★', x: 0.4, y: 0.7, w: 0.2, h: 0.2 }]],
  ['poster', 1240, 1754, [{ type: 'shape', shape: 'rect', x: 0, y: 0, w: 1, h: 0.35, fill: '#b00020' }, { type: 'text', key: 'title', x: 0.08, y: 0.1, w: 0.84, h: 0.15, size: 0.09, bold: true, color: '#ffffff' }, { type: 'text', key: 'sub', x: 0.08, y: 0.42, w: 0.84, h: 0.1, size: 0.045, color: '#222222' }]],
  ['story', 1080, 1920, [{ type: 'shape', shape: 'rect', x: 0, y: 0, w: 1, h: 1, fill: '#0f766e' }, { type: 'text', key: 'title', x: 0.08, y: 0.38, w: 0.84, h: 0.14, size: 0.1, bold: true, color: '#ffffff' }, { type: 'text', key: 'sub', x: 0.08, y: 0.55, w: 0.84, h: 0.08, size: 0.05, color: '#ffe14d' }]],
  ['invite', 1480, 1050, [{ type: 'shape', shape: 'rect', x: 0, y: 0, w: 1, h: 1, fill: '#fdf6e3' }, { type: 'shape', shape: 'rect', x: 0.04, y: 0.05, w: 0.92, h: 0.9, fill: '#ffffff', stroke: '#7c5a00', sw: 0.006 }, { type: 'text', key: 'title', x: 0.1, y: 0.25, w: 0.8, h: 0.18, size: 0.1, bold: true, color: '#7c5a00', font: 'serif' }, { type: 'text', key: 'sub', x: 0.1, y: 0.5, w: 0.8, h: 0.12, size: 0.05, color: '#333333', font: 'serif' }]],
  ['business', 1050, 600, [{ type: 'shape', shape: 'rect', x: 0, y: 0, w: 1, h: 1, fill: '#ffffff' }, { type: 'shape', shape: 'rect', x: 0, y: 0, w: 0.04, h: 1, fill: '#1b3fa0' }, { type: 'text', key: 'title', x: 0.1, y: 0.22, w: 0.8, h: 0.2, size: 0.12, bold: true, color: '#1b3fa0', align: 'left' }, { type: 'text', key: 'sub', x: 0.1, y: 0.52, w: 0.8, h: 0.2, size: 0.07, color: '#333333', align: 'left' }]],
];
/** Zip layout of a saved project: project.json + assets/<name> (pictures as they were). */
export function packProject(zipSync, project, assets) { const files = { 'project.json': [new TextEncoder().encode(JSON.stringify(project)), { level: 6 }] }; for (const [k, v] of Object.entries(assets)) if (/^[\w-]{1,40}$/.test(k)) files[`assets/${k}`] = [v, { level: 0 }]; return zipSync(files); }
export function unpackProject(unzipSync, bytes) { const f = unzipSync(bytes), raw = f['project.json']; if (!raw) throw new Error('bad-project'); const p = cleanProject(JSON.parse(new TextDecoder().decode(raw))); if (!p) throw new Error('bad-project'); const assets = {}; for (const [k, v] of Object.entries(f)) if (k.startsWith('assets/') && v.length < 30e6) assets[k.slice(7)] = v; return { project: p, assets }; }
