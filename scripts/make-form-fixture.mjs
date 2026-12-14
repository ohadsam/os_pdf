// Builds tests/fixtures/acroform.pdf: a small real AcroForm (text, multiline, check box, radio group, drop-down) for the form-filling tests. Run: node scripts/make-form-fixture.mjs
import { writeFileSync } from 'node:fs';
const { PDFDocument, StandardFonts } = await import('../web/vendor/pdf-lib.esm.min.js');
const doc = await PDFDocument.create(), page = doc.addPage([595, 842]), font = await doc.embedFont(StandardFonts.Helvetica), form = doc.getForm();
const label = (s, y) => page.drawText(s, { x: 50, y: y + 4, size: 12, font });
page.drawText('Registration form', { x: 50, y: 780, size: 20, font });
label('Full name:', 730); form.createTextField('full_name').addToPage(page, { x: 160, y: 725, width: 250, height: 22 });
label('Email:', 690); form.createTextField('email').addToPage(page, { x: 160, y: 685, width: 250, height: 22 });
label('ID number:', 650); form.createTextField('id_number').addToPage(page, { x: 160, y: 645, width: 150, height: 22 });
label('City:', 610); const c = form.createDropdown('city'); c.addOptions(['Tel Aviv', 'Haifa', 'Jerusalem']); c.addToPage(page, { x: 160, y: 605, width: 150, height: 22 });
label('Size:', 570); const r = form.createRadioGroup('size'); for (const [i, o] of ['S', 'M', 'L'].entries()) { r.addOptionToPage(o, page, { x: 160 + i * 50, y: 565, width: 18, height: 18 }); page.drawText(o, { x: 182 + i * 50, y: 570, size: 11, font }); }
label('I agree:', 530); form.createCheckBox('agree').addToPage(page, { x: 160, y: 525, width: 18, height: 18 });
label('Notes:', 490); const n = form.createTextField('notes'); n.enableMultiline(); n.addToPage(page, { x: 160, y: 400, width: 300, height: 100 });
writeFileSync('tests/fixtures/acroform.pdf', await doc.save()); console.log('tests/fixtures/acroform.pdf');
