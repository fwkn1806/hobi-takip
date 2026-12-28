import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCards, collectTurkish, linkSeries, parseLastChapter, parseListing } from '../new-chapters/turkish.js';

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
  assert.equal(applyCards(list, [{ slug: 'a', title: 'A', count: 6 }, { slug: 'b', title: 'B', count: 7 }], 2), 1);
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
