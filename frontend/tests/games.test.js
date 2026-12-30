import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeItem } from '../src/model.js';
import { ownStories } from '../src/games-news.js';
import { fillTable, gameTags, isEndless, levelOf, libraryParts, mentions, nextTier, platformOf, playerStats, readShelf, readTable, searchGames, steamLink, storyOf, syncHours, writeShelf, writeTable } from '../src/games-model.js';
import { accountCode, steamCover } from '../src/games-data.js';
import { open, seal } from '../src/lock.js';

const game = (o) => normalizeItem({ type: 'oyun', title: 'Oyun', status: 'active', scores: [], ...o });

test('kart saatle seviye atlar', () => {
  assert.deepEqual([0, 4.9, 5, 20, 50, 100, 250, 500, 4000].map(levelOf), [0, 0, 1, 2, 3, 4, 5, 6, 6]);
  assert.deepEqual(nextTier(35), { name: 'Altın', left: 15, percent: 50 });
  assert.equal(nextTier(500), null);
});

test('hikâyenin ne kadarı bitti, bilinmiyorsa uydurulmaz', () => {
  assert.equal(storyOf(game({ progress: 38, total: 60 })), 63);
  assert.equal(storyOf(game({ progress: 90, total: 60 })), 99);
  assert.equal(storyOf(game({ progress: 20 })), null);
  assert.equal(storyOf(game({ progress: 3, total: 60, status: 'done' })), null);
  const endless = game({ progress: 3, total: 60, tags: gameTags({ platform: 'telefon', endless: true }) });
  assert.ok(isEndless(endless));
  assert.equal(platformOf(endless), 'telefon');
  assert.equal(storyOf(endless), null);
});

test('vitrin seçilmediyse en çok oynananları gösterir, seçilince kartlarda saklanır', () => {
  const items = [3, 90, 0, 40, 12, 7, 200].map((progress, i) => game({ id: `k${i}`, title: `Oyun ${i}`, progress, tags: ['steam'] }));
  const auto = readShelf(items);
  assert.deepEqual([auto.cards.map((c) => c.id), auto.title, auto.light, auto.scene, auto.chosen], [['k6', 'k1', 'k3', 'k4', 'k5'], 'Vitrinim', 'kor', true, false]);

  const put = (list, next) => { const changed = new Map(writeShelf(list, next).map((i) => [i.id, normalizeItem(i)])); return list.map((i) => changed.get(i.id) ?? i); };
  const saved = put(items, { cards: [items[2], items[6]], light: 'zehir', scene: false, title: 'En; uzun vitrin adı buraya sığmaz' });
  const shelf = readShelf(saved);
  assert.deepEqual([shelf.cards.map((c) => c.id), shelf.light, shelf.scene, shelf.title, shelf.chosen], [['k2', 'k6'], 'zehir', false, 'En, uzun vitrin adı bu', true]);
  assert.ok(saved[2].tags.includes('steam'));
  assert.deepEqual(writeShelf(saved, shelf), []); // Değişmeyen vitrin yeniden yazılmaz.
  // Kartı düzenlemek vitrindeki yerini bozmaz, vitrini boşaltmak etiketleri siler.
  assert.ok(gameTags({ platform: 'steam', endless: true, tags: saved[2].tags }).some((t) => t.startsWith('vitrin:1;')));
  assert.equal(readShelf(put(saved, { ...shelf, cards: [] })).chosen, false);
});

test('masaya seçilen oyunlar yerinde durur, boş yerlere sıradakiler gelir', () => {
  const items = [0, 1, 2, 3, 4].map((i) => game({ id: `k${i}`, title: `Oyun ${i}`, tags: ['steam', 'vitrin:1;kor;1;Vitrinim'] }));
  const ids = (cards) => cards.map((c) => c?.id ?? null);
  const put = (list, cards) => { const changed = new Map(writeTable(list, cards).map((i) => [i.id, normalizeItem(i)])); return list.map((i) => changed.get(i.id) ?? i); };
  assert.deepEqual(ids(fillTable(readTable(items), items)), ['k1', 'k0', 'k2']); // Seçim yoksa ortada ilk oyun.
  const saved = put(items, [null, items[3], items[0]]);
  assert.deepEqual(ids(readTable(saved)), [null, 'k3', 'k0']);
  assert.deepEqual(ids(fillTable(readTable(saved), saved)), ['k1', 'k3', 'k0']); // Masadaki oyun ikinci kez gelmez.
  assert.deepEqual(writeTable(saved, readTable(saved)), []); // Değişmeyen masa yeniden yazılmaz.
  // Yer değiştirmek eski yeri siler; kartı düzenlemek masadaki ve vitrindeki yerini bozmaz.
  const moved = put(saved, [saved[3], null, null]);
  assert.deepEqual([ids(readTable(moved)), moved[3].tags.filter((t) => t.startsWith('masa:'))], [['k3', null, null], ['masa:0']]);
  assert.deepEqual(gameTags({ platform: 'steam', tags: moved[3].tags }), ['steam', 'vitrin:1;kor;1;Vitrinim', 'masa:0']);
  assert.deepEqual(ids(fillTable(readTable(put(moved, [null, null, null])), [items[4]])), [null, 'k4', null]);
});

test('oyuncu sayıları kitaplıkla kartları iki kez saymaz', () => {
  const items = [game({ source: 'steam:7', progress: 60, rating: 9, status: 'done' }), game({ title: 'Telefon oyunu', progress: 30, rating: 6, genre: 'Bulmaca' })];
  const feat = (name, percent) => ({ name, icon: '', percent, at: 1 });
  const library = {
    games: [{ title: 'Hades', source: 'steam:7', cover: '', genre: 'Aksiyon, Roguelike', hours: 62, recent: 4 }, { title: 'Hiç açılmadı', source: 'steam:8', cover: '', genre: 'Yarış', hours: 0, recent: 0 }],
    feats: new Map([[7, { done: 3, total: 3, best: [feat('a', 5), feat('b', 1), feat('c', 2)] }], [8, { done: 0, total: 9, best: [] }]]),
  };
  const s = playerStats(items, library);
  assert.deepEqual([s.hours, s.played, s.games.length, s.recent, s.feats, s.perfect, s.finished, s.rating], [92, 2, 3, 4, 3, 1, 1, 7.5]);
  assert.deepEqual(s.genres, [['Aksiyon', 62], ['Bulmaca', 30]]);
  assert.deepEqual(s.tiers, [0, 0, 1, 1, 0, 0, 0]);
  assert.deepEqual(s.rarest.map((f) => [f.name, f.game]), [['b', 'Hades'], ['c', 'Hades']]);
  assert.deepEqual(playerStats([], null).games, []);
});

test('Steam saatleri yalnızca ileri gider', () => {
  const items = [game({ id: 'a', source: 'steam:10', progress: 5 }), game({ id: 'b', source: 'steam:20', progress: 50 }), game({ id: 'c', progress: 1 }), game({ id: 'd', source: 'igdb:10', progress: 1 })];
  const next = syncHours(items, new Map([[10, 7.5], [20, 12]]));
  assert.deepEqual(next.map((i) => [i.id, i.progress]), [['a', 7.5]]);
  assert.deepEqual(syncHours(next, new Map([[10, 7.5]])), []);
});

test('hiç oynanmayan oyunlar kitaplıkta ayrı durur', () => {
  const games = [{ title: 'Hades', hours: 40, playedAt: 9 }, { title: 'Zed', hours: 0, playedAt: 0 }, { title: 'Çok eski', hours: 12, playedAt: 0 }, { title: 'Braid', hours: 0, playedAt: 0 }, { title: 'Bir bakış', hours: 0, playedAt: 5 }];
  const { played, unplayed, all } = libraryParts(games);
  assert.deepEqual([played, unplayed, all].map((l) => l.map((g) => g.title)), [['Hades', 'Çok eski', 'Bir bakış'], ['Braid', 'Zed'], ['Bir bakış', 'Braid', 'Çok eski', 'Hades', 'Zed']]);
});

test('Steam mağaza adresinden numara çıkar', () => {
  assert.equal(steamLink('https://store.steampowered.com/app/1145360/Hades/'), 1145360);
  assert.equal(steamLink(' 730 '), 730);
  assert.equal(steamLink('https://ornek.com/app/5'), null);
  assert.equal(steamLink('Hades'), null);
  assert.ok(normalizeItem({ type: 'oyun', title: 'x', cover: steamCover(730), source: 'steam:730' }).cover);
  assert.equal(steamCover(5, ''), '');
});

test('arama adın başını öne alır, diğer adlara da bakar', () => {
  const list = [{ title: 'Far Cry 3' }, { title: 'Cry of Fear' }, { title: 'PUBG MOBILE', names: ['CrySquad'] }, { title: 'İnci' }];
  assert.deepEqual(searchGames(list, 'cry').map((g) => g.title), ['Cry of Fear', 'Far Cry 3', 'PUBG MOBILE']);
  assert.equal(searchGames(list, 'inci').length, 1);
  assert.deepEqual(searchGames(list, '  '), []);
});

test('kilit yalnızca doğru kodla açılır', async () => {
  const code = await accountCode('hesap-1');
  assert.match(code, /^[a-z2-9]{5}(-[a-z2-9]{5}){3}$/);
  assert.equal(code, await accountCode('hesap-1'));
  const box = await seal({ games: ['ığüş'] }, code);
  assert.deepEqual(await open(box, ` ${code}\n`), { games: ['ığüş'] });
  assert.equal(await open(box, await accountCode('hesap-2')), null);
  assert.equal(await open({}, code), null);
});

test('haber başlığında oyunun adı tam olarak aranır', () => {
  assert.ok(mentions('PUBG Mobile güncellemesi geldi', 'PUBG MOBILE'));
  assert.ok(mentions("Clash Royale'e yeni kart geliyor", 'Clash Royale'));
  assert.ok(mentions('Red Dead Redemption 2 rekor kırdı', 'Red Dead Redemption 2'));
  assert.ok(!mentions('Hades II konsollara geliyor', 'Hades'));
  assert.ok(!mentions('Red Dead Redemption 2 rekor kırdı', 'Red Dead Redemption'));
  assert.ok(!mentions('Oyunlar ucuzladı', 'Oyun'));
  assert.ok(!mentions('Go şampiyonu', 'Go'));
});

test('kendi haberlerinde Steam duyuruları ve kartların adı geçenler zamana göre dizilir', () => {
  const card = { id: 'x', type: 'oyun', title: 'Clash Royale', source: '', cover: '', tags: ['telefon'] };
  const library = { games: [{ source: 'steam:7', title: 'Hades', cover: 'k' }], news: [[7, 'Yama', 'https://s/1', 50, ''], [8, 'Bilinmeyen', 'https://s/2', 60, '']] };
  const press = [{ title: 'Clash Royale turnuvası', link: 'https://h/1', site: 'Atarita', at: 90, summary: '', image: '' }, { title: 'Başka haber', link: 'https://h/2', site: 'Atarita', at: 95, summary: '', image: '' }];
  assert.deepEqual(ownStories([card], library, press).map((s) => [s.game.title, s.title]), [['Clash Royale', 'Clash Royale turnuvası'], ['Hades', 'Yama']]);
  assert.deepEqual(ownStories([], null, press), []);
});
