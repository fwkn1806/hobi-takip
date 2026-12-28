import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, KEEP_DAYS } from '../new-chapters/events.js';

const DAY = 864e5;
const now = 20000 * DAY + 10 * 36e5;
const series = (id, total, more = {}) => ({ id, title: `Seri ${id}`, romanized_title: `Seri ${id}`, type: 'manhwa', total_chapters: total, genres: ['action'], tags: ['Murim', 'Full Color'], cover: { x250: { x1: 'https://k.test/1' } }, ...more });

test('ilk kez görülen seri yalnızca kaydedilir', () => {
  const r = compare({}, [series(1, '343')], now);
  assert.deepEqual(r, { counts: { 1: 343 }, events: [] });
});

test('bölüm sayısı artınca olay yazılır, etiketler süzülür', () => {
  const r = compare({ counts: { 1: 341, 2: 10, 3: 5 } }, [series(1, '343'), series(2, '10'), series(3, null)], now, new Set(['Murim']));
  assert.deepEqual(r.counts, { 1: 343, 2: 10, 3: 5 });
  assert.deepEqual(r.events, [{ id: 1, title: 'Seri 1', alt: undefined, kind: 'manhwa', cover: 'https://k.test/1', genres: ['action'], tags: ['Murim'], from: 341, chapter: 343, at: now }]);
});

test('azalma ve büyük sıçrama yeni bölüm sayılmaz ama sayı güncellenir', () => {
  const r = compare({ counts: { 1: 50, 2: 10 } }, [series(1, '45'), series(2, '90')], now);
  assert.deepEqual(r, { counts: { 1: 45, 2: 90 }, events: [] });
});

test('aynı günkü bölümler birleşir, eskiler silinir, en yeni başta durur', () => {
  const old = [
    { id: 1, from: 339, chapter: 340, at: now - 36e5 },
    { id: 1, from: 338, chapter: 339, at: now - 2 * DAY },
    { id: 9, from: 1, chapter: 2, at: now - (KEEP_DAYS + 1) * DAY },
  ];
  const r = compare({ counts: { 1: 340 }, events: old }, [series(1, '341')], now);
  assert.deepEqual(r.events.map((e) => [e.id, e.from, e.chapter]), [[1, 339, 341], [1, 338, 339]]);
});
