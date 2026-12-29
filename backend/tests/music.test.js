import test from 'node:test';
import assert from 'node:assert/strict';
import { collect } from '../music/collect.js';
import { problemOf } from '../music/youtube.js';
import { Refused } from '../games/ask.js';
import { open } from '../../frontend/src/lock.js';

const env = { YOUTUBE_API_KEY: ' anahtar ', YOUTUBE_LISTE: 'https://music.youtube.com/playlist?list=PLabcdefghijklmnop&si=x', HOBI_KODU: 'kod' };
const row = (id, title, owner, at) => ({ snippet: { title, publishedAt: at, videoOwnerChannelTitle: owner, resourceId: { videoId: id } } });

test('liste sayfa sayfa okunur ve şifreli yazılır', async () => {
  const asked = [];
  const ask = async (url) => {
    const q = new URL(url).searchParams;
    asked.push([q.get('playlistId'), q.get('key'), q.get('pageToken')]);
    return q.get('pageToken')
      ? { items: [row('bbbbbbbbbbb', 'Hadise Resmi - Şarkı (Official Video)', 'Kanal', '2026-12-20T10:00:00Z'), row('aaaaaaaaaaa', 'Reckoner', 'Radiohead - Topic', '2026-10-01T00:00:00Z')] }
      : { nextPageToken: 'iki', items: [row('aaaaaaaaaaa', 'Reckoner', 'Radiohead - Topic', '2026-11-05T00:00:00Z'), row('ccccccccccc', 'Private video', undefined, '2026-11-06T00:00:00Z')] };
  };
  const { music, status } = await collect({ env, old: null, ask, now: 5 });
  assert.equal(status, 'ok');
  assert.deepEqual(asked, [['PLabcdefghijklmnop', 'anahtar', null], ['PLabcdefghijklmnop', 'anahtar', 'iki']]);
  assert.equal(music.at, 5);
  assert(!JSON.stringify(music).includes('Reckoner'));
  const { songs } = await open(music, 'kod');
  assert.deepEqual(songs, [
    ['bbbbbbbbbbb', 'Şarkı', 'Hadise Resmi', Date.parse('2026-12-20T10:00:00Z') / 1000],
    ['aaaaaaaaaaa', 'Reckoner', 'Radiohead', Date.parse('2026-10-01T00:00:00Z') / 1000],
  ]);
  assert.equal(await open(music, 'yanlış'), null);
});

test('birden fazla liste birleşir, okunamayan sırasıyla bildirilir', async () => {
  const lists = {
    PLaaaaaaaaaaaaaaaa: [row('aaaaaaaaaaa', 'Reckoner', 'Radiohead - Topic', '2026-11-05T00:00:00Z')],
    PLbbbbbbbbbbbbbbbb: [row('aaaaaaaaaaa', 'Reckoner', 'Radiohead - Topic', '2026-10-01T00:00:00Z'), row('bbbbbbbbbbb', 'Nude', 'Radiohead - Topic', '2026-12-01T00:00:00Z')],
  };
  const ask = async (url) => {
    const items = lists[new URL(url).searchParams.get('playlistId')];
    if (!items) throw Object.assign(new Error('HTTP 404'), { status: 404 });
    return { items };
  };
  const run = (YOUTUBE_LISTE) => collect({ env: { ...env, YOUTUBE_LISTE }, old: null, ask, now: 5 });
  const link = (id) => `https://music.youtube.com/playlist?list=${id}&si=x`;
  const { music, status } = await run([link('PLaaaaaaaaaaaaaaaa'), link('PLyokyokyokyokyok'), link('PLbbbbbbbbbbbbbbbb')].join('\r\n'));
  assert.equal(status, 'ok');
  const mine = await open(music, 'kod');
  assert.deepEqual([mine.lists, mine.missing], [3, [2]]);
  assert.deepEqual(mine.songs.map((s) => [s[0], s[3]]), [['bbbbbbbbbbb', Date.parse('2026-12-01T00:00:00Z') / 1000], ['aaaaaaaaaaa', Date.parse('2026-10-01T00:00:00Z') / 1000]]);
  assert.equal((await run(link('PLyokyokyokyokyok'))).status, 'list');
});

test('eksik ayarlar ve hatalar', async () => {
  const never = () => assert.fail('istek yapılmamalı');
  const run = (over, ask = never, old = { at: 90, iv: '', data: '' }) => collect({ env: { ...env, ...over }, old, ask, now: 100 });
  assert.deepEqual(await run({ YOUTUBE_API_KEY: '', YOUTUBE_LISTE: '' }), { music: null, status: 'none' });
  assert.equal((await run({ YOUTUBE_API_KEY: '' })).status, 'key');
  assert.equal((await run({ YOUTUBE_LISTE: 'https://example.com' })).status, 'list');
  assert.equal((await run({ HOBI_KODU: '' })).status, 'code');
  assert.equal((await run({}, async () => ({ items: [] }))).status, 'empty');
  const down = await run({}, async () => { throw new Error('yanıt gelmedi'); });
  assert.equal(down.status, 'error');
  assert.equal(down.music.at, 90, 'YouTube yanıt vermezse eski liste kalır');
  const stale = await collect({ env, old: { at: 0 }, ask: async () => { throw new Error('x'); }, now: 30 * 864e5 });
  assert.equal(stale.music, null, '30 günden eski bilgi saklanmaz');
});

test('YouTube hatası anlaşılır duruma çevrilir', () => {
  assert.equal(problemOf(Object.assign(new Error('HTTP 404'), { status: 404 })), 'list');
  assert.equal(problemOf(new Refused(403, 'playlistItemsNotAccessible')), 'list');
  assert.equal(problemOf(new Refused(403, 'SERVICE_DISABLED')), 'api');
  assert.equal(problemOf(new Refused(403, 'quotaExceeded')), 'error');
  assert.equal(problemOf(new Refused(400, 'API_KEY_INVALID')), 'key');
  assert.equal(problemOf(new Error('bağlantı kurulamadı')), 'error');
});
