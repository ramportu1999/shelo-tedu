# -*- coding: utf-8 -*-
"""מכין מהלוגו (תמונות/logo.jpeg) את קבצי המיתוג לאתר:
  public/images/logo.png      – הלוגו בלי רקע (שקוף), חתוך צמוד לטקסט
  public/favicon.ico          – סמל ללשונית הדפדפן, 16/32/48 פיקסלים (מהלוגו העגול, רקע שקוף)
  public/favicon.png          – אותו סמל ב-96 פיקסלים, לתוצאות החיפוש
  public/apple-touch-icon.png – סמל למסך הבית בטלפון (מהלוגו העגול)
את תמונת השיתוף (og.png) מכין scripts/make-og.mjs, אחרי הרצת הסקריפט הזה.
הרצה: py -3.9 -E -X utf8 scripts/make-brand-images.py   (צריך Pillow)
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'תמונות' / 'logo.jpeg'
INK = (24, 8, 115)       # צבע הטקסט בלוגו = --brand באתר
PAPER = (254, 251, 234)  # צבע הרקע בלוגו = --bg באתר
SRC_ROUND = ROOT / 'תמונות' / 'לוגו קטן שלא תדעו.jpeg'  # הלוגו העגול, לסמלים
ROUND_INK = (23, 7, 106)  # צבע המסגרת והטקסט בלוגו העגול
ROUND_PAPER = (248, 245, 238)  # צבע הרקע בתוך העיגול
# בגדלים הקטנים הסמל מצויר מחדש: מסגרת (בפיקסלים) עבה מספיק כדי להיראות, ואותיות מעובות קצת
SMALL_ICONS = ((16, 1.0, 0.30), (32, 1.25, 0.30), (48, 1.6, 0.20))  # גודל, עובי מסגרת, עיבוי
SMALL_TEXT_WIDTH = 0.72  # רוחב הטקסט מתוך קוטר העיגול


def ink_alpha(img):
    """שקיפות לפי המרחק מצבע הרקע: רקע = שקוף, טקסט = אטום, קצוות חלקים."""
    gray = img.convert('L')
    paper = sum(PAPER) / 3
    ink = sum(INK) / 3
    return gray.point(lambda v: max(0, min(255, round((paper - v) / (paper - ink) * 255))))


def transparent(img):
    out = Image.new('RGBA', img.size, INK + (0,))
    out.putalpha(ink_alpha(img))
    return out


def main():
    src = Image.open(SRC).convert('RGB')
    alpha = ink_alpha(src)
    left, top, right, bottom = alpha.point(lambda v: 255 if v > 40 else 0).getbbox()
    pad = 6
    box = (left - pad, top - pad, right + pad, bottom + pad)
    logo = transparent(src.crop(box))
    logo.save(ROOT / 'public' / 'images' / 'logo.png', optimize=True)
    print('logo.png', logo.size)

    # הסמל (לשונית, תוצאות החיפוש, מסך הבית בטלפון): הלוגו העגול, בלי הפינות השחורות שבקובץ.
    # העיגול בקובץ לא עגול לגמרי, אז השקיפות נקבעת לפי הצבע: שחור = שקוף. לשחור אין כחול,
    # ולמסגרת, לטקסט ולרקע שבתוך העיגול יש, כך שהמסגרת נשארת שלמה וקצה העיגול חלק.
    round_src = Image.open(SRC_ROUND).convert('RGB')
    alpha = round_src.getchannel('B').point(lambda v: max(0, min(255, round((v - 10) / (ROUND_INK[2] - 10) * 255))))
    disk = Image.new('RGBA', round_src.size, ROUND_INK + (0,))
    disk.paste(round_src, mask=alpha.point(lambda v: 255 if v >= 255 else 0))  # צבע מקורי רק במקום אטום
    disk.putalpha(alpha)
    left, top, right, bottom = alpha.point(lambda v: 255 if v > 128 else 0).getbbox()
    side = max(right - left, bottom - top)
    cx, cy = (left + right) / 2, (top + bottom) / 2
    disk = disk.crop((round(cx - side / 2), round(cy - side / 2), round(cx + side / 2), round(cy + side / 2)))
    for name, size, background in (('favicon.png', 96, None), ('apple-touch-icon.png', 180, ROUND_PAPER)):
        icon = disk.resize((size, size), Image.LANCZOS)
        if background:  # בטלפון אין שקיפות: הפינות היו נצבעות שחור
            tile = Image.new('RGBA', (size, size), background + (255,))
            tile.alpha_composite(icon)
            icon = tile
        icon.save(ROOT / 'public' / name, optimize=True)
        print(name, icon.size)

    text = round_text(round_src)
    small = [small_icon(text, *spec) for spec in SMALL_ICONS]
    small[-1].save(ROOT / 'public' / 'favicon.ico', sizes=[im.size for im in small], append_images=small[:-1])
    print('favicon.ico', [im.size for im in small])


def round_text(src):
    """הטקסט שבתוך הלוגו העגול, כמסכה: כמה כחול יש בכל נקודה (בלי המסגרת). מחזיר גם את מיקומו."""
    cx, cy, inner = 621.5, 627, 560  # מרכז העיגול בקובץ, ורדיוס שבתוך המסגרת
    ink = src.getchannel('B').point(lambda v: max(0, min(255, round((ROUND_PAPER[2] - v) / (ROUND_PAPER[2] - ROUND_INK[2]) * 255))))
    inside = Image.new('L', src.size, 0)
    ImageDraw.Draw(inside).ellipse((cx - inner, cy - inner, cx + inner, cy + inner), fill=255)
    mask = ImageChops.multiply(ink, inside)
    box = mask.point(lambda v: 255 if v > 128 else 0).getbbox()
    diameter = 1188
    offset = (((box[0] + box[2]) / 2 - cx) / diameter, ((box[1] + box[3]) / 2 - cy) / diameter)
    return mask.crop(box), offset


def small_icon(text, size, ring, bold):
    """הסמל בגודל קטן, מצויר בהגדלה פי 16 ומוקטן: עיגול בצבע הרקע, מסגרת, והטקסט מהלוגו."""
    (mask, (dx, dy)), n = text, 16
    big = size * n
    navy = Image.new('RGBA', (big, big), ROUND_INK + (255,))
    paper = Image.new('RGBA', (big, big), ROUND_PAPER + (255,))
    out = Image.new('RGBA', (big, big), ROUND_PAPER + (0,))
    disk = Image.new('L', (big, big), 0)
    ImageDraw.Draw(disk).ellipse((0, 0, big - 1, big - 1), fill=255)
    out = Image.composite(navy, out, disk)
    rw = ring * n
    inner = Image.new('L', (big, big), 0)
    ImageDraw.Draw(inner).ellipse((rw, rw, big - 1 - rw, big - 1 - rw), fill=255)
    out = Image.composite(paper, out, inner)
    w = round(big * SMALL_TEXT_WIDTH)
    h = round(mask.height * w / mask.width)
    t = mask.resize((w, h), Image.LANCZOS)
    if bold:
        t = t.filter(ImageFilter.MaxFilter(max(3, round(bold * n) | 1)))
    layer = Image.new('L', (big, big), 0)
    layer.paste(t, (round((big - w) / 2 + dx * big), round((big - h) / 2 + dy * big)))
    out = Image.composite(navy, out, layer)
    icon = out.resize((size, size), Image.LANCZOS)
    sharp = icon.convert('RGB').filter(ImageFilter.UnsharpMask(radius=0.6, percent=60, threshold=0))
    sharp.putalpha(icon.getchannel('A'))
    return sharp


if __name__ == '__main__':
    main()
