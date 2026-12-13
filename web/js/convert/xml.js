// Pure: a tiny, forgiving XML parser for OOXML (docx/xlsx). Namespaces are stripped ("w:p" -> "p"). No DOM, no entity expansion beyond the five basics.
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => { if (e[0] !== '#') return ENT[e.toLowerCase()]; const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; });
/** @returns {{name:string, attrs:Object, kids:any[], text:string}} root element. Text nodes are strings in kids. */
export function parseXml(src) {
  const root = { name: '#root', attrs: {}, kids: [], text: '' }, stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m, depth = 0;
  while ((m = re.exec(src))) {
    if (m[1] !== undefined) { stack[stack.length - 1].kids.push(m[1]); continue; }
    if (m[6] !== undefined) { const top = stack[stack.length - 1]; top.kids.push(decode(m[6])); continue; }
    if (!m[3]) continue;
    const name = m[3].replace(/^.*:/, '');
    if (m[2]) { if (stack.length > 1) stack.pop(); depth--; continue; }
    const attrs = {}; for (const a of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1].replace(/^.*:/, '')] = decode(a[2] ?? a[3]);
    const el = { name, attrs, kids: [], text: '' }; stack[stack.length - 1].kids.push(el);
    if (!m[5]) { if (++depth > 200) throw new Error('xml-too-deep'); stack.push(el); }
  }
  const textOf = (el) => { el.text = el.kids.map((k) => (typeof k === 'string' ? k : textOf(k))).join(''); return el.text; };
  textOf(root);
  return root.kids.find((k) => typeof k !== 'string') || root;
}
export const kids = (el, name) => (el ? el.kids.filter((k) => typeof k !== 'string' && (!name || k.name === name)) : []);
export const kid = (el, name) => kids(el, name)[0];
export function* walk(el) { for (const k of kids(el)) { yield k; yield* walk(k); } }
