import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeItem } from '../src/model.js';
import { ownStories } from '../src/games-news.js';
import { fillOf, gameTags, isEndless, levelOf, mentions, metalOf, platformOf, searchGames, steamLink, syncHours } from '../src/games-model.js';
import { accountCode, steamCover } from '../src/games-data.js';
import { open, seal } from '../src/lock.js';

const game = (o) => normalizeItem({ type: 'oyun', title: 'Oyun', status: 'active', ...o });

test('kart oynadıkça renklenir ama bitmeden dolmaz', () => {
  assert.deepEqual(fillOf(game({ progress: 38, total: 60 })), { percent: 63, label: '%63' });
  assert.equal(fillOf(game({ progress: 90, total: 60 })).percent, 99);
  assert.equal(fillOf(game({ progress: 3, total: 60, status: 'done' })).percent, 100);
  assert.deepEqual(fillOf(game({})), { percent: 0, label: null });
  // Süresi bilinmeyen oyunda yüzde uydurulmaz.
  assert.deepEqual(fillOf(game({ progress: 20 })), { percent: 50, label: null });
});

test('sonu olmayan oyun 100 saatte bir seviye atlar', () => {
  const at = (progress) => game({ progress, tags: gameTags({ platform: 'telefon', endless: true }) });
  assert.ok(isEndless(at(1)));
  assert.equal(platformOf(at(1)), 'telefon');
  assert.deepEqual([0, 99.5, 100, 300, 600].map((n) => levelOf(at(n))), [1, 1, 2, 4, 7]);
  assert.deepEqual([1, 2, 4, 7].map(metalOf), ['', 'bronze', 'silver', 'gold']);
  assert.equal(fillOf(at(300)).label, 'Seviye 4');
});

test('Steam saatleri yalnızca ileri gider', () => {
  const items = [game({ id: 'a', source: 'steam:10', progress: 5 }), game({ id: 'b', source: 'steam:20', progress: 50 }), game({ id: 'c', progress: 1 }), game({ id: 'd', source: 'igdb:10', progress: 1 })];
  const next = syncHours(items, new Map([[10, 7.5], [20, 12]]));
  assert.deepEqual(next.map((i) => [i.id, i.progress]), [['a', 7.5]]);
  assert.deepEqual(syncHours(next, new Map([[10, 7.5]])), []);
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
