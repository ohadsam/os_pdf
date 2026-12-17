// Document information (title, author, subject, keywords) and "make the form fields permanent", on a copy of the file.
import { loadPdfLib } from './vendor.js';
const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
/** @param {Uint8Array} bytes @param {{title?:string,author?:string,subject?:string,keywords?:string}} info empty value = remove */
export async function setInfo(bytes, info) {
  const { PDFDocument } = await loadPdfLib(), doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false });
  doc.setTitle(clip(info.title, 200)); doc.setAuthor(clip(info.author, 120)); doc.setSubject(clip(info.subject, 200)); doc.setKeywords(clip(info.keywords, 300).split(/[,;]+/).map((x) => x.trim()).filter(Boolean));
  return doc.save();
}
/** Turns fillable fields into fixed text (the text stays selectable). Returns {bytes, fields}. */
export async function flattenForm(bytes) {
  const { PDFDocument } = await loadPdfLib(), doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false }), form = doc.getForm(), n = form.getFields().length;
  if (n) form.flatten(); return { bytes: await doc.save(), fields: n };
}
