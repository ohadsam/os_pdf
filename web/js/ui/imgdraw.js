// Drawing on a picture: pen, highlighter, line, arrow, rectangle, ellipse. One function draws a stroke onto any canvas context (the preview layer and the final picture use the same one).
export const DRAW_TOOLS = ['pen', 'marker', 'line', 'arrow', 'rect', 'ell'];
/** @param {CanvasRenderingContext2D} g @param {string} tool @param {number[][]} pts points in the context's own units (first = where the drag started) @param {number} w line width @param {string} color @param {boolean} fill */
export function drawStroke(g, tool, pts, w, color, fill = false) {
  if (!pts.length) return; const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
  g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = color; g.fillStyle = color; g.lineWidth = tool === 'marker' ? w * 3 : w;
  if (tool === 'marker') { g.globalAlpha = 0.4; g.lineCap = 'butt'; g.globalCompositeOperation = 'multiply'; }
  g.beginPath();
  if (tool === 'pen' || tool === 'marker') { pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (pts.length === 1) g.lineTo(ax + 0.1, ay); g.stroke(); }
  else if (tool === 'line' || tool === 'arrow') {
    g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
    if (tool === 'arrow' && Math.hypot(bx - ax, by - ay) > w * 2) { const a = Math.atan2(by - ay, bx - ax), L = Math.max(w * 4, 14); g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - L * Math.cos(a - 0.45), by - L * Math.sin(a - 0.45)); g.lineTo(bx - L * Math.cos(a + 0.45), by - L * Math.sin(a + 0.45)); g.closePath(); g.fill(); }
  } else if (tool === 'rect') { g.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay)); if (fill) g.fill(); else g.stroke(); }
  else if (tool === 'ell') { g.ellipse((ax + bx) / 2, (ay + by) / 2, Math.max(1, Math.abs(bx - ax) / 2), Math.max(1, Math.abs(by - ay) / 2), 0, 0, Math.PI * 2); if (fill) g.fill(); else g.stroke(); }
  g.restore();
}
