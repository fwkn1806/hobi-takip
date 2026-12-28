import test from 'node:test';
import assert from 'node:assert/strict';
import { collect } from '../games/collect.js';
import { Refused } from '../games/ask.js';
import { phoneRow } from '../games/igdb.js';
import { steamIdOf, storeRow } from '../games/steam.js';
import { collectNews, parseFeed } from '../games/news.js';
import { open } from '../../frontend/src/lock.js';

const ID = '76561190000000001';
const item = (appid, name, more = {}) => ({ success: 1, appid, name, tagids: [19, 122], basic_info: { developers: [{ name: 'Yapımcı' }] }, reviews: { summary_filtered: { review_count: appid } },
  assets: { asset_url_format: `steam/apps/${appid}/\${FILENAME}?t=5`, library_capsule_2x: 'library_600x900_2x.jpg', library_hero: 'abc/library_hero.jpg' }, ...more });

/** Steam ve IGDB'nin yerine geçer; istenen adresleri not eder. */
function fake(over = {}) {
  const seen = [];
  const answers = {
    GetTagList: { response: { tags: [{ tagid: 19, name: 'Aksiyon' }, { tagid: 122, name: 'RYO' }] } },
    ResolveVanityURL: { response: { success: 1, steamid: ID } },
    GetOwnedGames: { response: { game_count: 1, games: [{ appid: 7, name: 'Gizli Oyun', playtime_forever: 125, playtime_2weeks: 30, rtime_last_played: 1700000000 }] } },
    GetItems: { response: { store_items: [item(7, 'Gizli Oyun')] } },
    Query: { response: { store_items: [item(1, 'Az bilinen'), item(9, 'Çok bilinen™'), item(8, 'Yetişkin', { content_descriptorids: [3] })] } },
    token: { access_token: 'x' },
    'v4/games': [{ id: 5, name: 'Telefon Oyunu', cover: { image_id: 'co1' }, genres: [15, 11, 12], external_games: [{ external_game_source: 15, uid: 'com.ornek.oyun' }] }],
    external_games: [{ uid: '9', game: 90 }],
    game_time_to_beats: [{ game_id: 90, normally: 36000 * 2 }],
    ...over,
  };
  const ask = async (url) => {
    seen.push(String(url));
    const name = Object.keys(answers).find((k) => String(url).includes(k));
    const a = answers[name];
    if (a instanceof Error) throw a;
    return a;
  };
  return { ask, seen };
}
const env = { STEAM_API_KEY: 'anahtar', STEAM_PROFIL: 'https://steamcommunity.com/id/ornek/', HOBI_KODU: 'kod', TWITCH_CLIENT_ID: 'a', TWITCH_CLIENT_SECRET: 'b' };

test('anahtar yoksa hiçbir yere sorulmaz', async () => {
  const { ask, seen } = fake();
  const r = await collect({ env: {}, old: {}, ask });
  assert.deepEqual(seen, []);
  assert.equal(r.steam, null);
  assert.deepEqual([r.status.steam, r.status.catalog], ['none', 'none']);
});

test('kitaplık yalnızca kodla açılır, düz yazıda görünmez', async () => {
  const r = await collect({ env, old: {}, ask: fake().ask, now: 1000, pages: 1 });
  assert.equal(r.status.steam, 'ok');
  assert.ok(!JSON.stringify(r).includes('Gizli Oyun'));
  assert.ok(!JSON.stringify(r).includes(ID));
  const mine = await open(r.steam, 'kod');
  assert.deepEqual(mine.games, [[7, 'Gizli Oyun', 2.1, 1700000000, 0.5]]);
  assert.equal(mine.info[0][3], 'Aksiyon, RYO');
  assert.equal(await open(r.steam, 'başka'), null);
});

test('katalog çok bilinenden başlar, yetişkin içeriği almaz, süreleri ekler', async () => {
  const r = await collect({ env, old: {}, ask: fake().ask, pages: 1 });
  assert.deepEqual(r.games.steam.map((g) => g[1]), ['Çok bilinen', 'Az bilinen']);
  assert.deepEqual(r.games.steam[0].slice(4), [0, 'abc/library_hero.jpg?t=5', 0]);
  assert.deepEqual(r.games.lengths, { 9: 20 });
  assert.deepEqual(r.games.phone[0].slice(0, 7), [5, 'Telefon Oyunu', '', 'Strateji, RYO', 'co1', '', 'com.ornek.oyun']);
});

test('sorun olunca eski veri kalır ve nedeni yazılır', async () => {
  const old = { games: { at: 1, steam: [[3, 'Eski']], phone: [[4, 'Eski']], lengths: { 3: 9 }, phoneAt: 1 }, steam: { at: 1, iv: 'a', data: 'b' } };
  const r = await collect({ env, old, ask: fake({ GetTagList: new Refused(403), token: new Error('bağlantı kurulamadı') }).ask });
  assert.deepEqual([r.status.steam, r.status.catalog], ['key', 'error']);
  assert.deepEqual([r.games.steam, r.games.phone, r.steam], [old.games.steam, old.games.phone, old.steam]);
  const state = async (e, o) => (await collect({ env: { ...env, ...e }, old, ask: fake(o).ask, pages: 1 })).status.steam;
  assert.equal(await state({ HOBI_KODU: '' }), 'code');
  assert.equal(await state({}, { ResolveVanityURL: { response: { success: 42 } } }), 'profile');
  assert.equal(await state({}, { GetOwnedGames: { response: {} } }), 'empty');
});

test('arama listesi günde bir, saatler her seferinde yenilenir', async () => {
  const f = fake();
  const old = { games: { at: 1000, steam: [[3, 'Dünkü']], phone: [[4, 'Dünkü']], lengths: {}, phoneAt: 1000 } };
  const r = await collect({ env, old, ask: f.ask, now: 2000 });
  assert.equal(r.games.steam[0][1], 'Dünkü');
  assert.ok(f.seen.some((u) => u.includes('GetOwnedGames')) && !f.seen.some((u) => u.includes('Query')));
});

test('profil bağlantısının her biçimi tanınır', async () => {
  const { ask } = fake();
  for (const p of [ID, `https://steamcommunity.com/profiles/${ID}/`, 'https://steamcommunity.com/id/ornek', 'ornek']) assert.equal(await steamIdOf(p, 'k', ask), ID);
  assert.equal(await steamIdOf('https://ornek.com/', 'k', ask), null);
});

test('eksik bilgili kayıtlar da satıra çevrilir', () => {
  assert.deepEqual(storeRow({ appid: 1, name: 'X' }, new Map()), [1, 'X', '', '', '', '', 0]);
  assert.deepEqual(phoneRow({ id: 1, name: 'X', cover: { image_id: 'c' } }), [1, 'X', '', '', 'c', '', '', []]);
});

const rss = (...items) => `<rss><channel><title>Site</title>${items.join('')}</channel></rss>`;
const entry = (title, link, date, rest = '') => `<item> <title>${title}</title> <link>${link}</link> <pubDate>${date}</pubDate> ${rest} </item>`;

test('haber akışı okunur: CDATA, özet, görsel ve harf kodları', () => {
  const [a, b] = parseFeed(rss(
    entry('Assassin&#8217;s Creed &amp; Hades', '<![CDATA[https://x.com/a?b=1&c=2]]>', 'Mon, 28 Dec 2026 20:00:00 +0000',
      '<category><![CDATA[Oyun Haberleri]]></category><description><![CDATA[<p>Kısa <b>özet</b>.</p> <a href="https://x.com">Yazı</a> yazısı ilk önce X üzerinde ortaya çıktı.]]></description><content:encoded><![CDATA[<p>Uzun</p><img width="9" src="https://x.com/i.jpg">]]></content:encoded>'),
    entry('İkinci', 'https://x.com/b', 'bozuk tarih', '<description>&lt;img src=&quot;a&quot;&gt;Düz özet</description><enclosure url="https://x.com/e.png" length="0" type="image/png" />')));
  assert.deepEqual(a, { title: 'Assassin’s Creed & Hades', link: 'https://x.com/a?b=1&c=2', at: Date.parse('2026-12-28T20:00:00Z'), summary: 'Kısa özet.', image: 'https://x.com/i.jpg', categories: ['Oyun Haberleri'] });
  assert.deepEqual([b.at, b.summary, b.image], [0, 'Düz özet', 'https://x.com/e.png']);
});

test('haberler birleşir, eskiyen ve oyunla ilgisiz olan atılır, okunamayan sitenin eskileri kalır', async () => {
  const now = Date.parse('2026-12-28T22:00:00Z');
  const M = 'https://www.merlininkazani.com/';
  const ask = async (url) => {
    if (url.includes('merlin')) return rss(entry('Yeni oyun', `${M}yeni`, 'Mon, 28 Dec 2026 20:00:00 GMT', '<category>Oyun Haber</category>'),
      entry('Dizi', `${M}dizi`, 'Mon, 28 Dec 2026 20:00:00 GMT', '<category>Sinema/TV</category>'), entry('Başka site', 'https://kotu.example/x', 'Mon, 28 Dec 2026 20:00:00 GMT', '<category>Oyun Haber</category>'));
    if (url.includes('gamerpower')) return [
      { type: 'Game', status: 'Active', title: 'Calico (Mobile) Giveaway', worth: '$11.99', platforms: 'Epic Games Store, Android, iOS', end_date: '2026-12-31 23:59:00', image: 'https://www.gamerpower.com/a.jpg', open_giveaway_url: 'https://www.gamerpower.com/open/calico' },
      { type: 'Game', status: 'Active', title: 'Dwarven Realms (Steam) Key Giveaway', worth: 'N/A', platforms: 'PC, Steam', end_date: 'N/A', image: '', open_giveaway_url: 'https://www.gamerpower.com/open/d' },
      { type: 'Game', status: 'Active', title: 'Bitti (Steam) Giveaway', worth: '$5', platforms: 'PC, Steam', end_date: '2026-12-27 23:59:00', image: '', open_giveaway_url: 'https://www.gamerpower.com/open/b' },
      { type: 'Game', status: 'Active', title: 'Küçük (Itch.io) Giveaway', worth: '$5', platforms: 'PC, Itch.io', end_date: 'N/A', image: '', open_giveaway_url: 'https://www.gamerpower.com/open/k' }];
    throw new Error('yanıt gelmedi');
  };
  const old = { at: 1, news: [['Dünkü', 'https://www.atarita.com/dun/', 'Atarita', now - 864e5, '', ''], ['Eski', 'https://www.atarita.com/eski/', 'Atarita', now - 11 * 864e5, '', '']], free: [], freeAt: 0 };
  const r = await collectNews({ old, ask, now });
  assert.deepEqual(r.news.map((n) => n[0]), ['Yeni oyun', 'Dünkü']);
  assert.deepEqual(r.free.map((f) => [f[0], f[3], f[5]]), [['Calico', 11.99, 'telefon'], ['Dwarven Realms', 0, 'steam']]);
  assert.equal(r.at, now);
});

test('kendi oyunlarının duyuruları şifreli kutuda durur, okunamayanın eskisi kalır', async () => {
  const now = Date.parse('2026-12-28T22:00:00Z');
  const feed = rss(entry('Gizli Oyun Güncellemesi', 'https://store.steampowered.com/news/app/7/view/1', 'Mon, 28 Dec 2026 20:00:00 +0000'), entry('Çok eski', 'https://store.steampowered.com/news/app/7/view/2', 'Mon, 28 Sep 2026 20:00:00 +0000'));
  const one = await collect({ env, old: {}, ask: fake({ 'feeds/news': feed }).ask, now, pages: 1 });
  assert.ok(!JSON.stringify(one).includes('Güncellemesi'));
  const news = [[7, 'Gizli Oyun Güncellemesi', 'https://store.steampowered.com/news/app/7/view/1', Date.parse('2026-12-28T20:00:00Z'), '']];
  assert.deepEqual((await open(one.steam, 'kod')).news, news);
  const two = await collect({ env, old: one, ask: fake({ 'feeds/news': new Error('yanıt gelmedi') }).ask, now, pages: 1 });
  assert.deepEqual([two.status.steam, (await open(two.steam, 'kod')).news], ['ok', news]);
});
