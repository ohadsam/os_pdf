// Writer themes: one tap gives the headings a colour and a size, without touching the text. Pure: takes the parsed blocks, returns new blocks.
export const THEMES = [
  { id: 'classic', h: null, scale: 1 },
  { id: 'blue', h: '#1b3fa0', scale: 1 },
  { id: 'green', h: '#0a7a3b', scale: 1 },
  { id: 'burgundy', h: '#8a1538', scale: 1 },
  { id: 'big', h: '#111111', scale: 1.25 },
];
export const themeOf = (id) => THEMES.find((x) => x.id === id) || THEMES[0];
/** Colours and scales the headings (blocks with a level) unless the person already styled a piece of text by hand. */
export function applyTheme(blocks, id) {
  const th = themeOf(id); if (th.id === 'classic') return blocks;
  return blocks.map((b) => {
    if (b.type !== 'p' || !b.level) return b;
    const size = Math.round((b.size || 11) * th.scale * 10) / 10;
    return { ...b, size, runs: b.runs.map((r) => ({ ...r, ...(th.h && !r.color ? { color: th.h } : {}), size: Math.round((r.size || b.size || 11) * th.scale * 10) / 10 })) };
  });
}
