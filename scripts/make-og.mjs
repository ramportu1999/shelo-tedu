// מכין את תמונת השיתוף (public/images/og.png, ‏1200x630) מהלוגו ומהמשפט שמתחת לשם האתר.
// זו התמונה שמופיעה כששולחים קישור לאתר בוואטסאפ, בפייסבוק וכו׳.
// הרצה (אחרי scripts/make-brand-images.py, או אחרי שינוי המשפט בעמוד הבית): node scripts/make-og.mjs
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const b64 = (p) => readFileSync(join(ROOT, p)).toString('base64');
const tagline = readFileSync(join(ROOT, 'content/home.md'), 'utf8').match(/^tagline:\s*(.+)$/m)[1].trim();

const html = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><style>
@font-face { font-family: 'Assistant'; font-weight: 200 800;
  src: url(data:font/woff2;base64,${b64('node_modules/@fontsource-variable/assistant/files/assistant-hebrew-wght-normal.woff2')}) format('woff2'); }
html, body { margin: 0; }
body { width: 1200px; height: 630px; display: grid; place-items: center;
  background: linear-gradient(160deg, #ecebf8 0%, #fefbea 55%, #f8f1d8 100%); font-family: 'Assistant', sans-serif; }
.box { text-align: center; }
img { height: 300px; display: block; margin: 0 auto 34px; }
p { margin: 0; font-size: 46px; font-weight: 500; color: #56516f; }
</style></head><body><div class="box">
<img src="data:image/png;base64,${b64('public/images/logo.png')}" alt="">
<p>${tagline.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(ROOT, 'public/images/og.png') });
await browser.close();
console.log('נשמר: public/images/og.png');
