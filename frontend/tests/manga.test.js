import test from 'node:test';
import assert from 'node:assert/strict';
import { byRecent, mangaStats, rankOf, RANKS } from '../src/manga-stats.js';
import { titleKey } from '../src/titles.js';

test('okunan bölümler durumuna göre sayılır', () => {
  assert.deepEqual(mangaStats([
    { status: 'done', total: 162, progress: 10 },
    { status: 'done', total: null, progress: 40 },
    { status: 'active', total: 500, progress: 12.5 },
    { status: 'active', total: 500, progress: null },
    { status: 'planned', total: 327, progress: 9 },
    { status: 'dropped', total: 90, progress: 6 },
  ]), { chapters: 220, series: 4 });
});

test('rütbe okunan bölümle yükselir', () => {
  assert.deepEqual(rankOf(0), { name: 'Acemi', next: 'Üçüncü sınıf savaşçı', left: 50, percent: 0 });
  assert.equal(rankOf(49).name, 'Acemi');
  assert.equal(rankOf(50).name, 'Üçüncü sınıf savaşçı');
  assert.equal(rankOf(1750).percent, 50);
  assert.deepEqual(rankOf(25000), { name: RANKS.at(-1)[1], next: null, left: 0, percent: 100 });
});

test('son okunan seri başa gelir', () => {
  const list = [{ id: 'a', updatedAt: 1, createdAt: 9 }, { id: 'b', updatedAt: 5, createdAt: 1 }, { id: 'c', updatedAt: 5, createdAt: 2 }];
  assert.deepEqual(list.sort(byRecent).map((i) => i.id), ['c', 'b', 'a']);
});

test('aynı serinin farklı yazılışları eşleşir', () => {
  assert.equal(titleKey('Nano  Machine!'), titleKey('nano machine'));
  assert.equal(titleKey('IRON Fist'), titleKey('ıron fist'));
  assert.equal(titleKey('Pokémon'), titleKey('Pokemon'));
  assert.notEqual(titleKey('Gosu'), titleKey('Gosu 2'));
  assert.equal(titleKey('The Devil’s Heir'), titleKey("Devil's Heir"));
  assert.equal(titleKey('The A'), 'thea');
});
