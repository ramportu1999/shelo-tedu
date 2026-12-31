// בונה את האתר הסטטי מתוך content/ אל dist/.
// הרצה: npm run build   (האתר בדומיין shelo-tedu.com, ולכן BASE_PATH הוא / כברירת מחדל)
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { Marked } from 'marked';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = join(ROOT, 'content');
const DIST = join(ROOT, 'dist');
const BASE = normalizeBase(process.env.BASE_PATH || '/');

const site = readJson('site.json');
const checklists = readJson('checklists.json');
const tasksData = readJson('tasks.json');

// עיצוב: palette (צבעים), layout (cards = כרטיסים במרכז, sidebar = ניווט בצד), headings (sans / serif).
const DESIGN = { palette: 'forest', layout: 'cards', headings: 'sans', ...(site.design || {}) };
// PREVIEW=1: בונה את כל האפשרויות יחד עם תפריט החלפה, לבחירת עיצוב בלבד. לא לפרסום.
const PREVIEW = !!process.env.PREVIEW;
const showSidebar = PREVIEW || DESIGN.layout === 'sidebar';
const showCards = PREVIEW || DESIGN.layout === 'cards';

// סדר הדפים: המפתח הוא שם הקובץ ב-content וגם הנתיב באתר.
const PAGES = ['home', 'levaya', 'shiva', 'shloshim', 'siddurim', 'chatuna', 'havhara', 'negishut'];
const GUIDES = ['levaya', 'shiva', 'shloshim', 'siddurim'];

function normalizeBase(b) {
  if (!b.startsWith('/')) b = '/' + b;
  if (!b.endsWith('/')) b += '/';
  return b;
}
function readJson(name) {
  return JSON.parse(readFileSync(join(CONTENT, name), 'utf8'));
}
export function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
// מזהה עוגן לכותרת: אותו טקסט תמיד נותן אותו מזהה.
export function slugify(text) {
  return String(text)
    .replace(/<[^>]+>/g, '')
    .replace(/[?,.:;!"״׳'()]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}
function pageUrl(key) {
  return key === 'home' ? BASE : `${BASE}${key}/`;
}
function href(target) {
  // קישור פנימי יחסי (למשל "levaya/") מקבל את נתיב הבסיס של האתר.
  if (/^(https?:|mailto:|#)/.test(target)) return target;
  return BASE + target.replace(/^\//, '');
}
const isExternal = (h) => /^https?:/.test(h);
const EXTERNAL_NOTE = '<span class="visually-hidden"> (קישור חיצוני, נפתח בלשונית חדשה)</span>';

function parseFrontmatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const meta = {};
  if (!m) return { meta, body: src };
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    const k = line.slice(0, i).trim();
    let v = line.slice(i + 1).trim();
    if (v === 'true') v = true;
    else if (v === 'false') v = false;
    else if (/^\d+$/.test(v)) v = Number(v);
    meta[k] = v;
  }
  return { meta, body: src.slice(m[0].length) };
}

function createMarked(headings) {
  const md = new Marked({ gfm: true });
  md.use({
    renderer: {
      heading({ tokens, depth }) {
        let inner = this.parser.parseInline(tokens);
        // "## כותרת | תיאור קצר" – הסעיף מוצג ככרטיס מתקפל (ראו wrapTopics)
        let summary = '';
        const bar = inner.indexOf(' | ');
        if (depth === 2 && bar > 0) {
          summary = inner.slice(bar + 3).trim();
          inner = inner.slice(0, bar).trim();
        }
        const id = slugify(inner);
        if (depth === 2 && headings) headings.push({ id, text: inner });
        const data = summary ? ` data-summary="${escapeHtml(summary)}"` : '';
        return `<h${depth} id="${escapeHtml(id)}"${data}>${inner}</h${depth}>\n`;
      },
      link({ href: target, title, tokens }) {
        let text = this.parser.parseInline(tokens);
        // "כותרת · מקור" – המקור מוצג בצבע משני
        const dot = text.indexOf(' · ');
        if (dot > 0) text = `${text.slice(0, dot)}<span class="link-src"> · ${text.slice(dot + 3)}</span>`;
        const h = href(target);
        const t = title ? ` title="${escapeHtml(title)}"` : '';
        if (isExternal(h)) {
          return `<a href="${escapeHtml(h)}"${t} target="_blank" rel="noopener" class="external">${text}${EXTERNAL_NOTE}</a>`;
        }
        return `<a href="${escapeHtml(h)}"${t}>${text}</a>`;
      },
    },
  });
  return md;
}

// ---------- בלוקים מיוחדים (:::שם ... :::) ----------
function extractBlocks(body) {
  const blocks = [];
  const out = [];
  const lines = body.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const open = lines[i].match(/^:::(\w+)\s*(.*)$/);
    if (!open) { out.push(lines[i]); continue; }
    const inner = [];
    i++;
    while (i < lines.length && lines[i].trim() !== ':::') inner.push(lines[i++]);
    if (i >= lines.length) throw new Error(`בלוק :::${open[1]} לא נסגר`);
    blocks.push({ name: open[1], arg: open[2].trim(), body: inner.join('\n') });
    out.push('', `<!--BLOCK:${blocks.length - 1}-->`, '');
  }
  return { md: out.join('\n'), blocks };
}

function renderBlock(block, md, headings) {
  const inner = () => md.parse(block.body);
  switch (block.name) {
    case 'cards': return renderCards(block.body);
    case 'about': return renderAbout(inner());
    case 'secondary': return renderSecondary(block.body);
    case 'links': return renderLinks(block.body, block.arg === 'featured');
    case 'note': return renderNote(inner());
    case 'pending':
      return `<div class="pending" data-pending><p class="pending-label">טיוטה, ממתין לאישור</p>${inner()}</div>`;
    case 'download': return renderDownload();
    case 'photos': return renderPhotos(block.body);
    case 'checklist': return renderChecklist(block.arg, headings);
    case 'tasks': return renderTasks();
    case 'file': return renderFile(block.arg, block.body.trim());
    case 'jump':return `<p class="jump"><a class="button jump-link" href="${escapeHtml(href(block.arg))}">${escapeHtml(block.body.trim())}</a></p>`;
    default: throw new Error(`בלוק לא מוכר: ${block.name}`);
  }
}

function renderCards(body, exclude) {
  const items = body.split('\n').map((l) => l.match(/^- \[(.+?)\]\((.+?)\) · (.+)$/)).filter(Boolean);
  const lis = items
    .filter(([, , target]) => !exclude || !target.startsWith(exclude))
    .map(([, title, target, desc]) =>
      `<li><a class="card" href="${escapeHtml(href(target))}"><span class="card-title">${escapeHtml(title)}</span><span class="card-desc">${escapeHtml(desc)}</span></a></li>`)
    .join('');
  return `<ul class="cards" role="list">${lis}</ul>`;
}
let homeCardsSource = '';

// "קצת עליי": כותרת, תמונה וטקסט כאחים באותו grid, כדי שבמסך רחב התמונה תהיה בצד שמאל
// ובנייד יופיעו זה מתחת לזה (כותרת, תמונה, טקסט).
function renderAbout(html) {
  const photo = site.aboutPhoto
    ? `<img class="about-photo" src="${escapeHtml(BASE + site.aboutPhoto)}" alt="${escapeHtml(site.aboutPhotoAlt)}" width="480" height="600" loading="lazy">`
    : '';
  const m = html.match(/^\s*(<h2[\s\S]*?<\/h2>)\s*/);
  const heading = m ? m[1] : '';
  const text = m ? html.slice(m[0].length) : html;
  return `<section class="about${photo ? ' has-photo' : ''}" aria-labelledby="קצת-עליי">${heading}${photo}<div class="about-text">${text}</div></section>`;
}

// כרטיס משני בעמוד הבית ("מתחתנים אחרי אובדן?"): כל הכרטיס לחיץ.
// מקור: "[כותרת](נתיב) תיאור"
function renderSecondary(body) {
  const m = body.trim().match(/^\[(.+?)\]\((.+?)\)\s*([\s\S]*)$/);
  if (!m) throw new Error('בלוק secondary: צריך להתחיל בקישור');
  const [, title, target, desc] = m;
  return `<aside class="secondary-link"><a class="feature-card" href="${escapeHtml(href(target))}"><span class="card-title">${escapeHtml(title)}</span> <span class="card-desc">${escapeHtml(desc.trim())}</span></a></aside>`;
}

// קישורים למשאבים חיצוניים: כרטיס לכל קישור, שם הקישור ומתחתיו שם הגוף.
// מקור: "- [שם הקישור · שם הגוף](כתובת)" (שם הגוף לא חובה)
function renderLinks(body, featured) {
  const items = body.split('\n').map((l) => l.match(/^- \[(.+?)\]\((.+?)\)\s*$/)).filter(Boolean);
  if (!items.length) throw new Error('בלוק links ריק');
  const lis = items.map(([, text, target]) => {
    const dot = text.indexOf(' · ');
    const title = dot > 0 ? text.slice(0, dot) : text;
    const src = dot > 0 ? text.slice(dot + 3) : '';
    const h = href(target);
    const ext = isExternal(h);
    return `<li><a class="resource${ext ? ' external' : ''}" href="${escapeHtml(h)}"${ext ? ' target="_blank" rel="noopener"' : ''}><span class="resource-text"><span class="resource-title">${escapeHtml(title)}</span>${src ? ` <span class="resource-src">${escapeHtml(src)}</span>` : ''}</span>${ext ? EXTERNAL_NOTE : ''}</a></li>`;
  }).join('');
  return `<div class="links${featured ? ' links-featured' : ''}"><ul class="resources" role="list">${lis}</ul></div>`;
}

// הערה אישית: "**מהניסיון שלי** · טקסט" → הכותרת בשורה נפרדת, והטקסט מתחתיה.
function renderNote(html) {
  const out = html.replace(/^\s*<p><strong>([^<]+)<\/strong>\s*(?:·\s*)?/, (_, title) => `<p class="note-title">${title}</p>\n<p>`);
  return `<aside class="note">${out}</aside>`;
}

// תמונות זו לצד זו. שורה לכל תמונה: "- קובץ רוחבxגובה | תיאור לקורא מסך"
// (הקבצים ב-public/images; מכינים אותם מתיקיית "תמונות" עם scripts/process-photos.py)
function renderPhotos(body) {
  const items = body.split('\n').map((l) => l.match(/^- (\S+) (\d+)x(\d+) \| (.+)$/)).filter(Boolean);
  const figs = items
    .map(([, file, w, h, alt]) =>
      `<figure style="--ratio:${(Number(w) / Number(h)).toFixed(3)}"><img src="${BASE}images/${escapeHtml(file)}" alt="${escapeHtml(alt)}" width="${w}" height="${h}" loading="lazy"></figure>`)
    .join('');
  return `<div class="photo-row">${figs}</div>`;
}

function renderDownload() {
  const file = 'files/modaat-evel.docx';
  const kb = fileKb(file);
  return `<div class="download">
  <figure class="download-preview">
    <img src="${BASE}images/modaat-evel-preview.webp" alt="תצוגה מקדימה של תבנית מודעת האבל" width="800" height="566" loading="lazy">
    <figcaption><strong>תצוגה מקדימה</strong> · תבנית עם שדות לשם, פרטי הלוויה ופרטי השבעה.</figcaption>
  </figure>
  ${downloadButton(`${BASE}${file}`, 'תבנית מודעת אבל.docx', 'להורדה ולעריכה ב־Word', 'תבנית מודעת אבל', 'DOCX', kb)}
</div>`;
}

// כפתור הורדה אחיד: כותרת הפעולה מודגשת, ומתחתיה שם הקובץ, סוגו וגודלו.
function downloadButton(url, saveAs, action, name, kind, kb) {
  return `<a class="button download-link" href="${escapeHtml(url)}" download="${escapeHtml(saveAs)}"><span class="dl-text"><strong class="dl-action">${escapeHtml(action)}</strong> <span class="dl-sub">${name ? `<span class="dl-name">${escapeHtml(name)}</span> ` : ''}<span class="file-meta">(<bdi dir="ltr">${kind}, ${kb}KB</bdi>)</span></span></span></a>`;
}

function renderChecklist(listId, headings) {
  const list = checklists[listId];
  if (!list) throw new Error(`צ׳קליסט לא קיים: ${listId}`);
  const id = slugify(list.title);
  if (headings) headings.push({ id, text: escapeHtml(list.title) });
  const items = list.items
    .map((it) => {
      const inputId = `cl-${listId}-${it.id}`;
      // כל השורה היא התווית, כך שלחיצה בכל מקום בשורה מסמנת את המשימה
      return `<li><label class="check-row" for="${inputId}"><input type="checkbox" id="${inputId}" data-item="${escapeHtml(it.id)}"><span class="check-text">${escapeHtml(it.text)}</span></label></li>`;
    })
    .join('');
  return `<section class="checklist" data-checklist="${listId}" aria-labelledby="${escapeHtml(id)}">
  <div class="checklist-head">
    <h2 id="${escapeHtml(id)}">${escapeHtml(list.title)}</h2>
    <p class="checklist-count" data-count data-total="${list.items.length}" aria-live="polite" hidden></p>
  </div>
  <ul role="list">${items}</ul>
  <div class="checklist-footer" data-enhance hidden></div>
</section>`;
}

// קובץ Word להורדה: ":::file files/שם.docx" ובשורה הבאה שם הקובץ כפי שיוצג וכפי שיישמר אצל המוריד
function renderFile(file, label) {
  return `<p class="file-download">${downloadButton(`${BASE}${file}`, `${label}.docx`, 'להורדה ולעריכה ב־Word', label, 'DOCX', fileKb(file))}</p>`;
}

function fileKb(file) {
  return Math.max(1, Math.round(statSync(join(ROOT, 'public', file)).size / 1024));
}

// צ׳קליסט הבירוקרטיה: רשימה לקריאה באתר, וטבלה להורדה שבה כל אחד מסמן לעצמו.
// את הקבצים יוצרים מ-content/tasks.json: scripts/make-tasks-table.py ו-scripts/make-tasks-pdf.ps1
function renderTasks() {
  const list = tasksData.tasks
    .map((t) => `<li class="task-card"><p class="task-text">${escapeHtml(t.text)}</p><p class="task-when"><span class="label">מתי כדאי לבדוק?</span> ${escapeHtml(t.when)}</p></li>`)
    .join('');
  const btn = (file, saveAs, label, kind) =>
    downloadButton(`${BASE}files/${file}`, saveAs, label, '', kind, fileKb('files/' + file));
  return `<div class="tasks" id="tasks">
  <div class="tasks-download">
    ${btn('checklist.xlsx', 'צ׳קליסט מעקב - שלא תדעו.xlsx', 'הורדת הטבלה ל־Excel', 'XLSX')}
    ${btn('checklist.pdf', 'צ׳קליסט מעקב - שלא תדעו.pdf', 'הורדת הטבלה להדפסה', 'PDF')}
  </div>
  <details class="task-list-toggle">
    <summary>הצגת כל ${tasksData.tasks.length} המשימות באתר</summary>
    <ol class="task-list" role="list">${list}</ol>
  </details>
</div>`;
}

// סעיפים שהכותרת שלהם כוללת תיאור ("## כותרת | תיאור") הופכים לכרטיסים מתקפלים, סגורים בהתחלה.
// הסעיף נמשך עד הכותרת הבאה ברמה 2. בלי JavaScript זה עובד כרגיל (details של HTML).
function wrapTopics(html) {
  return html
    .split(/(?=<h2[\s>])/)
    .map((part) => {
      const m = part.match(/^<h2 id="([^"]*)" data-summary="([^"]*)">([\s\S]*?)<\/h2>\n?/);
      if (!m) return part;
      const [whole, id, summary, title] = m;
      return `<details class="topic">
<summary><h2 id="${id}" class="topic-title">${title}</h2><span class="topic-desc">${summary}</span></summary>
<div class="topic-body">
${part.slice(whole.length)}</div>
</details>
`;
    })
    .join('');
}

// ---------- ניווט צדדי ----------
function sideNav(key, headings, { withToc }) {
  const guides = GUIDES.map((g) => {
    const current = g === key;
    const toc = withToc && current && headings?.length
      ? `<ul class="sidenav-toc" role="list">${headings.map((h) => `<li><a href="#${escapeHtml(h.id)}">${h.text}</a></li>`).join('')}</ul>`
      : '';
    return `<li${current ? ' class="is-current"' : ''}><a href="${pageUrl(g)}"${current ? ' aria-current="page"' : ''}>${escapeHtml(pages[g].meta.title)}</a>${toc}</li>`;
  }).join('');
  const more = ['chatuna', 'havhara']
    .map((p) => `<li><a href="${pageUrl(p)}"${p === key ? ' aria-current="page"' : ''}>${escapeHtml(pages[p].meta.title)}</a></li>`)
    .join('');
  return `<p class="sidenav-label">המדריכים</p>
<ol class="sidenav-list" role="list">${guides}</ol>
<ul class="sidenav-list sidenav-more" role="list">${more}</ul>`;
}

function pager(key) {
  const i = GUIDES.indexOf(key);
  if (i < 0) return '';
  const prev = GUIDES[i - 1];
  const next = GUIDES[i + 1];
  const link = (g, cls, label) =>
    g ? `<a class="pager-link ${cls}" href="${pageUrl(g)}"><span class="pager-label">${label}</span><span class="pager-title">${escapeHtml(pages[g].meta.title)}</span></a>` : '<span></span>';
  return `<nav class="pager" aria-label="מעבר בין המדריכים">${link(prev, 'pager-prev', 'המדריך הקודם')}${link(next, 'pager-next', 'המדריך הבא')}</nav>`;
}

const PREVIEW_SWITCHER = `<div class="design-switcher" dir="rtl">
<strong>תצוגת עיצוב</strong>
<label>צבעים <select data-attr="palette"><option value="indigo">כחול הלוגו (הנוכחי)</option><option value="forest">ירוק יער</option><option value="sage">מרווה ואפרסק</option><option value="terracotta">טרקוטה חמים</option><option value="blue">כחול רגוע</option></select></label>
<label>מבנה <select data-attr="layout"><option value="cards">כרטיסים במרכז (הנוכחי)</option><option value="sidebar">ניווט בצד</option></select></label>
<label>כותרות <select data-attr="headings"><option value="sans">גופן רגיל</option><option value="serif">גופן עם סריף</option></select></label>
</div>
<script>
(() => {
  const root = document.documentElement;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('design-preview') || '{}'); } catch {}
  document.querySelectorAll('.design-switcher select').forEach((s) => {
    const a = s.dataset.attr;
    if (saved[a]) root.dataset[a] = saved[a];
    s.value = root.dataset[a];
    s.onchange = () => { root.dataset[a] = s.value; saved[a] = s.value; try { localStorage.setItem('design-preview', JSON.stringify(saved)); } catch {} };
  });
})();
</script>`;

// ---------- תבנית העמוד ----------
// הלוגו (public/images/logo.png, נוצר מ"תמונות/logo.jpeg" עם scripts/make-brand-images.py)
const LOGO = (cls) => `<img class="${cls}" src="${BASE}images/logo.png" alt="${escapeHtml(site.name)}" width="605" height="446">`;
// כותרת הלשונית ותוצאות החיפוש. seoTitle (אופציונלי בכותרת הקובץ) משנה רק אותה:
// הכותרת בתוך הדף, התפריט והכפתורים "הקודם/הבא" ממשיכים להשתמש ב-title.
// בדף הבית seoTitle בא אחרי שם האתר, ולא מוצג מתחת ללוגו (בניגוד ל-tagline).
export function pageTitle(key, meta, siteName) {
  if (key === 'home') {
    const suffix = meta.seoTitle || meta.tagline;
    return suffix ? `${siteName} | ${suffix}` : siteName;
  }
  return `${meta.seoTitle || meta.title} | ${siteName}`;
}

function layout({ key, meta, main, hasScript, headings = [] }) {
  const isHome = key === 'home';
  const is404 = key === '404';
  const title = pageTitle(key, meta, site.name);
  const canonical = site.siteUrl.replace(/\/$/, '/') + (isHome ? '' : `${key}/`);
  const mail = `mailto:${site.contactEmail}?subject=${encodeURIComponent('פנייה מהאתר שלא תדעו')}`;
  const guideLinks = GUIDES.map((g) => {
    const m = pages[g].meta;
    return `<li><a href="${pageUrl(g)}"${g === key ? ' aria-current="page"' : ''}>${escapeHtml(m.title)}</a></li>`;
  }).join('');
  return `<!doctype html>
<html lang="he" dir="rtl" data-palette="${DESIGN.palette}" data-layout="${DESIGN.layout}" data-headings="${DESIGN.headings}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(meta.description)}">
${is404 ? '' : `<link rel="canonical" href="${escapeHtml(canonical)}">\n`}<meta property="og:type" content="website">
<meta property="og:locale" content="he_IL">
<meta property="og:site_name" content="${escapeHtml(site.name)}">
<meta property="og:title" content="${escapeHtml(isHome ? site.name : title)}">
<meta property="og:description" content="${escapeHtml(meta.description)}">
${is404 ? '' : `<meta property="og:url" content="${escapeHtml(canonical)}">\n`}<meta property="og:image" content="${escapeHtml(site.siteUrl)}images/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escapeHtml(pages.home.meta.tagline ? `${site.name}. ${pages.home.meta.tagline}` : site.name)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${DESIGN.palette === 'indigo' ? '#fefbea' : '#f8f4ee'}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<link rel="icon" href="${BASE}favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" href="${BASE}favicon.png" type="image/png" sizes="96x96">
<link rel="apple-touch-icon" href="${BASE}apple-touch-icon.png">
<link rel="preload" href="${BASE}fonts/assistant-hebrew.woff2" as="font" type="font/woff2" crossorigin>
${DESIGN.headings === 'serif' && !PREVIEW ? `<link rel="preload" href="${BASE}fonts/frank-ruhl-hebrew.woff2" as="font" type="font/woff2" crossorigin>\n` : ''}<link rel="stylesheet" href="${BASE}css/site.css?v=${BUILD_ID}">
${PREVIEW || is404 ? '<meta name="robots" content="noindex">\n' : ''}</head>
<body class="page-${key}">
<a class="skip-link" href="#main">דילוג לתוכן</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="${BASE}"${isHome ? ' aria-current="page"' : ''}>${LOGO('brand-logo')}</a>
    <div class="header-actions">
      <a class="header-contact" href="${mail}">יצירת קשר</a>
${showSidebar ? `      <details class="menu"><summary>תפריט</summary><nav class="menu-panel sidenav" aria-label="ניווט באתר">${sideNav(key, headings, { withToc: true })}</nav></details>\n` : ''}    </div>
  </div>
</header>
<div class="page-layout">
${showSidebar ? `<div class="sidebar"><nav class="sidenav" aria-label="ניווט באתר">${sideNav(key, headings, { withToc: true })}</nav></div>\n` : ''}<main id="main" class="wrap" tabindex="-1">
${main}
</main>
</div>
<footer class="site-footer">
  <div class="wrap">
    <nav aria-label="המדריכים">
      <ul class="footer-links" role="list">${guideLinks}<li><a href="${pageUrl('chatuna')}"${key === 'chatuna' ? ' aria-current="page"' : ''}>${escapeHtml(pages.chatuna.meta.title)}</a></li></ul>
    </nav>
    <p class="footer-contact">יצירת קשר / מצאתם מידע שצריך לתקן?<br><a href="${mail}">${escapeHtml(site.contactEmail)}</a></p>
    <p class="footer-legal"><a href="${pageUrl('havhara')}"${key === 'havhara' ? ' aria-current="page"' : ''}>הבהרה ופרטיות</a><span class="sep" aria-hidden="true"> · </span><a href="${pageUrl('negishut')}"${key === 'negishut' ? ' aria-current="page"' : ''}>הצהרת נגישות</a></p>
  </div>
</footer>
${hasScript ? `<script type="module" src="${BASE}js/app.js?v=${BUILD_ID}"></script>` : ''}
${showSidebar ? `<script type="module" src="${BASE}js/nav.js?v=${BUILD_ID}"></script>` : ''}
${PREVIEW ? PREVIEW_SWITCHER : ''}
</body>
</html>
`;
}

function renderPage(key) {
  const { meta } = pages[key];
  const headings = [];
  const md = createMarked(headings);
  const { md: source, blocks } = extractBlocks(pages[key].body);
  let html = md.parse(source);
  html = html.replace(/<!--BLOCK:(\d+)-->/g, (_, n) => renderBlock(blocks[Number(n)], createMarked(headings), headings));
  const hasScript = blocks.some((b) => b.name === 'checklist');

  let main;
  if (key === 'home') {
    // הלוגו ישירות על הרקע, בלי משפט מתחתיו (הוסר לבקשת הבעלים, 2026-12)
    main = `<div class="hero"><h1>${LOGO('hero-logo')}</h1>${meta.tagline ? `<p class="tagline">${escapeHtml(meta.tagline)}</p>` : ''}</div>\n${html}`;
  } else {
    // הפתיח (עד הכותרת הראשונה), ואז תוכן עניינים קצר במדריכים ארוכים.
    const firstH2 = html.indexOf('<h2');
    const intro = firstH2 > 0 ? html.slice(0, firstH2) : '';
    const rest = wrapTopics(firstH2 >= 0 ? html.slice(firstH2) : html);
    const toc = GUIDES.includes(key) && headings.length >= 4
      ? `<nav class="toc" aria-labelledby="toc-title"><h2 id="toc-title" class="toc-title">בעמוד הזה</h2><ul role="list">${headings
          .map((h) => `<li><a href="#${escapeHtml(h.id)}">${h.text}</a></li>`)
          .join('')}</ul></nav>`
      : '';
    const more = !GUIDES.includes(key)
      ? ''
      : (showCards ? `<nav class="more-guides" aria-labelledby="more-title"><h2 id="more-title">מדריכים נוספים</h2>${renderCards(homeCardsSource, key + '/')}</nav>` : '') +
        (showSidebar ? pager(key) : '');
    main = `<article class="guide">
<header class="guide-header"><h1>${escapeHtml(meta.title)}</h1>${intro}</header>
${toc}
${rest}
</article>
${more}`;
  }
  return layout({ key, meta, main, hasScript, headings });
}

// ---------- הרצה ----------
const BUILD_ID = Date.now().toString(36);
const pages = {};
for (const key of PAGES) {
  const { meta, body } = parseFrontmatter(readFileSync(join(CONTENT, `${key}.md`), 'utf8'));
  pages[key] = { meta, body };
}
homeCardsSource = (pages.home.body.match(/:::cards\n([\s\S]*?)\n:::/) || [])[1] || '';

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
cpSync(join(ROOT, 'public'), DIST, { recursive: true });
cpSync(join(ROOT, 'src'), DIST, { recursive: true });
mkdirSync(join(DIST, 'fonts'), { recursive: true });
const fontDir = join(ROOT, 'node_modules/@fontsource-variable/assistant/files');
cpSync(join(fontDir, 'assistant-hebrew-wght-normal.woff2'), join(DIST, 'fonts/assistant-hebrew.woff2'));
cpSync(join(fontDir, 'assistant-latin-wght-normal.woff2'), join(DIST, 'fonts/assistant-latin.woff2'));
const serifDir = join(ROOT, 'node_modules/@fontsource-variable/frank-ruhl-libre/files');
cpSync(join(serifDir, 'frank-ruhl-libre-hebrew-wght-normal.woff2'), join(DIST, 'fonts/frank-ruhl-hebrew.woff2'));
cpSync(join(serifDir, 'frank-ruhl-libre-latin-wght-normal.woff2'), join(DIST, 'fonts/frank-ruhl-latin.woff2'));

for (const key of PAGES) {
  const outDir = key === 'home' ? DIST : join(DIST, key);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'index.html'), renderPage(key));
}

// עמוד 404 (GitHub Pages מציג אותו לכל כתובת שלא קיימת)
writeFileSync(
  join(DIST, '404.html'),
  layout({
    key: '404',
    meta: { title: 'העמוד לא נמצא', description: 'העמוד שחיפשתם לא נמצא.' },
    main: `<article class="guide"><h1>העמוד לא נמצא</h1><p>ייתכן שהקישור השתנה. אפשר לחזור <a href="${BASE}">לעמוד הבית</a> ולבחור משם את המדריך.</p></article>`,
  }),
);

// lastmod: תאריך ה-commit האחרון שבו השתנה קובץ התוכן של העמוד.
// בלי היסטוריית git מלאה (למשל clone רדוד) התאריך לא אמין, ולכן לא נכתב בכלל.
function gitLastModified(file) {
  try {
    if (execFileSync('git', ['rev-parse', '--is-shallow-repository'], { cwd: ROOT, encoding: 'utf8' }).trim() !== 'false') return '';
    return execFileSync('git', ['log', '-1', '--format=%cs', '--', file], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}
const sitemapEntries = PAGES.map((k) => {
  const loc = site.siteUrl + (k === 'home' ? '' : `${k}/`);
  const lastmod = gitLastModified(`content/${k}.md`);
  return `  <url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`;
});
writeFileSync(
  join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries.join('\n')}\n</urlset>\n`,
);
writeFileSync(join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${site.siteUrl}sitemap.xml\n`);
writeFileSync(join(DIST, '.nojekyll'), '');

if (!existsSync(join(DIST, 'js/app.js'))) throw new Error('חסר src/js/app.js');
console.log(`נבנה ב-dist/ (BASE_PATH=${BASE}), ${PAGES.length} עמודים.`);
