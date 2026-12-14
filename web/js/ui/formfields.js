// Real form fields drawn on top of the page (text, check box, radio, drop-down) so the person types straight into the form. Values are kept in `values` {fieldName: value}
// and written into the PDF by pdf/acroform.js when saving. Positions come from pdf.js (converted to the page as shown, so rotated pages work too).
import { h } from '../util.js';
import { t } from '../i18n.js';
import { kindOfLabel, valueFor } from '../pdf/fields.js';
import { profileFrom } from '../templates.js';
import { radioOptions } from '../pdf/acroform.js';
const TYPES = ['text', 'checkbox', 'radiobutton', 'combobox', 'listbox'];
/** [{name, type, page, x, y, w, h (fractions of the page, top-left), value, exportValue, items, multiline, label}] for every fillable field. */
export async function loadFields(pdf, bytes) {
  const objs = await pdf.getFieldObjects().catch(() => null); if (!objs) return [];
  const opts = await radioOptions(bytes).catch(() => ({})), vps = new Map(), annots = new Map(), out = [];
  const radioValue = async (pageIdx, id) => { if (!annots.has(pageIdx)) annots.set(pageIdx, new Map((await (await pdf.getPage(pageIdx + 1)).getAnnotations()).map((a) => [a.id, a.buttonValue]))); return annots.get(pageIdx).get(id); }; // pdf.js gives a radio button's own value only on the annotation
  for (const [name, list] of Object.entries(objs)) for (const f of list) {
    if (f.readOnly || f.hidden || !f.rect || f.page == null || !TYPES.includes(f.type) || out.length >= 600) continue;
    if (!vps.has(f.page)) vps.set(f.page, (await pdf.getPage(f.page + 1)).getViewport({ scale: 1 }));
    const vp = vps.get(f.page), [x1, y1, x2, y2] = vp.convertToViewportRectangle(f.rect), x = Math.min(x1, x2), y = Math.min(y1, y2), w = Math.abs(x2 - x1), hh = Math.abs(y2 - y1); if (w < 4 || hh < 4) continue;
    out.push({ name, type: f.type, page: f.page + 1, x: x / vp.width, y: y / vp.height, w: w / vp.width, h: hh / vp.height, value: f.value, exportValue: f.type === 'radiobutton' ? radioName(opts[name], await radioValue(f.page, f.id)) : f.exportValue, items: f.items || [], multiline: !!f.multiline, label: f.alternativeText || name });
  }
  return out;
}
/** The option name for a radio widget: pdf.js reports an index ("1") when the file keeps its names in /Opt. */
const radioName = (options, v) => (/^\d+$/.test(v ?? '') && options?.[+v] !== undefined ? options[+v] : v);
const isOn = (v) => v === true || (typeof v === 'string' && v !== '' && v !== 'Off' && v !== 'false');
/** Builds the control for one field. get/set read and write the person's value. Returns the element (with `.refresh()` to show a value set from outside). */
export function fieldEl(f, get, set) {
  let el;
  if (f.type === 'text') {
    el = h(f.multiline ? 'textarea' : 'input', { class: 'ff', dir: 'auto', 'aria-label': f.label, maxlength: 2000 }); if (!f.multiline) el.type = 'text';
    el.value = get() ?? (typeof f.value === 'string' ? f.value : ''); el.addEventListener('input', () => set(el.value)); el.refresh = () => { el.value = get() ?? ''; };
  } else if (f.type === 'checkbox') {
    const on = () => (get() !== undefined ? !!get() : isOn(f.value)); el = h('button', { class: 'ff ff-box', type: 'button', role: 'checkbox', 'aria-label': f.label });
    const paint = () => { el.setAttribute('aria-checked', String(on())); el.textContent = on() ? '✓' : ''; }; el.addEventListener('click', () => { set(!on()); paint(); }); el.refresh = paint; paint();
  } else if (f.type === 'radiobutton') {
    const cur = () => (get() !== undefined ? get() : f.value); el = h('button', { class: 'ff ff-box ff-radio', type: 'button', role: 'radio', 'aria-label': `${f.label}: ${f.exportValue}` });
    const paint = () => { el.setAttribute('aria-checked', String(cur() === f.exportValue)); el.textContent = cur() === f.exportValue ? '●' : ''; }; el.addEventListener('click', () => { set(f.exportValue); document.querySelectorAll(`.ff-radio[data-field="${CSS.escape(f.name)}"]`).forEach((b) => b.refresh()); }); el.refresh = paint; el.dataset.field = f.name; paint();
  } else {
    const cur = () => (get() !== undefined ? get() : Array.isArray(f.value) ? f.value[0] : f.value); el = h('select', { class: 'ff', 'aria-label': f.label }, h('option', { value: '' }, '—'), ...f.items.map((o) => h('option', { value: o.exportValue }, o.displayValue || o.exportValue)));
    el.value = cur() ?? ''; el.addEventListener('change', () => set(el.value)); el.refresh = () => { el.value = cur() ?? ''; };
  }
  el.style.left = `${f.x * 100}%`; el.style.top = `${f.y * 100}%`; el.style.width = `${f.w * 100}%`; el.style.height = `${f.h * 100}%`;
  if (f.type !== 'checkbox' && f.type !== 'radiobutton') el.style.fontSize = `${Math.max(0.9, Math.min(f.multiline ? 2.2 : 3.2, f.h * 100 * 0.62))}cqh`; // relative to the page's height, so it follows zoom
  return el;
}
/** Fills empty text fields whose name looks like a known kind (name, e-mail, phone, id, address, date) from the saved details. Returns how many were filled. */
export function fillFromDetails(fields, values, profile = profileFrom()) {
  let n = 0;
  for (const f of fields) {
    if (f.type !== 'text' || (values[f.name] ?? f.value)) continue; const kind = kindOfLabel(`${f.name} ${f.label}`.replace(/[_.\-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')), v = kind && valueFor(kind, profile); if (!v) continue;
    values[f.name] = v; n++; f.el?.refresh?.();
  }
  return n;
}
export const formHint = (n) => t('e.formHint', { n });
