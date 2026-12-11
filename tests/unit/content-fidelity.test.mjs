// בודק שכל פסקה במסמך התוכן המאושר מופיעה באתר הבנוי, מילה במילה.
// מקור: tests/fixtures/source-content.txt, שנוצר מהקובץ שלא_תדעו_תוכן_האתר.docx בעזרת scripts/docx-to-text.py.
// דורש build לפני הריצה (npm test עושה זאת).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';

const ROOT = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const DIST = join(decodeURIComponent(ROOT), 'dist');

function htmlFiles(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? htmlFiles(p) : p.endsWith('.html') ? [p] : [];
  });
}
function visibleText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<span class="visually-hidden">[^<]*<\/span>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
}
const norm = (s) => s.replace(/\s+/g, ' ').trim();

const siteText = htmlFiles(DIST).map((f) => visibleText(readFileSync(f, 'utf8'))).join(' \n ');

const lines = readFileSync(join(decodeURIComponent(ROOT), 'tests/fixtures/source-content.txt'), 'utf8')
  .split(/\r?\n/)
  .filter((l) => l.trim() && !l.startsWith('==='));

test('כל פסקאות מסמך התוכן מופיעות באתר כלשונן', () => {
  const missing = [];
  for (let line of lines) {
    if (line.startsWith('R')) continue; // שורות הטבלה נבדקות בנפרד
    line = line.replace(/^<[^>]*>\s*/, '').replace(/^[☐•]\s*/, '');
    line = line.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'); // קישור → טקסט הקישור
    for (const segment of line.split(' · ')) {
      const s = norm(segment);
      if (s && !siteText.includes(s)) missing.push(s);
    }
  }
  assert.deepEqual(missing, [], `קטעים שלא נמצאו באתר:\n${missing.join('\n')}`);
});

test('כל 24 שורות הטבלה מופיעות באתר עם עמודת "מתי כדאי לבדוק?"', () => {
  const rows = lines.filter((l) => /^R\d+: /.test(l)).slice(1);
  assert.equal(rows.length, 24);
  for (const row of rows) {
    const [task, when, status] = row.replace(/^R\d+: /, '').split(' || ');
    assert.ok(siteText.includes(norm(task)), `משימה חסרה: ${task}`);
    assert.ok(siteText.includes(norm(when)), `מועד חסר: ${when}`);
    assert.equal(norm(status), 'טרם טופל');
  }
});

// קורא קובץ מתוך ZIP (קובץ xlsx הוא ZIP) בלי ספריות חיצוניות
function readZipEntry(buf, name) {
  let eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const entryName = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    if (entryName === name) {
      const dataStart = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const raw = buf.subarray(dataStart, dataStart + size);
      return (method === 8 ? inflateRawSync(raw) : raw).toString('utf8');
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`לא נמצא ${name} בקובץ`);
}

test('טבלת ה-Excel להורדה כוללת את כל המשימות מ-tasks.json (אם לא – להריץ scripts/make-tasks-table.py)', () => {
  const { tasks, statuses } = JSON.parse(readFileSync(join(decodeURIComponent(ROOT), 'content/tasks.json'), 'utf8'));
  const xlsx = readFileSync(join(decodeURIComponent(ROOT), 'public/files/checklist.xlsx'));
  const sheet = readZipEntry(xlsx, 'xl/worksheets/sheet1.xml');
  const strings = sheet.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  for (const t of tasks) {
    assert.ok(strings.includes(t.text), `חסרה בטבלה: ${t.text}`);
    assert.ok(strings.includes(t.when), `חסר בטבלה: ${t.when}`);
  }
  assert.ok(strings.includes(statuses.join(',')), 'רשימת הסטטוסים לבחירה חסרה בטבלה');
});

test('רשימת הקניות לשבעה להורדה: כוללת את המיחם, בגופן David בגודל 12', () => {
  const docx = readFileSync(join(decodeURIComponent(ROOT), 'public/files/reshimat-kniyot-shiva.docx'));
  const xml = readZipEntry(docx, 'word/document.xml');
  const text = (p) => (p.match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join('');
  const paras = xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g).map(text);
  const drinks = paras.indexOf('שתייה ופינת קפה');
  const next = paras.indexOf('כיבוד קל');
  const kettle = paras.findIndex((p) => p.includes('מיחם או תרמוס גדול למים חמים'));
  assert.ok(drinks >= 0 && drinks < kettle && kettle < next, 'המיחם צריך להיות בקטגוריה "שתייה ופינת קפה"');
  const fonts = new Set(xml.match(/w:(ascii|cs)="[^"]+"/g));
  assert.deepEqual([...fonts].sort(), ['w:ascii="David"', 'w:cs="David"']);
  assert.deepEqual([...new Set(xml.match(/w:sz(Cs)? w:val="\d+"/g).map((s) => s.match(/\d+/)[0]))], ['24']);
});

test('המשימות ב-tasks.json זהות לטבלה במקור ובאותו סדר', () => {
  const rows = lines.filter((l) => /^R\d+: /.test(l)).slice(1).map((r) => r.replace(/^R\d+: /, '').split(' || '));
  const { tasks } = JSON.parse(readFileSync(join(decodeURIComponent(ROOT), 'content/tasks.json'), 'utf8'));
  assert.equal(tasks.length, rows.length);
  tasks.forEach((t, i) => {
    assert.equal(t.text, norm(rows[i][0]));
    assert.equal(t.when, norm(rows[i][1]));
  });
  assert.equal(new Set(tasks.map((t) => t.id)).size, tasks.length, 'מזהים כפולים');
});
