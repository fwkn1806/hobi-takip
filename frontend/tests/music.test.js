import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeItem } from '../src/model.js';
import { bestSongs, buildGalaxy, coverUrl, monthName, playlistIdOf, playlistIdsOf, readScore, songFrom, songId, songItem, topArtists, videoIdOf, videoOf, withPlaylist, yearsOf } from '../src/music-model.js';

test('bağlantıdan şarkı ve liste numarası', () => {
  for (const link of ['https://music.youtube.com/watch?v=dQw4w9WgXcQ&si=abc', 'youtu.be/dQw4w9WgXcQ?t=3', ' https://www.youtube.com/shorts/dQw4w9WgXcQ ', 'https://m.youtube.com/watch?list=PL1&v=dQw4w9WgXcQ']) assert.equal(videoIdOf(link), 'dQw4w9WgXcQ', link);
  for (const link of ['', 'merhaba', 'https://example.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com.kotu.site/watch?v=dQw4w9WgXcQ', 'https://music.youtube.com/playlist?list=PLabcdefghijklmnop']) assert.equal(videoIdOf(link), null, link);
  assert.equal(playlistIdOf('https://music.youtube.com/playlist?list=PLabcdefghijklmnop&si=1'), 'PLabcdefghijklmnop');
  assert.equal(playlistIdOf('https://music.youtube.com/browse/x?list=VLPLabcdefghijklmnop'), 'PLabcdefghijklmnop');
  assert.equal(playlistIdOf('PLabcdefghijklmnop'), 'PLabcdefghijklmnop');
  assert.equal(playlistIdOf('https://example.com/?list=PLabcdefghijklmnop'), null);
  assert.equal(playlistIdOf('listem'), null);
});

test('video adından şarkı ve sanatçı', () => {
  const of = (title, channel) => { const s = songFrom(title, channel); return `${s.artist} / ${s.title}`; };
  assert.equal(of('Reckoner', 'Radiohead - Topic'), 'Radiohead / Reckoner');
  assert.equal(of('Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)', 'Rick Astley'), 'Rick Astley / Never Gonna Give You Up');
  assert.equal(of('505 (Live) - Arctic Monkeys', 'Arctic Monkeys'), 'Arctic Monkeys / 505 (Live)');
  assert.equal(of('Cambaz [Official Audio] | Albüm', 'morveotesiVEVO'), 'morveotesi / Cambaz');
  assert.equal(of('Alt-J (Remastered) Something', 'Kanal'), 'Kanal / Alt-J Something');
  assert.equal(of('(Official Video)', 'Kanal'), 'Kanal / (Official Video)');
});

const at = (day) => Date.parse(`${day}T12:00:00`);
const song = (id, day, creator = 'A') => ({ id, title: id, creator, createdAt: at(day), cover: '' });

test('listedeki şarkı geçerli bir kayıt olur, kendi kaydın öne geçer', () => {
  const s = normalizeItem(songItem(['a_-aaaaaaaa', 'Şarkı', 'Biri', at('2026-12-05') / 1000]));
  assert.equal(s.id, songId('a_-aaaaaaaa'));
  assert.equal(videoOf(s), 'a_-aaaaaaaa');
  assert.equal(s.cover, coverUrl('a_-aaaaaaaa'));
  assert.equal(s.finishedAt, '2026-12-05');
  const own = { ...s, rating: 5 };
  assert.deepEqual(withPlaylist([own], [s]), [own]);
  assert.equal(withPlaylist([], [s]).length, 1);
});

test('aylar yörünge olur', () => {
  const list = [song('a', '2026-12-02'), song('b', '2026-12-20'), song('c', '2026-10-01'), song('d', '2025-03-01')];
  const g = buildGalaxy(list);
  assert.deepEqual(g.months, ['2026-12', '2026-10', '2025-03']);
  assert.deepEqual(g.songs.map((s) => [s.song.id, s.ring]), [['b', 0], ['a', 0], ['c', 1], ['d', 2]]);
  assert.deepEqual(buildGalaxy(list, { period: '2025' }).months, ['2025-03']);
  assert.deepEqual(yearsOf(list), [2026, 2025]);
  assert.deepEqual(buildGalaxy([]), { months: [], songs: [], all: [], left: 0 });
  const now = at('2026-12-29');
  assert.equal(monthName('2026-12', { now }), 'Aralık');
  assert.equal(monthName('2025-03', { now }), 'Mart 2025');
  assert.equal(monthName('2025-03', { now, short: true }), 'Mart ’25');
});

test('kalabalık ay kırpılır, istenen şarkı yine görünür', () => {
  const list = [...Array.from({ length: 50 }, (_, i) => song(`k${i}`, `2026-11-${String(1 + (i % 28)).padStart(2, '0')}`)), song('x', '2026-12-01'), song('y', '2026-10-01')];
  const oldest = list.slice(0, 50).sort((a, b) => a.createdAt - b.createdAt)[0].id;
  const g = buildGalaxy(list, { planets: 20, must: oldest });
  assert.equal(g.songs.filter((s) => s.ring !== 1).length, 2);
  assert.equal(g.songs.length, 21);
  assert.equal(g.left, 31);
  assert(g.songs.some((s) => s.song.id === oldest));
  const year = Array.from({ length: 14 }, (_, i) => song(`m${i}`, `202${5 + Math.floor(i / 12)}-${String(1 + (i % 12)).padStart(2, '0')}-05`));
  assert.equal(buildGalaxy(year).months.length, 12);
});

test('en çok eklenen sanatçılar', () => {
  assert.deepEqual(topArtists([song('a', '2026-01-01', 'Şebnem Ferah'), song('b', '2026-01-01', 'şebnem ferah'), song('c', '2026-01-01', 'Altın Gün'), song('d', '2026-01-01', '')]).map((a) => [a.name, a.count]), [['Şebnem Ferah', 2], ['Altın Gün', 1]]);
});

test('birden fazla liste bağlantısı ayrılır', () => {
  const a = 'https://music.youtube.com/playlist?list=PLaaaaaaaaaaaaaaaa&si=x';
  const b = 'https://www.youtube.com/playlist?list=PLbbbbbbbbbbbbbbbb';
  const ids = ['PLaaaaaaaaaaaaaaaa', 'PLbbbbbbbbbbbbbbbb'];
  for (const text of [`${a}\n${b}`, `${a}\r\n\r\n${b}\n`, `${a}, ${b}`, `${a}${b}`, `rock: ${a} pop: ${b}`, `${a} ${b} ${a}`]) assert.deepEqual(playlistIdsOf(text), ids, text);
  assert.deepEqual(playlistIdsOf(`${a}\nhttps://example.com/x\n${b}`), [ids[0], null, ids[1]]);
  assert.deepEqual(playlistIdsOf(''), []);
});

test('puan nokta ya da virgülle yazılır, 0-10 dışı kabul edilmez', () => {
  assert.deepEqual(['5.7', '7,4', ' 10 ', '7.45', '8.', '', '0'].map(readScore), [5.7, 7.4, 10, 7.5, 8, 0, 0]);
  assert.deepEqual(['11', '10.1', '57', '-3', 'iyi', '7.4.1'].map(readScore), Array(6).fill(null));
});

test('en sevdiklerim 7 ve üstünden en yüksek 10 şarkıdır, kalabalıkta kırpılmaz', () => {
  const at = Date.UTC(2026, 10, 1);
  const songs = Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, type: 'muzik', title: `Şarkı ${i}`, creator: '', cover: '', rating: i < 14 ? 9.9 - i / 5 : i === 20 ? 6.9 : 0, createdAt: at + i * 6e4 }));
  assert.deepEqual(bestSongs(songs).map((s) => s.id), songs.slice(0, 10).map((s) => s.id));
  assert.deepEqual(bestSongs(songs.slice(14)), []);
  assert.deepEqual(bestSongs([{ ...songs[0], rating: 8, createdAt: 1 }, { ...songs[1], rating: 8, createdAt: 2 }]).map((s) => s.id), ['s1', 's0'], 'eşit puanda yeni eklenen önde');
  const { songs: drawn } = buildGalaxy(songs, { planets: 12 });
  for (const s of bestSongs(songs)) assert(drawn.some((d) => d.song.id === s.id), s.id);
});
