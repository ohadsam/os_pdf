// Table of contents of a PDF as a flat list [{title, page, level}] (pure: works on any object with getOutline/getDestination/getPageIndex). Bounded and forgiving: a broken entry keeps its title with page 0.
export async function outlineOf(pdf, { max = 500, depth = 6 } = {}) {
  const out = [], raw = await Promise.resolve(pdf.getOutline?.()).catch(() => null); if (!Array.isArray(raw)) return out;
  const walk = async (items, level) => {
    for (const it of items) {
      if (out.length >= max || level > depth) return;
      let page = 0;
      try { let d = it.dest; if (typeof d === 'string') d = await pdf.getDestination(d); if (Array.isArray(d)) page = (d[0] && typeof d[0] === 'object' ? await pdf.getPageIndex(d[0]) : Number(d[0])) + 1; } catch { page = 0; }
      const title = String(it.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 160); if (title) out.push({ title, page: Number.isFinite(page) && page > 0 ? page : 0, level });
      if (Array.isArray(it.items) && it.items.length) await walk(it.items, level + 1);
    }
  };
  await walk(raw, 0); return out;
}
