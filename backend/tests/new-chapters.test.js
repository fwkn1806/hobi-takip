import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, KEEP_DAYS, latestChapters, mergeTurkish } from '../new-chapters/events.js';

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

test('Türkçe sitede yeni bölüm, bilinen bölüme ya da yüklendiği güne göre bulunur', () => {
  const night = Date.parse('2026-12-27T22:30:00Z'); // Türkiye'de 28 Aralık 01:30
  const list = (...rows) => rows.map(([n, d]) => ({ n, day: d && `2026-12-${d}` }));
  assert.deepEqual(latestChapters(list([343, '28'], [342, '28'], [341, '20']), 341, night), { from: 341, chapter: 343, at: night });
  assert.deepEqual(latestChapters(list([343, '27'], [342, '27'], [341, '20']), null, night), { from: 341, chapter: 343, at: Date.parse('2026-12-27T09:00:00Z') });
  assert.equal(latestChapters(list([343, '28']), 343, night), null);
  // Eski bölüm, toptan yükleme ve büyük sıçrama yeni sayılmaz.
  assert.equal(latestChapters(list([343, '12'], [342, '05']), null, night), null);
  assert.equal(latestChapters(list([2, '28'], [1, '28']), null, night), null);
  assert.deepEqual(latestChapters(list([2, '28'], [1, '28']), null, night, true), { from: 0, chapter: 2, at: night });
  assert.equal(latestChapters(list([90, '28'], [5, '20']), 5, night), null);
  assert.equal(latestChapters([], 5, night), null);
});

test('iki Türkçe site birleşirken zaten okunabilen bölüm yeniden yazılmaz', () => {
  const e = (site, id, chapter, more) => ({ id, site, from: chapter - 1, chapter, at: now, ...more });
  const lasts = { 1: 300, 2: 10 };
  const events = [e('Webtoon Hattı', 3, 50, { at: now - DAY }), e('Webtoon Hattı', 4, 50, { at: now - DAY, ai: true }), e('Okutoon', 9, 1, { at: now - 8 * DAY })];
  const r = mergeTurkish({ okutoon: [e('Okutoon', 3, 50), e('Okutoon', 4, 50)], hatti: [e('Webtoon Hattı', 1, 9), e('Webtoon Hattı', 2, 11), e('Webtoon Hattı', 5, 7)] }, events, now, (id) => lasts[id] ?? 0);
  assert.deepEqual(r.map((x) => [x.id, x.site]), [[4, 'Okutoon'], [2, 'Webtoon Hattı'], [5, 'Webtoon Hattı'], [3, 'Webtoon Hattı'], [4, 'Webtoon Hattı']]);
});
