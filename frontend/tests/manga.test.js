import test from 'node:test';
import assert from 'node:assert/strict';
import { byRecent, mangaStats, masteryOf, oneRowPerSeries, rankOf, RANKS } from '../src/manga-stats.js';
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
  assert.deepEqual(rankOf(0), { index: 0, name: 'Acemi', goal: 50, next: 'Üçüncü sınıf savaşçı', left: 50, percent: 0 });
  assert.equal(rankOf(49).name, 'Acemi');
  assert.equal(rankOf(50).name, 'Üçüncü sınıf savaşçı');
  assert.equal(rankOf(1750).percent, 50);
  assert.deepEqual(rankOf(25000), { index: 6, name: RANKS.at(-1)[1], goal: null, next: null, left: 0, percent: 100 });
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

test('aynı gün iki sitede çıkan bölüm tek satır olur, insan çevirisi öndedir', () => {
  const at = new Date(2026, 11, 28, 15).getTime();
  const e = (id, site, chapter, more) => ({ id, site, chapter, at, ...more });
  const events = [e(1, 'W', 9, { ai: true }), e(1, 'O', 9), e(2, 'O', 5), e(2, 'W', 6, { ai: true }), e(1, 'O', 8, { at: at - 864e5 })];
  assert.deepEqual(oneRowPerSeries(events).map((x) => [x.id, x.site, x.chapter]), [[1, 'O', 9], [2, 'W', 6], [1, 'O', 8]]);
});

test('manganın genel puanı verilen ayrıntıların ortalamasıdır', async () => {
  const { averageOf, wordFor } = await import('../src/manga-score.js');
  assert.deepEqual([averageOf([9, 8.5, 0, 0, 0]), averageOf([0, 0, 0, 0, 0]), averageOf([10, 9, 9, 8, 7.3])], [8.8, 0, 8.7]);
  assert.deepEqual([0, 2.9, 3, 6.9, 7, 9].map(wordFor), ['Puan vermedin', 'Vakit kaybı', 'İdare eder', 'Güzel', 'Çok iyi', 'Efsane']);
});

test('ustalık okunan bölümle beş basamakta yükselir', () => {
  assert.deepEqual([0, 1, 29, 30, 100, 499, 500].map((n) => masteryOf(n).level), [0, 1, 1, 2, 3, 4, 5]);
  assert.deepEqual(masteryOf(120), { level: 3, name: 'Usta', next: 250 });
  assert.equal(masteryOf(900).next, null);
});

test('panellerde önce takip edilen seriler, yer kalırsa listede olmayanlar durur', async () => {
  const { pickPanels } = await import('../src/manga-panels.js');
  const item = (id, title, progress, more) => ({ id, title, progress, status: 'active', source: `mangabaka:${id}`, cover: 'x', updatedAt: 0, createdAt: 0, ...more });
  const items = [item('1', 'Eski', 10, { updatedAt: 5 }), item('2', 'Yetişilmiş', 50), item('3', 'Haberli', 20), item('4', 'Sırada', null, { status: 'planned' }), item('5', 'Yeni haberli', 7)];
  const e = (id, chapter, at, more) => ({ id: Number(id), title: `s${id}`, chapter, at, cover: 'c', kind: 'manhwa', ...more });
  const events = [e(3, 21, 100), e(3, 20, 300), e(5, 9, 200), e(2, 50, 400), e(4, 3, 500), e(8, 3, 250), e(9, 4, 260), e(9, 3, 240), e(10, 1, 900, { cover: '' }), e(11, 1, 950, { kind: 'manga' })];
  const last = { 1: 14, 2: 50, 3: 21, 5: 9 };
  const panels = pickPanels(items, events, { count: 5, lastOf: (i) => last[i.id] ?? null, fits: (x) => x.kind === 'manhwa' });
  assert.deepEqual(panels.map((p) => [p.item?.id ?? null, p.event?.id ?? null, p.chapter, p.waiting, p.fresh]), [
    ['5', 5, 9, 2, true], ['3', 3, 21, 1, true], ['1', null, 14, 4, false], [null, 9, 4, 0, true], [null, 8, 3, 0, true],
  ]);
  assert.equal(pickPanels(items, events, { count: 2, lastOf: () => null }).length, 2);
});
