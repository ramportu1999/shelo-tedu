// הצ׳קליסטים הקצרים בסוף המדריכים (הלוויה, שבעה, מצבה).
// הסימונים נשמרים רק בדפדפן (ראו store.js). צ׳קליסט הבירוקרטיה הוא טבלה להורדה, בלי שמירה באתר.
import * as S from './store.js';

let store;
let state;
let readOnly = false;

function safeLocalStorage() {
  try {
    return window.localStorage;
  } catch {
    return {
      getItem() { throw new Error('blocked'); },
      setItem() { throw new Error('blocked'); },
      removeItem() { throw new Error('blocked'); },
    };
  }
}

function commit(next) {
  state = next;
  if (!readOnly) store.save(state);
}

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v);
  }
  el.append(...children);
  return el;
}

function syncChecklist(section) {
  const listId = section.dataset.checklist;
  section.querySelectorAll('input[data-item]').forEach((input) => {
    input.checked = S.isChecked(state, listId, input.dataset.item);
  });
  updateCount(section);
}

// חיווי קטן בראש הצ׳קליסט: "2 מתוך 10 משימות סומנו"
function updateCount(section) {
  const out = section.querySelector('[data-count]');
  if (!out) return;
  const inputs = section.querySelectorAll('input[data-item]');
  const done = [...inputs].filter((i) => i.checked).length;
  out.textContent = `${done} מתוך ${inputs.length} משימות סומנו`;
  out.hidden = false;
}

function initChecklist(section) {
  const listId = section.dataset.checklist;
  syncChecklist(section);
  section.addEventListener('change', (e) => {
    const input = e.target.closest('input[data-item]');
    if (!input) return;
    commit(S.setChecked(state, listId, input.dataset.item, input.checked));
    updateCount(section);
  });

  const footer = section.querySelector('[data-enhance]');
  if (!footer) return;
  // הודעה רק כשהשמירה חסומה בדפדפן; במצב רגיל אין צורך להסביר.
  const note = store.available ? h('span') : h('p', {}, 'לא ניתן לשמור את הסימונים בדפדפן הזה.');
  const clear = h(
    'button',
    {
      type: 'button',
      class: 'button-quiet',
      onclick: () => {
        if (!confirm('לנקות את כל הסימונים ברשימה הזו?')) return;
        commit(S.clearList(state, listId));
        syncChecklist(section);
      },
    },
    'ניקוי הסימונים',
  );
  footer.append(note, clear);
  footer.hidden = false;
}

function init() {
  store = S.createStore(safeLocalStorage());
  const loaded = store.load();
  state = loaded.state;
  readOnly = loaded.readOnly;
  const sections = document.querySelectorAll('[data-checklist]');
  sections.forEach(initChecklist);
  window.addEventListener('storage', (e) => {
    if (e.key !== S.STORAGE_KEY) return;
    state = store.load().state;
    sections.forEach(syncChecklist);
  });
}

init();
