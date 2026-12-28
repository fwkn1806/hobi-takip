import test from 'node:test';
import assert from 'node:assert/strict';
import { mangaStats, rankOf, RANKS } from '../src/manga-stats.js';

test('okunan bölümler durumuna göre sayılır', () => {
  assert.deepEqual(mangaStats([
    { status: 'done', total: 162, progress: 10 },
    { status: 'done', total: null, progress: 40 },
    { status: 'active', total: 500, progress: 12.5 },
    { status: 'active', total: 500, progress: null },
    { status: 'planned', total: 327, progress: null },
  ]), { chapters: 214, series: 3 });
});

test('rütbe okunan bölümle yükselir', () => {
  assert.deepEqual(rankOf(0), { name: 'Acemi', next: 'Üçüncü sınıf savaşçı', left: 50, percent: 0 });
  assert.equal(rankOf(49).name, 'Acemi');
  assert.equal(rankOf(50).name, 'Üçüncü sınıf savaşçı');
  assert.equal(rankOf(1750).percent, 50);
  assert.deepEqual(rankOf(25000), { name: RANKS.at(-1)[1], next: null, left: 0, percent: 100 });
});
