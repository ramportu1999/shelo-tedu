# -*- coding: utf-8 -*-
"""מכין מהלוגו (תמונות/logo.jpeg) את קבצי המיתוג לאתר:
  public/images/logo.png      – הלוגו בלי רקע (שקוף), חתוך צמוד לטקסט
  public/favicon.png          – סמל ללשונית הדפדפן (האות ש מהלוגו)
  public/apple-touch-icon.png – סמל למסך הבית בטלפון
את תמונת השיתוף (og.png) מכין scripts/make-og.mjs, אחרי הרצת הסקריפט הזה.
הרצה: py -3.9 -E -X utf8 scripts/make-brand-images.py   (צריך Pillow)
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'תמונות' / 'logo.jpeg'
INK = (24, 8, 115)       # צבע הטקסט בלוגו = --brand באתר
PAPER = (254, 251, 234)  # צבע הרקע בלוגו = --bg באתר
LETTER_SHIN = (850, 540, 1048, 708)  # מיקום האות ש בקובץ המקור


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

    shin = transparent(src.crop(LETTER_SHIN))
    for name, size, radius in (('favicon.png', 64, 14), ('apple-touch-icon.png', 180, 0)):
        tile = Image.new('RGBA', (size, size), PAPER + (255,))
        if radius:
            mask = Image.new('L', (size, size), 0)
            from PIL import ImageDraw
            ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius, fill=255)
            tile.putalpha(mask)
        inner = round(size * 0.72)
        g = shin.copy()
        g.thumbnail((inner, inner), Image.LANCZOS)
        tile.alpha_composite(g, ((size - g.width) // 2, (size - g.height) // 2))
        tile.save(ROOT / 'public' / name, optimize=True)
        print(name, tile.size)


if __name__ == '__main__':
    main()
