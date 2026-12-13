#!/usr/bin/env python3
"""Regenerates tests/fixtures/* (small sample files used by unit + e2e tests). Needs python-docx, openpyxl, LibreOffice (soffice). Output is committed."""
import subprocess, shutil, os, datetime
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
import openpyxl
out = 'tests/fixtures'; os.makedirs(out, exist_ok=True)
def rtl(p):
    pPr = p._p.get_or_add_pPr(); b = OxmlElement('w:bidi'); pPr.append(b)
    for r in p.runs:
        rPr = r._r.get_or_add_rPr(); e = OxmlElement('w:rtl'); rPr.append(e)
d = Document()
d.add_heading('Quarterly report', 1)
p = d.add_paragraph('This is a ') ; r = p.add_run('bold'); r.bold = True; p.add_run(' and an '); r = p.add_run('italic'); r.italic = True; p.add_run(' word in English.')
p = d.add_paragraph('שלום עולם, זו פסקה בעברית עם מספר 12345 ומילה English באמצע.'); rtl(p)
d.add_paragraph('First bullet', style='List Bullet'); d.add_paragraph('Second bullet', style='List Bullet')
t = d.add_table(rows=2, cols=3); t.style = 'Table Grid'
for i, row in enumerate([['Name', 'Qty', 'Price'], ['Apple', '3', '4.50']]):
    for j, v in enumerate(row): t.cell(i, j).text = v
d.save(f'{out}/sample.docx')
f = Document(); f.add_paragraph('Application form')
for l in ['Name: ____________', 'Phone: ____________', 'Email: ____________', 'Date: ____________', 'Signature: ____________']: f.add_paragraph(l)
p = f.add_paragraph('שם: ____________'); rtl(p); p = f.add_paragraph('טלפון: ____________'); rtl(p); p = f.add_paragraph('חתימה: ____________'); rtl(p)
f.save('/tmp/form.docx')
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Sales'
ws.append(['Item', 'Qty', 'Price', 'Date', 'Rate', 'שם']); ws.append(['Apple', 3, 4.5, datetime.date(2026, 3, 14), 0.125, 'תפוח']); ws.append(['Pear', 10, 1234.5, datetime.date(2026, 12, 1), 0.5, 'אגס'])
ws['D2'].number_format = 'DD/MM/YYYY'; ws['D3'].number_format = 'DD/MM/YYYY'; ws['E2'].number_format = '0.0%'; ws['E3'].number_format = '0%'; ws['C3'].number_format = '#,##0.00'
ws2 = wb.create_sheet('Second'); ws2.append(['x', 'y']); ws2.append([1, 2])
wb.save(f'{out}/sample.xlsx')
open(f'{out}/sample.csv', 'w', encoding='utf-8').write('name,city,note\n"Cohen, Dan",תל אביב,"says ""hi"""\nLevi,Haifa,ok\n')
def conv(src, fmt, dst_name):
    subprocess.run(['soffice', '--headless', '--convert-to', fmt, '--outdir', '/tmp/lo', src], check=True, capture_output=True)
    shutil.copy(f'/tmp/lo/{os.path.splitext(os.path.basename(src))[0]}.{fmt.split(":")[0]}', f'{out}/{dst_name}')
conv(f'{out}/sample.xlsx', 'xls', 'sample.xls'); conv(f'{out}/sample.docx', 'doc', 'sample.doc'); conv('/tmp/form.docx', 'pdf', 'form.pdf'); conv(f'{out}/sample.docx', 'pdf', 'sample.pdf')
print('ok')
