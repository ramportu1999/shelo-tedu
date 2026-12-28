// בודק את מה שמנועי חיפוש רואים: כותרות הלשונית, מפת האתר ועמוד 404.
// דורש build לפני הריצה (npm test עושה זאת).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = decodeURIComponent(new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const DIST = join(ROOT, 'dist');
const PAGES = ['home', 'levaya', 'shiva', 'shloshim', 'siddurim', 'chatuna', 'havhara', 'negishut'];
const site = JSON.parse(readFileSync(join(ROOT, 'content/site.json'), 'utf8'));

const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
function frontmatter(key) {
  const src = readFileSync(join(ROOT, 'content', `${key}.md`), 'utf8');
  const meta = {};
  for (const line of (src.match(/^---\r?\n([\s\S]*?)\r?\n---/) || [, ''])[1].split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return meta;
}
const html = (key) => readFileSync(join(DIST, key === 'home' ? 'index.html' : `${key}/index.html`), 'utf8');
const titleOf = (h) => unescape(h.match(/<title>([^<]*)<\/title>/)[1]);

test('כותרת הלשונית: seoTitle אם יש, אחרת title, ותמיד עם שם האתר', () => {
  for (const key of PAGES) {
    const meta = frontmatter(key);
    const h = html(key);
    if (key === 'home') {
      const suffix = meta.seoTitle || meta.tagline;
      assert.equal(titleOf(h), suffix ? `${site.name} | ${suffix}` : site.name, key);
    } else {
      assert.equal(titleOf(h), `${meta.seoTitle || meta.title} | ${site.name}`, key);
    }
  }
});

test('seoTitle לא משנה את הכותרת שבתוך הדף, ולא מוצג מתחת ללוגו', () => {
  for (const key of PAGES.filter((k) => k !== 'home')) {
    const h1 = unescape(html(key).match(/<h1>([^<]*)<\/h1>/)[1]);
    assert.equal(h1, frontmatter(key).title, key);
  }
  const home = frontmatter('home');
  if (home.seoTitle) assert.ok(!html('home').includes(`<p class="tagline">${home.seoTitle}`));
});

test('כל עמוד במפת האתר, ולכל אחד תאריך עדכון תקין', () => {
  const xml = readFileSync(join(DIST, 'sitemap.xml'), 'utf8');
  const entries = [...xml.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?<\/url>/g)];
  assert.equal(entries.length, PAGES.length);
  for (const [, loc, lastmod] of entries) {
    assert.ok(loc.startsWith(site.siteUrl), loc);
    // בלי היסטוריית git מלאה התאריך מושמט בכוונה. אם הוא קיים, הוא חייב להיות תאריך אמיתי ולא בעתיד.
    if (lastmod) {
      assert.match(lastmod, /^\d{4}-\d{2}-\d{2}$/, loc);
      assert.ok(new Date(lastmod) <= new Date(), `${loc}: ${lastmod}`);
    }
  }
});

test('עמוד 404: noindex, בלי canonical ובלי og:url', () => {
  const h = readFileSync(join(DIST, '404.html'), 'utf8');
  assert.match(h, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(h, /rel="canonical"/);
  assert.doesNotMatch(h, /og:url/);
  for (const key of PAGES) assert.doesNotMatch(html(key), /name="robots"/, key);
});
