import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { normalizeItem } from '../src/model.js';
import { ownStories } from '../src/games-news.js';
import { fillOf, gameTags, isEndless, levelOf, matchApps, mentions, metalOf, platformOf, playApps, searchGames, steamLink, syncHours } from '../src/games-model.js';
import { accountCode, steamCover } from '../src/games-data.js';
import { open, seal } from '../src/lock.js';
import { readJsonFiles, readZip } from '../src/zip.js';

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

const app = (title, documentType = 'Android Apps') => ({ doc: { documentType, title } });
const installs = [{ install: { ...app('Clash Royale'), firstInstallationTime: '2024-03-03T10:00:00Z' } }, { install: { ...app('WhatsApp'), firstInstallationTime: '2025-01-01T00:00:00Z' } }];
const libraryFile = [{ libraryDoc: { ...app('Clash Royale'), acquisitionTime: '2020-01-01T00:00:00Z' } }, { libraryDoc: app('Bir Film', 'Movies') }, { libraryDoc: app('Genshin Impact - Yeni Bölge') }];

test('Play Store dosyasından uygulamalar okunur, film ve kitaplar atlanır', () => {
  assert.deepEqual(playApps([installs, libraryFile]).map((a) => a.title), ['WhatsApp', 'Clash Royale', 'Genshin Impact - Yeni Bölge']);
  assert.deepEqual(playApps([null, 5, { a: [] }]), []);
});

test('uygulamalar bilinen telefon oyunlarıyla eşleşir', () => {
  const phone = [{ title: 'Clash Royale', source: 'igdb:1' }, { title: 'Yuanshen', names: ['Genshin Impact'], source: 'igdb:2' }];
  const { games, others } = matchApps(playApps([installs, libraryFile]), phone);
  assert.deepEqual(games.map((g) => g.source), ['igdb:1', 'igdb:2']);
  assert.deepEqual(others.map((a) => a.title), ['WhatsApp']);
});

/** Testler için küçük zip yazar. */
function zip(files) {
  const [local, dir] = [[], []];
  let offset = 0;
  for (const [name, text, method] of files) {
    const [n, raw] = [Buffer.from(name), Buffer.from(text)];
    const data = method ? deflateRawSync(raw) : raw;
    const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(n.length, 26);
    const entry = Buffer.alloc(46); entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(method, 10); entry.writeUInt32LE(data.length, 20); entry.writeUInt16LE(n.length, 28); entry.writeUInt32LE(offset, 42);
    local.push(head, n, data); dir.push(entry, n); offset += 30 + n.length + data.length;
  }
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...local, ...dir, end]));
}

test('zip ve düz json dosyaları okunur, bozuk olan atlanır', async () => {
  const box = zip([['Takeout/Yüklemeler.json', JSON.stringify(installs), 8], ['a/oku.html', '<p>', 8], ['b.json', '[1]', 0], ['bozuk.json', '{', 0]]);
  assert.equal((await readZip(box.buffer)).length, 3);
  assert.equal(await readZip(new TextEncoder().encode('[]').buffer), null);
  const files = await readJsonFiles([new Blob([box]), new Blob(['{"x":1}'])]);
  assert.deepEqual(files, [installs, [1], { x: 1 }]);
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
