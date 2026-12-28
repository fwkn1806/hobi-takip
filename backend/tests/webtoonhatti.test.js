import test from 'node:test';
import assert from 'node:assert/strict';
import { collectWebtoonHatti, parseSeries } from '../new-chapters/webtoonhatti.js';

const page = (slug, last, names = []) => `<script type="application/ld+json">{"@type":"ComicSeries","alternateName":${JSON.stringify(names)}}</script>
  <a href="https://webtoonhatti.com.tr/manga/${slug}/bolum-1/" class="btn">İlk</a><a href="https://webtoonhatti.com.tr/manga/${slug}/bolum-${last}/" class="btn" title="Son bölüm">`;

test('seri sayfasından son bölüm ve diğer adlar okunur', () => {
  assert.deepEqual(parseSeries(page('hua', '192', ['화산귀환', 'Mount &amp; Hua', '']), 'hua'), { last: 192, names: ['화산귀환', 'Mount & Hua'] });
  assert.deepEqual(parseSeries(page('a', '3-5', ['북검전기 / Legend of the Northern Blade', 'Fate/Zero']), 'a'), { last: 3.5, names: ['북검전기', 'Legend of the Northern Blade', 'Fate/Zero'] });
  assert.deepEqual(parseSeries('<script type="application/ld+json">{bozuk</script>', 'hua'), { last: null, names: [] });
});

function site(series, pages) {
  const asked = [];
  const get = async (url, kind) => {
    if (kind === 'json' && url.includes('manga_genre?')) return [{ id: 19, slug: 'dovus-sanatlari' }, { id: 22, slug: 'yapay-zeka-ceviri' }];
    if (kind === 'json') return series.slice(Number(url.match(/offset=(\d+)/)[1]), Number(url.match(/offset=(\d+)/)[1]) + 100);
    const slug = url.split('/').at(-2);
    asked.push(slug);
    if (pages[slug] instanceof Error) throw pages[slug];
    return pages[slug] ?? null;
  };
  return { get, asked };
}
const entry = (slug, title, modified, genres = []) => ({ slug, title: { rendered: title }, modified, manga_genre: genres });

test('önce eşleşen ve murim seriler okunur, sonra yalnızca güncellenenler', async () => {
  const series = [entry('ask', 'Aşk', '3'), entry('hua', 'Hua Dağı', '1', [19]), entry('nano', 'Nano Machine', '1', [22])];
  const catalog = [{ id: 145, title: 'Nano Machine' }, { id: 7, title: 'Return of the Blossoming Blade', native_title: '화산귀환' }];
  const one = site(series, { ask: page('ask', '9'), hua: page('hua', '192', ['화산귀환']), nano: page('nano', '340') });
  const first = await collectWebtoonHatti(null, catalog, one.get, async () => {}, 1);
  assert.deepEqual(one.asked, ['nano', 'hua', 'ask']);
  assert.deepEqual(first.list.nano, ['Nano Machine', 0, 340, '1', [], 1]);
  assert.deepEqual([first.links, first.waiting], [{ 145: 'nano', 7: 'hua' }, []]);

  series[1] = entry('hua', 'Hua Dağı', '5', [19]);
  const two = site(series, { hua: new Error('HTTP 403') });
  const second = await collectWebtoonHatti(first, catalog, two.get, async () => {}, 2);
  assert.deepEqual(two.asked, ['hua']);
  // Sayfa okunamazsa eski numara korunur, seri sırada kalır.
  assert.deepEqual([second.list.hua[2], second.waiting, second.problem], [192, ['hua'], 'HTTP 403']);
  await assert.rejects(collectWebtoonHatti(second, catalog, async () => null, async () => {}, 3), /okunamadı/);
});

test('süre dolunca okunanlar saklanır, kalanlar sırada bekler', async () => {
  const { get, asked } = site([entry('a', 'A', '1'), entry('b', 'B', '2')], { b: page('b', '7') });
  let checks = 0;
  const r = await collectWebtoonHatti(null, [], get, async () => {}, 1, () => ++checks > 2);
  assert.deepEqual([asked, r.list.b[2], r.waiting, r.problem], [['b'], 7, ['a'], null]);
  await assert.rejects(collectWebtoonHatti(r, [], get, async () => {}, 2, () => true), /yavaş/);
});

test('güncellenen seri öne geçer ve yeni bölümü bildirilir, toptan yüklenen seri bildirilmez', async () => {
  const now = Date.parse('2026-12-28T18:00:00Z');
  const row = (n, day) => `<div data-chapter-number="${n}"><span class="chapter-date">${day} Aralık 2026</span></div>`;
  const series = [entry('nano', 'Nano Machine', '1'), entry('ask', 'Aşk', '2'), entry('yeni', 'Yepyeni', '2')];
  const { get, asked } = site(series, { nano: page('nano', '340') + row(340, 20), ask: page('ask', '9') + row(9, 28) + row(8, 21), yeni: page('yeni', '2') + row(2, 28) + row(1, 28) });
  const old = { list: { nano: ['Nano Machine', 0, null, '1', [], 0], ask: ['Aşk', 0, 8, '1', [], 0] }, waiting: ['nano'] };
  const r = await collectWebtoonHatti(old, [{ id: 145, title: 'Nano Machine' }], get, async () => {}, now);
  assert.deepEqual(asked, ['ask', 'yeni', 'nano']);
  assert.deepEqual(r.news, [{ slug: 'ask', from: 8, chapter: 9, at: now }]);
});
