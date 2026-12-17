// Inline SVG icons (24x24, stroke). icon(name) -> <svg>. Built with DOM calls only. Directional icons carry .flip-rtl.
const NS = 'http://www.w3.org/2000/svg';
const P = {
  fView: 'M2 12Q12 2 22 12Q12 22 2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12', fEdit: 'M5 4H15L19 8V12M5 4V20H12M8 9H13M8 13H12M14 18L20 12L22 14L16 20L13 21Z', fSign: 'M3 17C7 17 8 5 12 6C16 7 8 20 13 17Q17 12 19 16L22 14M3 21H21', fPic: 'M3 5H21V19H3ZM3 16L8 11L13 16L16 13L21 18M17 8A1 1 0 1 1 15 8A1 1 0 1 1 17 8', fConv: 'M3 5H9V12H3ZM15 12H21V19H15ZM12 5H20L17 2M20 5L17 8M12 19H4L7 16M4 19L7 22', fSend: 'M3 4L21 12L3 20L7 12ZM7 12H21', fTpl: 'M5 3H15L19 7V21H5ZM15 3V7H19M8 11H16M8 15H16M8 18H12', fSafe: 'M8 3H20V16M4 7H16V21H4ZM7 14L10 17L14 12', 
  finger: 'M7 11a5 5 0 0 1 10 0v2M4.5 13a7.5 7.5 0 0 1 15-3M9 13v3a3 3 0 0 0 3 3M12 11v5M15 14v2M5 17v1',
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', file: 'M6 2h8l5 5v15H6zM14 2v5h5', open: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  sparkle: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 3v4M17 5h4', edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4', text: 'M5 6V4h14v2M12 4v16M9 20h6', sign: 'M3 18c3-6 5-6 6-2s3 3 5-2 4-3 7 1M3 21h18', image: 'M4 5h16v14H4zM8 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M4 17l5-5 4 4 3-3 4 4',
  convert: 'M4 8h13l-3-3M20 16H7l3 3', share: 'M12 3v12M7 8l5-5 5 5M5 14v6h14v-6', save: 'M5 3h12l3 3v15H5zM8 3v6h8V3M8 21v-7h8v7', download: 'M12 3v12M7 11l5 5 5-5M5 20h14',
  whatsapp: 'M4 20l1.5-4.2A8 8 0 1 1 8.2 18.6zM9 9c0 3 3 6 6 6l1-2-2-1-1 1c-1-.4-2-1.4-2.4-2.4l1-1-1-2z', mail: 'M3 6h18v12H3zM3 7l9 7 9-7', sms: 'M4 4h16v12H8l-4 4zM8 9h8M8 12h5',
  square: 'M4 5h16v14H4z', circle: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', arrow: 'M5 19L19 5M9 5h10v10', note: 'M4 4h16v11l-5 5H4zM15 20v-5h5M8 9h8M8 13h4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12l5 5 9-10', x: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7', more: 'M12 6h.01M12 12h.01M12 18h.01', settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19 12l2-1-2-4-2 .6-1.5-1L15 4h-4l-.5 2.6-1.5 1L7 7l-2 4 2 1v1l-2 1 2 4 2-.6 1.5 1L11 20h4l.5-2.6 1.5-1 2 .6 2-4-2-1z',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5', moon: 'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  update: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5', wand: 'M4 20L16 8M14 6l1-3 1 3 3 1-3 1-1 3-1-3-3-1zM18 14l.6-1.8L20 12l-1.4-.2L18 10l-.6 1.8L16 12z', calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', stamp: 'M8 14h8l1 4H7zM9 14v-3a3 3 0 1 1 6 0v3M5 21h14',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-4 4-6 8-6s8 2 8 6', pages: 'M7 3h10v14H7zM4 7v14h10', zoomIn: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12M21 21l-5-5M9 11h4M11 9v4', zoomOut: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12M21 21l-5-5M9 11h4',
  book: 'M5 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H5zM19 4h-6', undo: 'M9 14L4 9l5-5M4 9h9a6 6 0 0 1 0 12h-2', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  copy: 'M8 8h11v13H8zM5 16V3h11',
  toc: 'M4 6h2M9 6h11M4 12h2M9 12h11M4 18h2M9 18h11', expand: 'M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4', swap: 'M4 8h14l-3-3M20 16H6l3 3',
  italic: 'M10 4h8M6 20h8M14 4l-4 16',
  bold: 'M7 4h6a3.5 3.5 0 0 1 0 7H7zM7 11h7a3.5 3.5 0 0 1 0 7H7z', alignL: 'M4 6h16M4 10h10M4 14h16M4 18h10', alignC: 'M4 6h16M7 10h10M4 14h16M7 18h10', alignR: 'M4 6h16M10 10h10M4 14h16M10 18h10', alignA: 'M4 6h16M4 10h10M4 14h16M20 18H10M12 16l-2 2 2 2', bookmark: 'M6 3h12v18l-6-4-6 4z', style: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3',
  scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10', camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7', sound: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11', play: 'M7 4l12 8-12 8z', pause: 'M7 4h4v16H7zM13 4h4v16h-4z', stop: 'M6 6h12v12H6z',
  underline: 'M7 4v7a5 5 0 0 0 10 0V4M5 20h14', strike: 'M4 12h16M8.5 7.5C9 5.5 15 5 15.5 8M8.5 16.5c.5 2 6.5 2.5 7-.5', highlight: 'M9 15l7-7 3 3-7 7H9zM4 21h8M15 5l3 3', color: 'M6 17l6-13 6 13M8.5 12h7M4 21h16', fsize: 'M3 18l4-11 4 11M4.5 14h5M14 18l3-7 3 7M15 16h4',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', code: 'M8 8l-4 4 4 4M16 8l4 4-4 4M13 6l-2 12', checklist: 'M4 6l2 2 3-3M12 7h8M4 14l2 2 3-3M12 15h8', indent: 'M4 6h16M11 10h9M11 14h9M4 18h16M4 9l3 3-3 3', outdent: 'M4 6h16M11 10h9M11 14h9M4 18h16M7 9l-3 3 3 3',
  pagebreak: 'M4 12h3M10 12h4M17 12h3M6 3h12v6H6zM6 15h12v6H6z', alignJ: 'M4 6h16M4 10h16M4 14h16M4 18h16', redo: 'M15 14l5-5-5-5M20 9h-9a6 6 0 0 0 0 12h2', eraser: 'M4 17l9-11 7 6-6 7H8zM9 20h11', heading: 'M6 4v16M18 4v16M6 12h12',
  print: 'M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5',
};
export function icon(name, cls = '') {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', `ic ${cls}`.trim()); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', P[name] || P.file); s.append(p); return s;
}
