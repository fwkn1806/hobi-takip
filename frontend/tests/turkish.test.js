import test from 'node:test';
import assert from 'node:assert/strict';
import { indexTitles } from '../src/titles.js';
import { catalogIdOf, setTurkish, turkishFor, turkishHuman, turkishOf, turkishShort, turkishSource } from '../src/turkish.js';

const okutoon = {
  list: { 'nano-machine': ['Nano Machine', 340, 342, 1], 'crazy-demon': ['Return of the Crazy Demon', 220, 223, 1], kilic: ['Legend of the Northern Blade', 202, null, 1] },
  links: { 49377: 'crazy-demon' },
};
const hatti = {
  list: {
    'hua-dagi': ['Hua Dağı Mezhebinin Dönüşü', 0, 192, 't', ['화산귀환', 'Return of the Mount Hua Sect'], 0],
    nano: ['Nano Machine', 0, 345, 't', [], 1], kilic: ['Legend of the Northern Blade', 0, 202, 't', [], 0], bekleyen: ['Bekleyen Seri', 0, null, 't', [], 0],
  },
  links: {},
};

test('Türkçe bölüm numarayla, adla ya da takma adla bulunur', () => {
  assert.equal(turkishOf({ id: 145, title: 'Nano Machine' }), null);
  setTurkish('Okutoon', okutoon);
  assert.equal(turkishOf({ id: 'x1', title: 'nano machine', source: '' }).chapter, 342);
  const demon = turkishOf({ id: 'x2', title: 'Return of the Mad Demon', source: 'mangabaka:49377' });
  assert.deepEqual([demon.chapter, demon.exact], [223, true]);
  const blade = turkishOf({ id: 9, title: 'Başka', secondary_titles: { en: [{ title: 'The Legend of the Northern Blade' }] } });
  assert.deepEqual([blade.chapter, blade.exact], [202, false]);
  assert.equal(turkishOf({ id: 10, title: 'Olmayan' }), null);
});

test('iki kaynaktan ileride olan gösterilir, eşitse numarası bilinen önce gelir', () => {
  setTurkish('Webtoon Hattı', hatti);
  const nano = turkishOf({ id: 1, title: 'Nano Machine' });
  assert.equal(nano.chapter, 345);
  assert.deepEqual(nano.found.map(turkishSource), ['Webtoon Hattı: 345.\u00a0bölüm, yapay zekâ çevirisi', 'Okutoon: 342.\u00a0bölüm']);
  const blade = turkishOf({ id: 2, title: 'Legend of the Northern Blade' });
  assert.deepEqual([blade.chapter, blade.exact, blade.found.map(turkishSource)[1]], [202, true, 'Okutoon: 202\u00a0bölüm']);
  // Türkçe adla kayıtlı seri, sitedeki diğer adlarından bulunur.
  assert.equal(turkishOf({ id: 3, title: 'Return of the Blossoming Blade', native_title: '화산귀환' }).chapter, 192);
  assert.equal(turkishOf({ id: 4, title: 'Bekleyen Seri' }), null);
});

test('aynı adda iki seri varsa asıl adı uyan, sonra bölümü çok olan seçilir', () => {
  const index = indexTitles({ a: ['Kılıç Ustası', 0, 5, 't', ['Sword Master'], 0], b: ['Sword Master', 0, 3, 't', [], 0], c: ['Sword-Master', 0, 9, 't', ['abc', '武林外傳'], 0] });
  assert.equal(index.get('swordmaster'), 'c');
  assert.equal(index.get('abc'), undefined);
  assert.equal(index.get('武林外傳'), 'c');
});

test('Türkçe bölüm cümleleri', () => {
  const t = { chapter: 342, exact: true };
  assert.equal(turkishFor(t, 253), 'Türkçesi 342. bölümde, 89\u00a0bölüm seni bekliyor');
  assert.equal(turkishFor(t, 342), 'Türkçesi 342. bölümde, çeviriye yetiştin');
  assert.equal(turkishFor(t, 400), 'Türkçesi 342. bölümde, sen daha ileridesin');
  assert.equal(turkishFor({ chapter: 202, exact: false }, 5), 'Türkçesi 202 bölüm');
  assert.equal(turkishShort(t), 'Türkçe 342.\u00a0bölümde');
});

test('yapay zekâ çevirisi öndeyse belirtilir, insan çevirisinin yeri de yazılır', () => {
  setTurkish('Okutoon', okutoon);
  setTurkish('Webtoon Hattı', hatti);
  const nano = turkishOf({ id: 1, title: 'Nano Machine' });
  assert.equal(nano.ai, true);
  assert.equal(turkishFor(nano, 340), 'Türkçesi 345. bölümde (yapay zekâ çevirisi), 5\u00a0bölüm seni bekliyor');
  assert.equal(turkishHuman(nano), 'İnsan çevirisi 342. bölümde');
  // Aynı bölümdelerse insan çevirisi sayılır.
  setTurkish('Webtoon Hattı', { list: { nano: ['Nano Machine', 0, 342, 't', [], 1] }, links: {} });
  const same = turkishOf({ id: 1, title: 'Nano Machine' });
  assert.deepEqual([same.ai, same.human], [false, null]);
  assert.equal(catalogIdOf('return of the crazy demon'), '49377');
  assert.equal(catalogIdOf('Nano Machine'), null);
});
