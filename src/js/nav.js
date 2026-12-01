// ניווט צדדי: מסמן בתוכן העניינים שבצד את הסעיף שקוראים עכשיו,
// וסוגר את תפריט הנייד בלחיצה על Escape או מחוץ לתפריט.

const tocLinks = [...document.querySelectorAll('.sidebar .sidenav-toc a')];
const targets = tocLinks.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1))));

function markCurrent() {
  let current = -1;
  targets.forEach((t, i) => {
    if (t && t.getBoundingClientRect().top < 140) current = i;
  });
  tocLinks.forEach((a, i) => {
    if (i === current) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  });
}

if (tocLinks.length) {
  let queued = false;
  window.addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; markCurrent(); });
  }, { passive: true });
  markCurrent();
}

const menu = document.querySelector('details.menu');
if (menu) {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
  document.addEventListener('click', (e) => {
    if (menu.open && !menu.contains(e.target)) menu.open = false;
  });
}

// סעיפים מתקפלים: מעבר לסעיף (מתוכן העניינים, מקישור או מכתובת עם #) פותח אותו,
// ולפני הדפסה נפתחים כל הסעיפים כדי שהתוכן כולו יודפס.
function openTarget(hash) {
  if (!hash || hash.length < 2) return;
  const el = document.getElementById(decodeURIComponent(hash.slice(1)));
  const box = el && el.closest('details.topic');
  if (box) box.open = true;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href^="#"]');
  if (a) openTarget(a.hash);
});
window.addEventListener('hashchange', () => openTarget(location.hash));
openTarget(location.hash);
window.addEventListener('beforeprint', () => {
  document.querySelectorAll('details.topic, details.task-list-toggle').forEach((d) => { d.open = true; });
});
