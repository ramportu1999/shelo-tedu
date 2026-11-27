"""מכין את תמונות האתר מתוך תיקיית המקור "תמונות/" (שנמצאת רק במחשב ולא עולה ל-GitHub).
לכל תמונה: חיתוך (אם צריך), הקטנה, ושמירה כ-WebP בתיקייה public/images – בלי מטא-דאטה (מיקום, מכשיר וכו').
להוספת תמונה: שמים את הקובץ בתיקייה "תמונות", מוסיפים שורה ל-PHOTOS, ומריצים:
  py -E -X utf8 scripts/process-photos.py
(דורש Pillow: py -m pip install --user pillow)
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'תמונות'
OUT = ROOT / 'public' / 'images'

# קובץ מקור → (קובץ באתר, אזור חיתוך (שמאל, למעלה, ימין, למטה) או None, רוחב סופי בפיקסלים)
PHOTOS = {
    'רני ובני.jpg': ('rani-and-benny.webp', (300, 170, 1800, 2045), 480),
    'תמונה משפחתית חתונה.jpg': ('wedding-family.webp', None, 900),
    'תמונה משפחתית שורש.jpg': ('wedding-sandals.webp', None, 600),
}

for src_name, (out_name, crop, width) in PHOTOS.items():
    im = Image.open(SRC / src_name).convert('RGB')  # convert ומשמירה חדשה = בלי מטא-דאטה
    if crop:
        im = im.crop(crop)
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(OUT / out_name, quality=72, method=6)
    print(f'{src_name} → public/images/{out_name} {im.size}')
