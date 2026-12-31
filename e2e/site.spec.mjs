// בדיקות דפדפן לאתר כולו. הרצה: npm test (או npm run test:e2e אחרי build)
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

const PAGES = ['', 'levaya/', 'shiva/', 'shloshim/', 'siddurim/', 'chatuna/', 'havhara/', 'negishut/'];
const KEY = 'shelo-tedu';


test.describe('כל העמודים', () => {
  for (const path of PAGES) {
    test(`עמוד /${path} נטען תקין`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      const res = await page.goto(path);
      expect(res.status()).toBe(200);
      await expect(page.locator('html')).toHaveAttribute('lang', 'he');
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
      // אין גלילה אופקית
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      // קישור יצירת קשר גלוי בתחתית
      await expect(page.locator('.footer-contact a[href^="mailto:runny.sagi@gmail.com"]')).toBeVisible();
      expect(errors).toEqual([]);
    });

    test(`נגישות אוטומטית (axe) ב-/${path}`, async ({ page }) => {
      await page.goto(path);
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      const serious = results.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }

  test('כל הקישורים הפנימיים מובילים לעמוד קיים', async ({ page, request }) => {
    const seen = new Set();
    for (const path of PAGES) {
      await page.goto(path);
      const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => a.href).filter((h) => h.startsWith(location.origin)));
      hrefs.forEach((h) => seen.add(h.split('#')[0]));
    }
    for (const url of seen) {
      const res = await request.get(url);
      expect(res.status(), url).toBe(200);
    }
  });

  test('כתובת שלא קיימת מציגה עמוד 404 עם קישור הביתה', async ({ page }) => {
    const res = await page.goto('no-such-page/');
    expect(res.status()).toBe(404);
    await expect(page.getByRole('link', { name: 'לעמוד הבית' })).toBeVisible();
  });
});

test('עמוד הבית: ארבעה מדריכים, קצת עליי ועמוד החתונה', async ({ page }) => {
  await page.goto('');
  const cards = page.locator('main .cards a.card');
  await expect(cards).toHaveCount(4);
  await cards.filter({ hasText: 'השבעה' }).click();
  await expect(page).toHaveURL(/\/shiva\/$/);
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'קצת עליי' })).toBeVisible();
  await page.getByRole('link', { name: 'מתחתנים אחרי אובדן?' }).first().click();
  await expect(page.locator('h1')).toHaveText('מתחתנים אחרי אובדן?');
});

test('מקלדת: קישור דילוג לתוכן, וסימון בצ׳קליסט בלי עכבר', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'ב-Safari מקש Tab לא עובר על קישורים כברירת מחדל');
  await page.goto('levaya/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'דילוג לתוכן' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await page.getByLabel('להביא טישו.').focus();
  await page.keyboard.press('Space');
  await page.reload();
  await expect(page.getByLabel('להביא טישו.')).toBeChecked();
});

test('חיצים דקורטיביים לא נקראים בקורא מסך', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('main .cards a.card').first()).toHaveAccessibleName('הלוויה מסמכים, תיאום קבורה, תכנון הטקס ומודעת אבל לעריכה.');
});

test('ניווט: תפריט בנייד או ניווט צדדי במחשב, ומעבר בין מדריכים', async ({ page, isMobile }) => {
  await page.goto('shiva/');
  if (isMobile) {
    await page.getByText('תפריט', { exact: true }).click();
    await page.locator('.menu-panel').getByRole('link', { name: 'שלושים וגילוי מצבה' }).click();
  } else {
    await expect(page.locator('.sidebar .sidenav-toc a').first()).toBeVisible();
    await page.locator('.sidebar').getByRole('link', { name: 'שלושים וגילוי מצבה' }).click();
  }
  await expect(page.locator('h1')).toHaveText('שלושים וגילוי מצבה');
  await page.getByRole('link', { name: /המדריך הבא/ }).click();
  await expect(page.locator('h1')).toHaveText('מה צריך להסדיר אחרי הפטירה?');
});

test('התמונה ב"קצת עליי" נטענת ויש לה תיאור', async ({ page }) => {
  await page.goto('');
  const img = page.locator('.about-photo');
  await img.scrollIntoViewIfNeeded();
  await expect(img).toHaveAttribute('alt', /רני שגיא/);
  expect(await img.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
});

test('קישור עמוק לסעיף מגיע לסעיף ופותח אותו', async ({ page }) => {
  await page.goto('siddurim/#חשבונות-בנק');
  await expect(page.locator('[id="חשבונות-בנק"]')).toBeInViewport();
  await expect(page.locator('details.topic:has([id="חשבונות-בנק"])')).toHaveAttribute('open', '');
});

test('פרק הבירוקרטיה: הנושאים מתקפלים, סגורים בהתחלה ונפתחים בלחיצה', async ({ page }) => {
  await page.goto('siddurim/');
  const topics = page.locator('details.topic');
  await expect(topics).toHaveCount(11);
  await expect(page.locator('details.topic[open]')).toHaveCount(0);
  const bank = topics.filter({ has: page.locator('[id="חשבונות-בנק"]') });
  await expect(bank.locator('.topic-desc')).toHaveText(/חשבון משותף/);
  const body = bank.locator('.topic-body');
  await expect(body).toBeHidden();
  await bank.locator('summary').click();
  await expect(body).toBeVisible();
  // הקישורים נשארים בתוך הנושא
  await expect(body.locator('a.external')).toHaveCount(1);
  // קישור פנימי לנושא אחר פותח אותו
  await body.getByRole('link', { name: 'הביטוחים והחסכונות' }).click();
  await expect(page.locator('details.topic:has([id="ביטוחים-פנסיה-וחסכונות"])')).toHaveAttribute('open', '');
});

test('פרק הבירוקרטיה: כפתור "מעבר לרשימת המעקב" מגיע לרשימה', async ({ page }) => {
  await page.goto('siddurim/');
  await page.getByRole('link', { name: 'מעבר לרשימת המעקב' }).click();
  await expect(page.locator('[id="צקליסט-מעקב"]')).toBeInViewport();
  await expect(page.getByRole('link', { name: /הורדת הטבלה ל־Excel/ })).toBeInViewport();
});

test('הלוגו מופיע בכל עמוד, ובעמוד הבית הוא הכותרת', async ({ page }) => {
  await page.goto('levaya/');
  const brand = page.locator('.brand img');
  await expect(brand).toHaveAttribute('alt', 'שלא תדעו');
  expect(await brand.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
  await page.goto('');
  await expect(page.getByRole('heading', { level: 1, name: 'שלא תדעו' })).toBeVisible();
  const icons = page.locator('link[rel="icon"]');
  await expect(icons).toHaveCount(2); // favicon.ico (16/32/48) ו-favicon.png (96)
  for (const href of await icons.evaluateAll((links) => links.map((l) => l.getAttribute('href')))) {
    expect((await page.request.get(href)).status()).toBe(200);
  }
});

test('רשימת קניות לשבעה להורדה, בפרק השבעה', async ({ page, request }) => {
  await page.goto('shiva/');
  const link = page.locator('a.download-link', { hasText: 'רשימת קניות לשבעה' });
  await expect(link).toHaveAttribute('download', 'רשימת קניות לשבעה.docx');
  const res = await request.get(await link.getAttribute('href'));
  expect(res.status()).toBe(200);
  expect((await res.body()).subarray(0, 2).toString()).toBe('PK');
  // הקישור נמצא בסעיף "כיבוד וארוחות", לפני "תמונות וזיכרונות בבית"
  const linkY = (await link.boundingBox()).y;
  expect(linkY).toBeGreaterThan((await page.locator('[id="כיבוד-וארוחות"]').boundingBox()).y);
  expect(linkY).toBeLessThan((await page.locator('[id="תמונות-וזיכרונות-בבית"]').boundingBox()).y);
});

test('השבעה: סעיף חופשת אבל לחיילים, ותזכורת המצבה מובילה לפרק שלושים', async ({ page }) => {
  await page.goto('shiva/');
  const soldiers = page.locator('[id="חופשת-אבל-לחיילים"]');
  await expect(soldiers).toBeVisible();
  // לפי החלטת הבעלים: בלי קישור בסעיף הזה
  await expect(page.locator('a[href*="idf.il"]')).toHaveCount(0);
  // הסעיפים החדשים לפני הצ׳קליסט
  const checklistY = (await page.locator('.checklist').first().boundingBox()).y;
  expect((await soldiers.boundingBox()).y).toBeLessThan(checklistY);
  await page.getByRole('link', { name: 'שלושים וגילוי מצבה' }).last().click();
  await expect(page).toHaveURL(/shloshim\/$/);
});

test('הלוויה: הצ׳קליסט כולל את בירור זיהוי המנוח', async ({ page }) => {
  await page.goto('levaya/');
  await expect(page.getByText('לברר אם נדרש זיהוי המנוח ולתאם מי יבצע אותו.')).toBeVisible();
});

test('קישורים חיצוניים נפתחים בלשונית חדשה ומסומנים', async ({ page }) => {
  await page.goto('levaya/');
  const ext = page.locator('main a.external').first();
  await expect(ext).toHaveAttribute('target', '_blank');
  await expect(ext).toHaveAttribute('rel', /noopener/);
  await expect(ext.locator('.visually-hidden')).toHaveText(/קישור חיצוני/);
});

test('ליווי לאחר פטירה מופיע בתחילת פרק הבירוקרטיה', async ({ page }) => {
  await page.goto('siddurim/');
  const featured = page.locator('.links-featured a');
  await expect(featured).toContainText('ליווי לאחר פטירה');
  const featuredY = (await featured.boundingBox()).y;
  const firstSection = (await page.locator('[id="מסמכים-שכדאי-להכיר"]').boundingBox()).y;
  expect(featuredY).toBeLessThan(firstSection);
});

test('הורדת תבנית מודעת האבל ותצוגה מקדימה', async ({ page, request }) => {
  await page.goto('levaya/');
  const link = page.locator('a.download-link');
  await expect(link).toHaveAttribute('download', 'תבנית מודעת אבל.docx');
  const res = await request.get(await link.getAttribute('href'));
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('wordprocessingml');
  const img = page.locator('.download-preview img');
  await img.scrollIntoViewIfNeeded();
  expect(await img.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
});

test('צ׳קליסט קצר: סימון נשמר אחרי רענון וניתן לניקוי באישור', async ({ page }) => {
  await page.goto('levaya/');
  const box = page.getByLabel('להביא טישו.');
  await box.check();
  await page.reload();
  await expect(page.getByLabel('להביא טישו.')).toBeChecked();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'ניקוי הסימונים' }).click();
  await expect(page.getByLabel('להביא טישו.')).not.toBeChecked();
});

test('צ׳קליסט קצר: לחיצה על השורה מסמנת, והחיווי "X מתוך Y" מתעדכן ונשמר', async ({ page }) => {
  await page.goto('shiva/');
  const count = page.locator('.checklist [data-count]');
  await expect(count).toHaveText('0 מתוך 8 משימות סומנו');
  await page.locator('.check-row', { hasText: 'לארגן פינת שתייה וכיבוד קל.' }).locator('.check-text').click();
  await expect(page.getByLabel('לארגן פינת שתייה וכיבוד קל.')).toBeChecked();
  await expect(count).toHaveText('1 מתוך 8 משימות סומנו');
  await page.reload();
  await expect(count).toHaveText('1 מתוך 8 משימות סומנו');
});

test('עמוד הבית: פסקת הפתיחה החדשה, בלי המשפט שמתחת ללוגו', async ({ page }) => {
  await page.goto('');
  await expect(page.getByText('ואם כבר יודעים')).toHaveCount(0);
  await expect(page).toHaveTitle('שלא תדעו');
  const intro = page.locator('main > p');
  await expect(intro).toHaveCount(2);
  await expect(intro.first()).toHaveText('״שלא תדעו״ הוא אתר שנועד להקל על ההתארגנות אחרי פטירה של אדם קרוב.');
});

test.describe('צ׳קליסט הבירוקרטיה', () => {
  test('24 המשימות מוצגות, ואפשר להוריד את הטבלה ב-Excel וב-PDF', async ({ page, request }) => {
    await page.goto('siddurim/');
    await expect(page.locator('.tasks .task-card')).toHaveCount(24);
    await expect(page.locator('#tasks-app, select, textarea')).toHaveCount(0);
    // הרשימה באתר מקופלת, ונפתחת בלחיצה
    await expect(page.locator('.tasks .task-card').first()).toBeHidden();
    await page.getByText('הצגת כל 24 המשימות באתר').click();
    await expect(page.locator('.tasks .task-card').first()).toBeVisible();
    const xlsx = page.getByRole('link', { name: /הורדת הטבלה ל־Excel/ });
    const pdf = page.getByRole('link', { name: /הורדת הטבלה להדפסה/ });
    await expect(xlsx).toHaveAttribute('download', /\.xlsx$/);
    await expect(pdf).toHaveAttribute('download', /\.pdf$/);
    const rx = await request.get(await xlsx.getAttribute('href'));
    expect(rx.status()).toBe(200);
    expect((await rx.body()).subarray(0, 2).toString()).toBe('PK');
    const rp = await request.get(await pdf.getAttribute('href'));
    expect(rp.status()).toBe(200);
    expect((await rp.body()).subarray(0, 5).toString()).toBe('%PDF-');
  });

  test('בלי JavaScript: הרשימה והקבצים זמינים', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto('http://localhost:8081/siddurim/');
    await expect(page.locator('.tasks .task-card')).toHaveCount(24);
    await page.getByText('הצגת כל 24 המשימות באתר').click();
    await expect(page.locator('.tasks .task-card').first()).toBeVisible();
    await page.locator('summary', { hasText: 'חשבונות בנק' }).click();
    await expect(page.getByText('מה כדאי לברר מול הבנק?')).toBeVisible();
    await expect(page.getByRole('link', { name: /הורדת הטבלה ל־Excel/ })).toBeVisible();
    await ctx.close();
  });
});

test('עמוד החתונה: שתי התמונות נטענות ויש להן תיאור', async ({ page }) => {
  await page.goto('chatuna/');
  const imgs = page.locator('.photo-row img');
  await expect(imgs).toHaveCount(2);
  for (const img of await imgs.all()) {
    await img.scrollIntoViewIfNeeded();
    await expect(img).toHaveAttribute('alt', /סנדלי שורש/);
    expect(await img.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
  }
});

test('כש-localStorage חסום: הודעה קצרה והצ׳קליסט עדיין עובד', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
  });
  await page.goto('levaya/');
  await expect(page.getByText('לא ניתן לשמור את הסימונים בדפדפן הזה.')).toBeVisible();
  await page.getByLabel('להביא טישו.').check();
  await expect(page.getByLabel('להביא טישו.')).toBeChecked();
});
