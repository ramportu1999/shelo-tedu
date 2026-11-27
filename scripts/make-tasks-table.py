# -*- coding: utf-8 -*-
"""יוצר את טבלת המשימות להורדה (Excel) מתוך content/tasks.json.
להריץ אחרי כל שינוי ב-tasks.json:
  py -E -X utf8 scripts/make-tasks-table.py
ואחר כך להפיק PDF להדפסה (Windows עם Excel; הסקריפט יוצר גרסת הדפסה בלי סטטוסים וממיר אותה):
  powershell -File scripts/make-tasks-pdf.ps1
(דורש openpyxl: py -m pip install --user openpyxl)
"""
import json
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule

import sys, tempfile
ROOT = Path(__file__).resolve().parent.parent
# גרסת הדפסה: עמודת הסטטוס ריקה (מסמנים ביד) ושורות נמוכות יותר
PRINT = '--print' in sys.argv
data = json.loads((ROOT / 'content' / 'tasks.json').read_text(encoding='utf8'))
site = json.loads((ROOT / 'content' / 'site.json').read_text(encoding='utf8'))
statuses = data['statuses']
tasks = data['tasks']
EXTRA_ROWS = 8  # שורות ריקות למשימות נוספות

wb = Workbook()
ws = wb.active
ws.title = 'צקליסט מעקב'
ws.sheet_view.rightToLeft = True

font = 'Arial'
thin = Side(style='thin', color='C9BCAD')
border = Border(left=thin, right=thin, top=thin, bottom=thin)
wrap = Alignment(wrap_text=True, vertical='top', horizontal='right', readingOrder=2)
center = Alignment(wrap_text=True, vertical='top', horizontal='center', readingOrder=2)

ws.merge_cells('A1:D1')
ws['A1'] = 'צ׳קליסט מעקב · מה צריך להסדיר אחרי הפטירה?'
ws['A1'].font = Font(name=font, size=15, bold=True, color='2B2724')
ws['A1'].alignment = Alignment(horizontal='right', vertical='center', readingOrder=2)
ws.row_dimensions[1].height = 28

ws.merge_cells('A2:D2')
ws['A2'] = 'סטטוסים · ' + ', '.join(statuses) + '.'
ws['A2'].font = Font(name=font, size=10, color='5E564F')
ws['A2'].alignment = Alignment(horizontal='right', readingOrder=2)

ws.merge_cells('A3:D3')
ws['A3'] = f"{site['name']} · {site['siteUrl'].replace('https://', '').rstrip('/')}"
ws['A3'].font = Font(name=font, size=9, color='8A7F76')
ws['A3'].alignment = Alignment(horizontal='right', readingOrder=2)

HEADER_ROW = 5
headers = ['משימה', 'מתי כדאי לבדוק?', 'סטטוס', 'הערות']
for col, h in enumerate(headers, start=1):
    c = ws.cell(row=HEADER_ROW, column=col, value=h)
    c.font = Font(name=font, size=11, bold=True, color='2C4F43')
    c.fill = PatternFill('solid', fgColor='E5EEE9')
    c.border = border
    c.alignment = center if col == 3 else wrap
ws.row_dimensions[HEADER_ROW].height = 22

first = HEADER_ROW + 1
default = '' if PRINT else statuses[0]
rows = [(t['text'], t['when'], default) for t in tasks] + [('', '', default)] * EXTRA_ROWS
for i, (text, when, status) in enumerate(rows):
    r = first + i
    for col, v in enumerate([text, when, status, ''], start=1):
        c = ws.cell(row=r, column=col, value=v or None)
        c.font = Font(name=font, size=11, bold=(col == 1))
        c.border = border
        c.alignment = center if col == 3 else wrap
    ws.row_dimensions[r].height = 26 if PRINT else 34
last = first + len(rows) - 1

dv = DataValidation(type='list', formula1='"' + ','.join(statuses) + '"', allow_blank=True,
                    showErrorMessage=True, errorTitle='סטטוס', error='בחרו סטטוס מהרשימה.')
ws.add_data_validation(dv)
dv.add(f'C{first}:C{last}')

# צבע עדין לפי סטטוס
rng = f'A{first}:D{last}'
for status, fill, color in [
    ('בטיפול', 'FBF1DC', None),
    ('ממתין לתשובה', 'E6EEF7', None),
    ('הושלם', 'E3F0E8', '2C4F43'),
    ('לא רלוונטי', 'F2EFEB', '8A7F76'),
]:
    ws.conditional_formatting.add(rng, FormulaRule(
        formula=[f'$C{first}="{status}"'], fill=PatternFill('solid', fgColor=fill, bgColor=fill),
        font=Font(color=color) if color else None))

for col, width in zip('ABCD', [50, 24, 16, 44]):
    ws.column_dimensions[col].width = width

ws.freeze_panes = f'A{first}'
ws.print_title_rows = f'{HEADER_ROW}:{HEADER_ROW}'
ws.page_setup.orientation = 'landscape'
ws.page_setup.paperSize = ws.PAPERSIZE_A4
ws.page_setup.fitToWidth = 1
ws.page_setup.fitToHeight = 0
ws.sheet_properties.pageSetUpPr.fitToPage = True
ws.print_options.horizontalCentered = True
ws.page_margins.left = ws.page_margins.right = 0.4
ws.page_margins.top = ws.page_margins.bottom = 0.5

wb.properties.title = 'צ׳קליסט מעקב · שלא תדעו'
wb.properties.creator = ''
wb.properties.lastModifiedBy = ''

out = Path(tempfile.gettempdir()) / 'shelo-tedu-checklist-print.xlsx' if PRINT else ROOT / 'public' / 'files' / 'checklist.xlsx'
wb.save(out)
print('saved', out, len(tasks), 'tasks +', EXTRA_ROWS, 'empty rows')
