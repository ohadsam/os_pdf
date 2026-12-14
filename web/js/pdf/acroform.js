// Native AcroForm filling: writes real field values (text, check boxes, radio groups, drop-downs) into a copy of the PDF with pdf-lib and draws proper appearances,
// so the filled form looks right in every viewer. Hebrew text gets its visual order in the appearance while the stored value stays in logical order.
import { loadPdfLib, loadFontkit, fontBytes } from './vendor.js';
import { toVisual, hasRtl } from './bidi.js';
/** values: {fieldName: string | boolean}. Returns the bytes of a NEW file. flatten = make the filled fields part of the page (no longer editable). */
export async function fillForm(bytes, values, { flatten = false, fontkit = null, fontData = null } = {}) { // fontkit / fontData: injected by tests (node has no document to load them with)
  const L = await loadPdfLib(), { PDFDocument, PDFName, PDFHexString, TextAlignment, PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList } = L;
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false }); doc.registerFontkit(fontkit || await loadFontkit());
  const form = doc.getForm(), font = await doc.embedFont(fontData || await fontBytes(false, false), { subset: true }), has = new Set(font.getCharacterSet()), logical = [];
  const safe = (s) => [...s].map((c) => (c === '\n' || has.has(c.codePointAt(0)) ? c : '?')).join('');
  for (const [name, v] of Object.entries(values || {})) {
    let f; try { f = form.getField(name); } catch { continue; } // a name that is not in the file is ignored
    try {
      if (f instanceof PDFTextField) {
        const max = f.getMaxLength(), s = safe(String(v ?? '')).slice(0, max || 5000), rtl = hasRtl(s);
        if (f.isMultiline()) f.setFontSize(11); // automatic size is huge in a tall box
        f.setAlignment(rtl ? TextAlignment.Right : TextAlignment.Left); f.setText(rtl ? s.split('\n').map((l) => toVisual(l)).join('\n') : s); if (rtl) logical.push([f, s]);
      } else if (f instanceof PDFCheckBox) { if (v) f.check(); else f.uncheck(); }
      else if ((f instanceof PDFRadioGroup || f instanceof PDFDropdown || f instanceof PDFOptionList) && f.getOptions().includes(String(v))) f.select(String(v));
    } catch { /* one bad field never blocks the rest */ }
  }
  form.updateFieldAppearances(font);
  for (const [f, s] of logical) f.acroField.dict.set(PDFName.of('V'), PDFHexString.fromText(s)); // the value other programs read is the real (logical) text
  if (flatten) form.flatten({ updateFieldAppearances: false });
  return doc.save();
}
/** What the file's form currently holds: [{name, type, value}] (used by tests and the "has a form" check). */
export async function readForm(bytes) {
  const { PDFDocument, PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList } = await loadPdfLib(), doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false });
  return doc.getForm().getFields().map((f) => ({ name: f.getName(), type: f instanceof PDFTextField ? 'text' : f instanceof PDFCheckBox ? 'checkbox' : f instanceof PDFRadioGroup ? 'radio' : f instanceof PDFDropdown ? 'dropdown' : f instanceof PDFOptionList ? 'list' : 'other',
    value: f instanceof PDFTextField ? f.getText() ?? '' : f instanceof PDFCheckBox ? f.isChecked() : f instanceof PDFRadioGroup ? f.getSelected() ?? '' : f instanceof PDFDropdown || f instanceof PDFOptionList ? f.getSelected().join(',') : '' }));
}
/** Radio groups' option names exactly as fillForm() expects them: {groupName: [option, ...]} in widget order (pdf.js only reports the widget's index when the file has an /Opt list). */
export async function radioOptions(bytes) {
  const { PDFDocument, PDFRadioGroup } = await loadPdfLib(), doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false }), out = {};
  for (const f of doc.getForm().getFields()) if (f instanceof PDFRadioGroup) out[f.getName()] = f.getOptions();
  return out;
}
