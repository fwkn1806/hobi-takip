import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCards, collectTurkish, linkSeries, parseChapters, parseLastChapter, parseListing } from '../new-chapters/turkish.js';

const card = (slug, title, count) => `<a href="/${slug}" class="series-card">
  <h3 class="series-card-title">${title}</h3> <p><span class="stat">4.8</span> ${count ? `<span>${count} bölüm</span>` : ''}</p></a>`;

test('liste sayfasından ad ve bölüm adedi okunur', () => {
  assert.deepEqual(parseListing(card('nano-machine', 'Nano Machine', '342') + card('kai', 'Devil&#039;s &amp; Co', '1.203') + card('yok', 'Bölümsüz')), [
    { slug: 'nano-machine', title: 'Nano Machine', count: 342 }, { slug: 'kai', title: "Devil's & Co", count: 1203 },
  ]);
  assert.deepEqual(parseListing('<p>başka sayfa</p>'), []);
});

test('son bölümün numarası okunur', () => {
  const page = (n) => `<a href="/kai/bolum-1" class="x">ilk</a><a href="/kai/bolum-${n}" class="btn" title="Son bölüm" aria-label="Son bölüm">`;
  assert.equal(parseLastChapter(page('410'), 'kai'), 410);
  assert.equal(parseLastChapter(page('239-5'), 'kai'), 239.5);
  assert.equal(parseLastChapter('<p></p>', 'kai'), null);
});

test('değişen seri yenilenir, aynı kalan korunur', () => {
  const list = { a: ['A', 5, 5, 1], b: ['B', 7, 9, 1] };
  assert.deepEqual(applyCards(list, [{ slug: 'a', title: 'A', count: 6 }, { slug: 'b', title: 'B', count: 7 }], 2), ['a']);
  assert.deepEqual(list, { a: ['A', 6, null, 2], b: ['B', 7, 9, 1] });
});

test('seriler ana ve takma adlarıyla eşleşir, kısa takma ad sayılmaz', () => {
  const list = { 'return-of-the-crazy-demon': ['Return of the Crazy Demon', 220, 223, 1], player: ['Player', 247, null, 1] };
  const series = [
    { id: 1, title: 'Return of the Mad Demon', secondary_titles: { unknown: [{ title: 'The Return of the Crazy Demon' }] } },
    { id: 2, title: 'Başka', titles: [{ title: 'Player' }] },
    { id: 3, title: 'The Player' },
  ];
  assert.deepEqual(linkSeries(list, series), { 1: 'return-of-the-crazy-demon', 3: 'player' });
});

test('ilk seferde bütün liste, sonra yalnızca değişiklik olan sayfalar okunur', async () => {
  const pages = { 1: card('a', 'Alfa', 5), 2: card('b', 'Beta', 7), 3: card('c', 'Gama', 9) };
  let asked = [];
  const get = async (url) => {
    asked.push(url.replace('https://okutoon.net/', ''));
    const n = url.match(/sayfa=(\d+)/)?.[1];
    return n ? pages[n] ?? null : url.endsWith('/b') ? '<a href="/b/bolum-8" title="Son bölüm">' : null;
  };
  const series = [{ id: 7, title: 'Beta' }, { id: 8, title: 'Gama' }];
  const first = await collectTurkish(null, series, get, async () => {}, 1);
  assert.deepEqual(asked, ['tur?sira=updated&sayfa=1', 'tur?sira=updated&sayfa=2', 'tur?sira=updated&sayfa=3', 'tur?sira=updated&sayfa=4', 'b', 'c']);
  assert.deepEqual([first.full, first.links, first.list.b, first.list.c], [true, { 7: 'b', 8: 'c' }, ['Beta', 7, 8, 1], ['Gama', 9, 0, 1]]);
  asked = [];
  const second = await collectTurkish(first, series, get, async () => {}, 2);
  assert.deepEqual(asked, ['tur?sira=updated&sayfa=1']);
  assert.deepEqual(second.list, first.list);
  await assert.rejects(collectTurkish(first, series, async () => '<p>değişti</p>', async () => {}, 3), /okunamadı/);
});

const row = (n, day) => `<div data-chapter-number="${n}" data-chapter-number-label="${n}"><a></a><span class="chapter-date">${day}</span></div>`;

test('seri sayfasındaki bölümler günleriyle okunur', () => {
  assert.deepEqual(parseChapters(row('86.000', '28 Aralık 2026') + row('85.500', '3 Şubat 2026') + row('1.000', 'dün')), [
    { n: 86, day: '2026-12-28' }, { n: 85.5, day: '2026-02-03' }, { n: 1, day: null },
  ]);
  assert.deepEqual(parseChapters('<p></p>'), []);
});

test('güncellenen serinin yeni bölümleri bulunur, liste ilk kez dolarken son günlere bakılır', async () => {
  const now = Date.parse('2026-12-28T18:00:00Z');
  const last = (slug, n) => `<a href="/${slug}/bolum-${n}" title="Son bölüm">`;
  const pages = { a: row(6, '28 Aralık 2026') + row(5, '21 Aralık 2026') + last('a', 6), b: row(7, '26 Aralık 2026') + row(6, '19 Aralık 2026') + last('b', 7), c: row(9, '2 Aralık 2026') + last('c', 9) };
  const asked = [];
  const site = (cards) => async (url) => {
    if (url.includes('sayfa=1')) return cards;
    if (url.includes('sayfa=')) return null;
    asked.push(url.split('/').at(-1));
    return pages[asked.at(-1)];
  };
  const old = { full: true, list: { a: ['Alfa', 5, 4, 1], b: ['Beta', 7, 7, 1], c: ['Gama', 9, 9, 1] } };
  const one = await collectTurkish(old, [], site(card('a', 'Alfa', 6) + card('b', 'Beta', 7) + card('c', 'Gama', 9)), async () => {}, now);
  assert.deepEqual([asked, one.news], [['a'], [{ slug: 'a', from: 4, chapter: 6, at: now }]]);

  const two = await collectTurkish(old, [], site(card('a', 'Alfa', 6) + card('b', 'Beta', 7) + card('c', 'Gama', 9)), async () => {}, now, true);
  assert.deepEqual(two.news, [{ slug: 'a', from: 5, chapter: 6, at: now }, { slug: 'b', from: 6, chapter: 7, at: Date.parse('2026-12-26T09:00:00Z') }]);
});
