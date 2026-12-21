// Pure: text lines of a page (from groupLines) -> paragraphs. Neighbouring lines with the same left edge (right edge for Hebrew), the same size and a normal line gap are one paragraph.
/** @param {{str:string,x:number,w:number,h:number,base:number,y:number,rtl:boolean,page:number}[]} lines @returns lines + paragraphs: {str,x,w,h,base,y,rtl,page,n,bottom} (bottom = lower edge of the last line) */
export function mergeParagraphs(lines) {
  const ls = [...lines].filter((l) => l.str).sort((a, b) => a.page - b.page || a.base - b.base), out = [], used = new Set();
  for (let i = 0; i < ls.length; i++) {
    if (used.has(i)) continue; used.add(i); const g = [ls[i]];
    for (let j = i + 1; j < ls.length; j++) {
      if (used.has(j)) continue; const last = g[g.length - 1], c = ls[j]; if (c.page !== last.page) break; const gap = c.base - last.base; if (gap > last.h * 2.2) break; if (gap < last.h * 0.8) continue;
      const edge = last.rtl ? Math.abs(c.x + c.w - (last.x + last.w)) : Math.abs(c.x - last.x), right = Math.max(...g.map((l) => l.x + l.w)), reach = last.rtl ? true : last.x + last.w >= right - last.h * 4;
      if (c.rtl === last.rtl && edge <= last.h * 1.2 && Math.abs(c.h - last.h) <= last.h * 0.2 && reach && g.length < 40) { g.push(c); used.add(j); }
    }
    const first = g[0], x = Math.min(...g.map((l) => l.x)), right = Math.max(...g.map((l) => l.x + l.w)), last = g[g.length - 1];
    out.push({ str: g.map((l) => l.str).join(' '), x, w: right - x, h: first.h, base: first.base, y: first.y, rtl: first.rtl, page: first.page, n: g.length, bottom: last.base + last.h * 0.3, pitch: g.length > 1 ? (last.base - first.base) / (g.length - 1) : 0 });
  }
  return out;
}
