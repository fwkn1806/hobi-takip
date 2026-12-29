import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeItem } from '../src/model.js';
import { computeStats, finishedYears, ticks } from '../src/stats.js';

const items = [
  { type: 'kitap', title: 'A', status: 'done', total: 300, rating: 4, genre: 'Roman', finishedAt: '2024-02-10' },
  { type: 'kitap', title: 'B', status: 'done', progress: 120, rating: 0, genre: 'roman', finishedAt: '2026-02-01' },
  { type: 'oyun', title: 'C', status: 'done', progress: 12.5, rating: 5, genre: 'Platform', finishedAt: '2026-02-28' },
  { type: 'muzik', title: 'D', status: 'done', rating: 1, genre: 'Rock', createdAt: new Date(2025, 4, 3).getTime() },
  { type: 'muzik', title: 'F', status: 'planned', createdAt: new Date(2026, 1, 3).getTime() },
  { type: 'kitap', title: 'E', status: 'active', progress: 50, total: 500 },
].map(normalizeItem);

test('tüm zamanlar', () => {
  const s = computeStats(items);
  assert.equal(s.total, 3);
  assert.deepEqual(s.counts, { kitap: 2, oyun: 1, muzik: 2 });
  assert.equal(s.chapters, 420);
  assert.equal(s.hours, 12.5);
  assert.equal(s.avgRating, 4.5);
  assert.equal(s.undated, 0);
  assert.deepEqual(s.genres, [{ name: 'Roman', count: 2 }, { name: 'Platform', count: 1 }]);
  assert.deepEqual(s.timeline.map((b) => [b.label, b.sum]), [['2024', 1], ['2025', 0], ['2026', 2]]);
  assert.deepEqual(s.songs.map((b) => [b.label, b.sum]), [['2025', 1], ['2026', 1]]);
});

test('tek yıl aylara bölünür', () => {
  const s = computeStats(items, '2026');
  assert.equal(s.total, 2);
  assert.equal(s.chapters, 120);
  assert.equal(s.timeline.length, 12);
  assert.deepEqual(s.timeline[1].counts, { kitap: 1, oyun: 1 });
  assert.deepEqual(s.counts, { kitap: 1, oyun: 1, muzik: 1 });
  assert.equal(s.songs[1].sum, 1);
});

test('boş veri', () => {
  const s = computeStats([]);
  assert.equal(s.avgRating, null);
  assert.deepEqual(s.timeline, []);
});

test('yıllar ve eksen', () => {
  assert.deepEqual(finishedYears(items), ['2026', '2025', '2024']);
  assert.deepEqual(ticks(0), [0, 1]);
  assert.deepEqual(ticks(3), [0, 1, 2, 3]);
  assert.deepEqual(ticks(9), [0, 5, 10]);
});
