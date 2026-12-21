// Pure: where an item goes when it is lined up with the page. All numbers are fractions of the page (0..1); w/h are the item's size.
export const ALIGN = ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom'];
const M = 0.04;
/** @returns {{x?:number,y?:number}} only the coordinate that changes */
export function alignPatch(how, w, h) {
  const cw = Math.min(1, Math.max(0, w)), ch = Math.min(1, Math.max(0, h));
  switch (how) {
    case 'left': return { x: M };
    case 'hcenter': return { x: (1 - cw) / 2 };
    case 'right': return { x: Math.max(0, 1 - cw - M) };
    case 'top': return { y: M };
    case 'vcenter': return { y: (1 - ch) / 2 };
    case 'bottom': return { y: Math.max(0, 1 - ch - M) };
    default: return {};
  }
}
