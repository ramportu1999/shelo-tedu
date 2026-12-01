# -*- coding: utf-8 -*-
"""מתקן קובץ Word בעברית שנוצר אוטומטית ומוצג מיושר לשמאל:
- כל פסקה מוגדרת מימין לשמאל (w:bidi במקום הנכון לפי התקן; קודם הוא הופיע אחרי w:jc, ו-Word התעלם ממנו)
- היישור נקבע ל"התחלת השורה", שבפסקה מימין לשמאל היא הצד הימני
- הכתב העברי מקבל גודל והדגשה (w:szCs, w:bCs) כמו הטקסט, וסימון w:rtl
- גודל עמוד A4, ומוסרים פרטי יוצר ותמונה מקדימה מהקובץ
הרצה: py -3.9 -E -X utf8 scripts/fix-rtl-docx.py "קלט.docx" public/files/פלט.docx [jc]
"""
import re
import sys
import zipfile

src, dst = sys.argv[1], sys.argv[2]
JC = sys.argv[3] if len(sys.argv) > 3 else None  # לבדיקות בלבד: ערך jc מפורש


def fix_ppr(m):
    inner = m.group(1)
    if '<w:bidi' not in inner and '<w:jc' not in inner:
        return m.group(0)
    inner = re.sub(r'<w:bidi[^>]*/>', '', inner)
    inner = re.sub(r'<w:jc [^>]*/>', '', inner)
    # סדר לפי התקן: ... bidi, ... spacing, ind, ... jc
    inner = '<w:bidi/>' + inner
    if JC:
        inner += f'<w:jc w:val="{JC}"/>'
    return f'<w:pPr>{inner}</w:pPr>'


def fix_rpr(m):
    inner = m.group(1)
    size = re.search(r'<w:sz w:val="(\d+)"/>', inner)
    if size and '<w:szCs' not in inner:
        inner = inner.replace(size.group(0), size.group(0) + f'<w:szCs w:val="{size.group(1)}"/>')
    if re.search(r'<w:b/>', inner) and '<w:bCs' not in inner:
        inner = inner.replace('<w:b/>', '<w:b/><w:bCs/>')
    if '<w:b w:val="0"/>' in inner and '<w:bCs' not in inner:
        inner = inner.replace('<w:b w:val="0"/>', '<w:b w:val="0"/><w:bCs w:val="0"/>')
    if '<w:rtl' not in inner:
        inner += '<w:rtl/>'
    return f'<w:rPr>{inner}</w:rPr>'


def fix_document(xml):
    xml = re.sub(r'<w:pPr>(.*?)</w:pPr>', fix_ppr, xml)
    # גודל עמוד A4 (המקור היה בגודל Letter האמריקאי)
    xml = re.sub(r'<w:pgSz w:w="12240" w:h="15840"/>', '<w:pgSz w:w="11906" w:h="16838"/>', xml)
    return re.sub(r'<w:rPr>(.*?)</w:rPr>', fix_rpr, xml)


CORE = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
        'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" '
        'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>רשימת קניות לשבעה</dc:title>'
        '<dc:language>he-IL</dc:language></cp:coreProperties>')

with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        name = item.filename
        if name == 'docProps/thumbnail.jpeg':
            continue
        data = zin.read(name)
        if name == 'word/document.xml':
            data = fix_document(data.decode('utf-8')).encode('utf-8')
        elif name == 'docProps/core.xml':
            data = CORE.encode('utf-8')
        elif name == '_rels/.rels':
            data = re.sub(rb'<Relationship [^>]*thumbnail[^>]*/>', b'', data)
        elif name == '[Content_Types].xml':
            data = re.sub(rb'<Default Extension="jpeg"[^>]*/>', b'', data)
        zout.writestr(name, data)
print('נשמר:', dst)
