import test from 'node:test';
import assert from 'node:assert/strict';
import { collect } from '../games/collect.js';
import { Refused } from '../games/ask.js';
import { phoneRow } from '../games/igdb.js';
import { steamIdOf, storeRow } from '../games/steam.js';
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
