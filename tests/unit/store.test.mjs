// בדיקות למנגנון השמירה של הצ׳קליסטים הקצרים (src/js/store.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../src/js/store.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

test('מצב התחלתי: שום דבר לא מסומן', () => {
  assert.equal(S.isChecked(S.emptyState(), 'levaya', 'water'), false);
});

test('סימון נשמר ונטען מחדש', () => {
  const storage = memoryStorage();
  const store = S.createStore(storage);
  let st = store.load().state;
  st = S.setChecked(st, 'levaya', 'water', true);
  st = S.setChecked(st, 'shiva', 'meals', true);
  assert.ok(store.save(st));
  const again = S.createStore(storage).load().state;
  assert.equal(S.isChecked(again, 'levaya', 'water'), true);
  assert.equal(S.isChecked(again, 'shiva', 'meals'), true);
});

test('ביטול סימון', () => {
  let st = S.setChecked(S.emptyState(), 'levaya', 'water', true);
  st = S.setChecked(st, 'levaya', 'water', false);
  assert.equal(S.isChecked(st, 'levaya', 'water'), false);
});

test('ניקוי רשימה אחת לא נוגע ברשימות אחרות', () => {
  let st = S.setChecked(S.emptyState(), 'levaya', 'water', true);
  st = S.setChecked(st, 'shiva', 'meals', true);
  st = S.clearList(st, 'levaya');
  assert.equal(S.isChecked(st, 'levaya', 'water'), false);
  assert.equal(S.isChecked(st, 'shiva', 'meals'), true);
});

test('נתונים מגרסה עתידית לא נדרסים (קריאה בלבד)', () => {
  const r = S.parseStored(JSON.stringify({ version: 99, lists: { levaya: { checked: { water: true } } } }));
  assert.equal(r.readOnly, true);
  assert.equal(S.isChecked(r.state, 'levaya', 'water'), true);
});

test('נתונים פגומים: מתחילים מחדש אבל שומרים עותק', () => {
  const storage = memoryStorage({ [S.STORAGE_KEY]: '{not json' });
  const r = S.createStore(storage).load();
  assert.equal(r.corrupt, true);
  const copies = Object.keys(storage.data).filter((k) => k.startsWith(S.STORAGE_KEY + ':corrupt:'));
  assert.equal(copies.length, 1);
  assert.equal(storage.data[copies[0]], '{not json');
});

test('localStorage חסום: לא נזרקת שגיאה והשמירה מסומנת כלא זמינה', () => {
  const blocked = { getItem() { throw new Error(); }, setItem() { throw new Error(); }, removeItem() { throw new Error(); } };
  const store = S.createStore(blocked);
  assert.equal(store.available, false);
  assert.equal(store.save(S.emptyState()), false);
  assert.deepEqual(store.load().state, S.emptyState());
});

test('נתונים ישנים של מעקב הבירוקרטיה לא נמחקים בשמירה', () => {
  const storage = memoryStorage({
    [S.STORAGE_KEY]: JSON.stringify({ version: 1, lists: { siddurim: { tasks: { 'death-certificate': { status: 'done', note: 'קיבלנו' } } } } }),
  });
  const store = S.createStore(storage);
  const st = S.setChecked(store.load().state, 'levaya', 'water', true);
  store.save(st);
  const saved = JSON.parse(storage.data[S.STORAGE_KEY]);
  assert.equal(saved.lists.siddurim.tasks['death-certificate'].note, 'קיבלנו');
});
