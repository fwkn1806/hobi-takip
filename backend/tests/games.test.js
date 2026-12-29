import test from 'node:test';
import assert from 'node:assert/strict';
import { collect } from '../games/collect.js';
import { Refused } from '../games/ask.js';
import { steamIdOf, storeRow } from '../games/steam.js';
import { collectNews, parseFeed } from '../games/news.js';
import { addPlay } from '../games/play-log.js';
import { collectFeats } from '../games/achievements.js';
import { liveLog } from '../games/keep-log.js';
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
    GetPlayerAchievements: { playerstats: { success: true, achievements: [{ apiname: 'a', achieved: 1, unlocktime: 50 }, { apiname: 'b', achieved: 0, unlocktime: 0 }, { apiname: 'c', achieved: 1, unlocktime: 90 }] } },
    GetGameAchievements: { response: { achievements: [['a', 40], ['b', 1], ['c', 2.5]].map(([n, p]) => ({ internal_name: n, localized_name: `Başarım ${n}`, icon: `${n}.jpg`, player_percent_unlocked: String(p) })) } },
    GetPlayerSummaries: { response: { players: [{ personaname: 'Oyuncu', avatarfull: 'https://avatars.steamstatic.com/ab12_full.jpg', timecreated: 1400000000 }] } },
    GetSteamLevel: { response: { player_level: 24 } },
    Query: { response: { store_items: [item(1, 'Az bilinen'), item(9, 'Çok bilinen™'), item(8, 'Yetişkin', { content_descriptorids: [3] })] } },
    token: { access_token: 'x' },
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

test('başarımlar en nadirden başlar, oyuncu bilgisi gelir ve ikisi de şifreli durur', async () => {
  const r = await collect({ env, old: {}, ask: fake().ask, now: 1000, pages: 1 });
  assert.ok(!/Başarım a|Oyuncu/.test(JSON.stringify(r)));
  const mine = await open(r.steam, 'kod');
  assert.deepEqual(mine.feats, [[7, 2.1, 1000, 2, 3, [['Başarım c', 'c.jpg', 2.5, 90], ['Başarım a', 'a.jpg', 40, 50]]]]);
  assert.deepEqual(mine.player, { name: 'Oyuncu', avatar: 'https://avatars.steamstatic.com/ab12_full.jpg', since: 1400000000, level: 24 });
  assert.equal(mine.featsState, 'ok');
});

test('başarımlara yalnızca oyun ilerleyince yeniden bakılır', async () => {
  const games = [[7, 'Bir', 5, 200, 0], [8, 'İki', 3, 100, 0], [9, 'Hiç', 0, 0, 0]];
  const opts = (f, more) => ({ steamid: ID, key: 'k', ask: f.ask, now: 5000, ...more });
  const old = [[7, 5, 4000, 1, 3, []], [8, 2, 4000, 1, 3, []]];
  const f = fake();
  const next = await collectFeats(games, old, opts(f));
  assert.deepEqual(next.list.map((r) => [r[0], r[3]]), [[7, 1], [8, 2]]);
  assert.deepEqual(f.seen.map((u) => new URL(u).searchParams.get('appid')), ['8', '8']);
  // Süre bitince, gizli profilde ya da aksaklıkta eldekiler kalır.
  assert.deepEqual((await collectFeats(games, old, opts(fake(), { late: () => true }))).list, old);
  const closed = await collectFeats(games, old, opts(fake({ GetPlayerAchievements: new Refused(403) })));
  assert.deepEqual([closed.state, closed.list], ['private', old]);
  // Tek bir oyunun okunamaması ötekileri düşürmez, okunamayanın eskisi kalır.
  const g = fake();
  const some = await collectFeats(games, [[8, 2, 4000, 1, 3, []]], opts({ ask: (u) => (u.includes('GetPlayerAchievements') && u.includes('appid=8') ? Promise.reject(new Error('HTTP 500')) : g.ask(u)) }));
  assert.deepEqual([some.state, some.trouble, some.list.map((r) => [r[0], r[3]])], ['ok', ['HTTP 500'], [[7, 2], [8, 1]]]);
  // Steam'in sürekli 500 verdiği oyunda açılan başarımlar öteki yoldan gelir.
  const top = { response: { games: [{ appid: 8, total_achievements: 5, achievements: [{ name: 'Kolay', icon: 'k.jpg', player_percent_unlocked: '80' }, { name: 'Zor', icon: 'z.jpg', player_percent_unlocked: '1.5' }] }] } };
  const lost = Object.assign(new Error('HTTP 500'), { status: 500 });
  const other = await collectFeats([games[1]], [], opts({ ask: async (u) => { if (u.includes('GetPlayerAchievements')) throw lost; return top; } }));
  assert.deepEqual([other.trouble, other.list], [[], [[8, 3, 5000, 2, 5, [['Zor', 'z.jpg', 1.5, 0], ['Kolay', 'k.jpg', 80, 0]]]]]);
  const down = await collectFeats(games, old, opts(fake({ GetPlayerAchievements: new Error('HTTP 503') })));
  assert.deepEqual([down.state, down.list], ['ok', old]);
  assert.equal((await collectFeats(games, [], opts(fake({ GetPlayerAchievements: new Error('HTTP 503') })))).state, 'error');
  // Başarımı olmayan oyun hata sayılmaz ve her seferinde yeniden sorulmaz.
  const none = await collectFeats(games, [], opts(fake({ GetPlayerAchievements: new Refused(400) })));
  assert.deepEqual([none.state, none.list[0]], ['ok', [7, 5, 5000, 0, 0, []]]);
});

test('katalog çok bilinenden başlar, yetişkin içeriği almaz, süreleri ekler', async () => {
  const r = await collect({ env, old: {}, ask: fake().ask, pages: 1 });
  assert.deepEqual(r.games.steam.map((g) => g[1]), ['Çok bilinen', 'Az bilinen']);
  assert.deepEqual(r.games.steam[0].slice(4), [0, 'abc/library_hero.jpg?t=5', 0]);
  assert.deepEqual(r.games.lengths, { 9: 20 });
  assert.equal(r.games.phone, undefined);
});

test('sorun olunca eski veri kalır ve nedeni yazılır', async () => {
  const old = { games: { at: 1, steam: [[3, 'Eski']], phone: [[4, 'Eski']], lengths: { 3: 9 }, lengthsAt: 1 }, steam: { at: 1, iv: 'a', data: 'b' } };
  const r = await collect({ env, old, ask: fake({ GetTagList: new Refused(403), token: new Error('bağlantı kurulamadı') }).ask });
  assert.deepEqual([r.status.steam, r.status.catalog], ['key', 'error']);
  assert.deepEqual([r.games.steam, r.games.lengths, r.steam], [old.games.steam, old.games.lengths, old.steam]);
  const state = async (e, o) => (await collect({ env: { ...env, ...e }, old, ask: fake(o).ask, pages: 1 })).status.steam;
  assert.equal(await state({ HOBI_KODU: '' }), 'code');
  assert.equal(await state({}, { ResolveVanityURL: { response: { success: 42 } } }), 'profile');
  assert.equal(await state({}, { GetOwnedGames: { response: {} } }), 'empty');
});

test('arama listesi günde bir, saatler her seferinde yenilenir', async () => {
  const f = fake();
  const old = { games: { at: 1000, steam: [[3, 'Dünkü']], lengths: {}, lengthsAt: 1000 } };
  const r = await collect({ env, old, ask: f.ask, now: 2000 });
  assert.equal(r.games.steam[0][1], 'Dünkü');
  assert.ok(f.seen.some((u) => u.includes('GetOwnedGames')) && !f.seen.some((u) => u.includes('Query') || u.includes('game_time')));
});

test('profil bağlantısının her biçimi tanınır', async () => {
  const { ask } = fake();
  for (const p of [ID, `https://steamcommunity.com/profiles/${ID}/`, 'https://steamcommunity.com/id/ornek', 'ornek']) assert.equal(await steamIdOf(p, 'k', ask), ID);
  assert.equal(await steamIdOf('https://ornek.com/', 'k', ask), null);
});

test('eksik bilgili kayıtlar da satıra çevrilir', () => {
  assert.deepEqual(storeRow({ appid: 1, name: 'X' }, new Map()), [1, 'X', '', '', '', '', 0]);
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
      { type: 'Game', status: 'Active', title: 'Calico (Mobile) Giveaway', worth: '$11.99', platforms: 'Epic Games Store, Android', end_date: '2026-12-31 23:59:00', image: 'https://www.gamerpower.com/a.jpg', open_giveaway_url: 'https://www.gamerpower.com/open/calico' },
      { type: 'Game', status: 'Active', title: 'Dwarven Realms (Steam) Key Giveaway', worth: 'N/A', platforms: 'PC, Steam', end_date: 'N/A', image: '', open_giveaway_url: 'https://www.gamerpower.com/open/d' },
      { type: 'Game', status: 'Active', title: 'Bitti (Steam) Giveaway', worth: '$5', platforms: 'PC, Steam', end_date: '2026-12-27 23:59:00', image: '', open_giveaway_url: 'https://www.gamerpower.com/open/b' },
      { type: 'Game', status: 'Active', title: 'Yalnızca telefon (Android) Giveaway', worth: '$5', platforms: 'Android, iOS', end_date: 'N/A', image: '', open_giveaway_url: 'https://www.gamerpower.com/open/k' }];
    throw new Error('yanıt gelmedi');
  };
  const old = { at: 1, news: [['Dünkü', 'https://www.atarita.com/dun/', 'Atarita', now - 864e5, '', ''], ['Eski', 'https://www.atarita.com/eski/', 'Atarita', now - 11 * 864e5, '', '']], free: [], freeAt: 0 };
  const r = await collectNews({ old, ask, now });
  assert.deepEqual(r.news.map((n) => n[0]), ['Yeni oyun', 'Dünkü']);
  assert.deepEqual(r.free.map((f) => [f[0], f[3], f[5]]), [['Calico', 11.99, 'epic'], ['Dwarven Realms', 0, 'steam']]);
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

const at = (text) => Date.parse(text);
const sec = (text) => at(text) / 1000;

test('günlük iki bakış arasındaki farkı oynanan güne yazar', () => {
  const start = at('2026-12-29T09:00:00Z');
  let log = addPlay(null, [[7, 'A', 100, sec('2026-12-28T20:00:00Z'), 12], [8, 'B', 5, 0, 0]], start);
  assert.deepEqual([log.from, log.days], [start, {}]);
  // 31 Aralık 23.30'da (İstanbul) oynanan saat, ertesi sabah bakılsa da o güne yazılır.
  log = addPlay(log, [[7, 'A', 102.3, sec('2026-12-31T20:30:00Z'), 14], [8, 'B', 5, 0, 0]], at('2027-01-01T06:00:00Z'));
  assert.deepEqual(log.days, { '2026-12-31': { 7: 2.3 } });
  // İstanbul'da gece yarısı geçtiyse yeni gündür; aynı günün saatleri toplanır.
  log = addPlay(log, [[7, 'A', 103.4, sec('2027-01-01T21:30:00Z'), 14]], at('2027-01-01T22:00:00Z'));
  log = addPlay(log, [[7, 'A', 103.6, sec('2027-01-01T23:00:00Z'), 14]], at('2027-01-02T00:00:00Z'));
  assert.deepEqual(log.days['2027-01-02'], { 7: 1.3 });
  assert.equal(log.names[7], 'A');
});

test('günlük eksik ya da yeni gelen saatleri iki kez saymaz', () => {
  let log = addPlay(null, [[7, 'A', 100, 0, 0]], 1000);
  // Steam bir an sıfır verdi, sonra düzeldi; oyun bir bakışta listede yoktu.
  for (const games of [[[7, 'A', 0, 0, 0]], [], [[7, 'A', 100, 0, 0]]]) log = addPlay(log, games, 2000);
  assert.deepEqual(log.days, {});
  // Gizliyken 300 saat oynanmış bir oyun görünür olursa yalnızca son günlerdeki saatleri sayılır.
  log = addPlay(log, [[9, 'C', 300, 0, 1.5]], 3000);
  assert.deepEqual(Object.values(log.days), [{ 9: 1.5 }]);
});

test('günlük şifreli birikir, kod uymazsa dokunulmaz', async () => {
  const game = (minutes) => ({ GetOwnedGames: { response: { games: [{ appid: 7, name: 'Gizli Oyun', playtime_forever: minutes, playtime_2weeks: 30, rtime_last_played: 0 }] } } });
  const one = await collect({ env, old: {}, ask: fake(game(60)).ask, now: 1000, pages: 1 });
  assert.equal(one.status.counting, true);
  assert.equal((await open(one.steam, 'kod')).countedFrom, 1000);
  const two = await collect({ env, old: one, ask: fake(game(180)).ask, now: 2000, pages: 1 });
  assert.ok(!JSON.stringify(two.log).includes('Gizli'));
  const diary = await open(two.log, 'kod');
  assert.deepEqual([diary.from, Object.values(diary.days)], [1000, [{ 7: 2 }]]);
  const wrong = await collect({ env: { ...env, HOBI_KODU: 'yanlış' }, old: two, ask: fake(game(240)).ask, now: 3000, pages: 1 });
  assert.equal(wrong.log, two.log);
  const down = await collect({ env, old: two, ask: fake({ GetTagList: new Refused(403) }).ask });
  assert.deepEqual([down.log, down.status.counting], [two.log, true]);
});

test('canlı günlük alınamazsa yayın durur, ilk yayında durmaz', async () => {
  const reply = (status, body) => ({ ok: status === 200, status, json: async () => body });
  const site = (...answers) => async (name) => { const a = name === 'connections.json' ? answers.at(-1) : answers.length > 2 ? answers.shift() : answers[0]; if (a instanceof Error) throw a; return a; };
  const none = async () => {};
  const box = { iv: 'a', data: 'b' };
  assert.deepEqual(await liveLog(site(reply(503), new Error('kesildi'), reply(200, box), null), none), box);
  assert.equal(await liveLog(site(reply(404), reply(404)), none), null);
  assert.equal(await liveLog(site(reply(404), reply(200, { steam: 'ok' })), none), null);
  await assert.rejects(liveLog(site(reply(404), reply(200, { counting: true })), none), /durduruldu/);
  await assert.rejects(liveLog(site(reply(500), reply(200, {})), none), /durduruldu/);
  await assert.rejects(liveLog(site(reply(200, {}), reply(200, {})), none), /bozuk/);
});
