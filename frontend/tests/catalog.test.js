import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogFields, findMine, locatePage, missingFields, pageRange, plainText, searchParams } from '../src/catalog.js';
import { byDay, timeAgo } from '../src/manga-stats.js';
import { normalizeItem } from '../src/model.js';

const nano = {
  id: 145, title: 'Nano Machine', romanized_title: 'Nano Machine', native_title: '나노마신', type: 'manhwa', status: 'releasing', total_chapters: '343',
  authors: ['Geobalhan'], artists: ['Geumgangbulgoe', 'Geobalhan'], genres: ['action', 'martial_arts', 'mature'], tags: ['Full Color', 'Wuxia', 'Murim'],
  secondary_titles: { en: [{ title: 'Descent of the Demonic God' }] },
  cover: { x250: { x1: 'https://k.test/1', x2: 'https://k.test/2' } },
};

test('arama adresi süzgeçleri taşır, yetişkin içerik istenmez', () => {
  const q = new URLSearchParams(searchParams({ query: 'kılıç', kinds: ['manhwa', 'manhua'], genres: ['action'], tags: ['Murim', 'Revenge'], page: 3 }));
  assert.deepEqual([q.get('q'), q.getAll('type'), q.getAll('tag'), q.getAll('genre'), q.get('sort_by'), q.get('page')], ['kılıç', ['manhwa', 'manhua'], ['Murim', 'Revenge'], ['action'], 'name_asc', '3']);
  assert.deepEqual(q.getAll('content_rating'), ['safe', 'suggestive']);
});

test('12.000 sonuçtan uzun liste sonundan da gezilir', () => {
  assert.deepEqual(locatePage('name_asc', 500, 16436), { sort: 'name_asc', page: 500, flipped: false });
  assert.deepEqual(locatePage('name_asc', 501, 16436), { sort: 'name_desc', page: 185, flipped: true });
  assert.deepEqual(locatePage('name_asc', 685, 16436), { sort: 'name_desc', page: 1, flipped: true });
  assert.equal(locatePage('name_asc', 600, 83388), null);
  assert.equal(locatePage('latest', 501, 16436), null);
  assert.deepEqual(pageRange('name_asc', 16436), { pages: 685, gap: null });
  assert.deepEqual(pageRange('latest', 16436), { pages: 500, gap: null });
  assert.deepEqual(pageRange('name_asc', 83388), { pages: 3475, gap: [501, 2975] });
  assert.deepEqual(pageRange('name_asc', 0), { pages: 1, gap: null });
});

test('katalogdan gelen seri geçerli bir kayda dönüşür', () => {
  const item = normalizeItem({ ...catalogFields(nano), type: 'kitap', status: 'active', progress: '12' });
  assert.deepEqual([item.title, item.creator, item.genre, item.total, item.progress, item.source, item.kind, item.cover, item.tags],
    ['Nano Machine', 'Geobalhan, Geumgangbulgoe', 'Dövüş sanatları', null, 12, 'mangabaka:145', 'manhwa', 'https://k.test/2', ['Murim', 'Wuxia', 'martial_arts', 'action']]);
  assert.equal(catalogFields({ ...nano, status: 'completed' }).total, 343);
});

test('elle eklenen kaydın yalnızca eksikleri katalogdan dolar', () => {
  const fields = missingFields({ title: 'Benim adım', creator: 'Ben yazdım', genre: '', total: null, progress: 3 }, nano);
  assert.deepEqual([fields.creator, fields.genre, fields.source, fields.kind, fields.total], ['Ben yazdım', 'Dövüş sanatları', 'mangabaka:145', 'manhwa', null]);
  assert.equal('title' in fields || 'progress' in fields || 'status' in fields, false);
});

test('seri listende numarasıyla ya da adıyla bulunur', () => {
  const a = { title: 'Başka ad', source: 'mangabaka:145' };
  const b = { title: 'descent of the demonic god', source: '' };
  const c = { title: 'Nano Machine', source: 'mangabaka:9' };
  assert.equal(findMine([b, a], nano), a);
  assert.equal(findMine([b], nano), b);
  assert.equal(findMine([c], nano), undefined);
});

test('açıklama düz metne çevrilir', () => {
  assert.equal(plainText('<b>Bir</b><br>iki **üç** [link](https://x.test)'), 'Bir\niki üç link');
  assert.equal(plainText(null), '');
});

test('zaman ve gün başlıkları', () => {
  const now = new Date(2026, 11, 28, 12);
  const t = (d, h) => new Date(2026, 11, d, h).getTime();
  assert.deepEqual([timeAgo(t(28, 12), now), timeAgo(t(28, 9), now), timeAgo(t(26, 9), now)], ['az önce', '3 saat önce', '2 gün önce']);
  assert.deepEqual(byDay([{ at: t(28, 9) }, { at: t(28, 1) }, { at: t(27, 23) }, { at: t(20, 5) }], now).map(([l, e]) => [l, e.length]), [['Bugün', 2], ['Dün', 1], ['20 Aralık', 1]]);
});
