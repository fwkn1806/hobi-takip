import test from 'node:test';
import assert from 'node:assert/strict';
import { filterItems, fromDoc, isDate, normalizeItem, toDoc, today } from '../src/model.js';

test('geçersiz kayıtlar reddedilir', () => {
  for (const bad of [null, 'x', {}, { type: 'film', title: 'A' }, { type: 'toString', title: 'A' }, { type: 'kitap', title: '  ' }]) {
    assert.equal(normalizeItem(bad), null);
  }
});

test('form verisi doğru türlere çevrilir', () => {
  const i = normalizeItem({ type: 'kitap', title: ' Tutunamayanlar ', status: 'done', rating: '5', progress: '', total: '724', finishedAt: '2026-03-01' });
  assert.equal(i.title, 'Tutunamayanlar');
  assert.equal(i.rating, 10, 'eski 5 üzerinden puan 10 üzerine çevrilir');
  assert.deepEqual(normalizeItem(i), i, 'ikinci kez çevrilmez');
  assert.equal(i.progress, null);
  assert.equal(i.total, 724);
  assert.equal(i.finishedAt, '2026-03-01');
  assert.match(i.id, /^[0-9a-f-]{36}$/);
});

test('hobiye ait olmayan alanlar ve bitmemiş kaydın tarihi temizlenir', () => {
  const i = normalizeItem({ type: 'muzik', title: 'A', status: 'active', progress: 4, total: 9, finishedAt: '2026-03-01', rating: 9, id: '../x' });
  assert.deepEqual([i.progress, i.total, i.finishedAt, i.rating], [null, null, null, 9]);
  const score = (rating, type = 'muzik') => normalizeItem({ type, title: 'A', rating }).rating;
  assert.deepEqual([score(5.7), score('7.44'), score(10), score(10.2), score(-1), score(4, 'oyun'), score(4, 'kitap'), score(7, 'kitap')], [5.7, 7.4, 10, 0, 0, 8, 8, 0]);
  assert.notEqual(i.id, '../x');
});

test('tarihler', () => {
  assert.equal(isDate('2026-02-30'), false);
  assert.equal(isDate('2028-02-29'), true);
  assert.equal(today(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
});

test('arama Türkçe harflere uyar, filtre ve sıralama çalışır', () => {
  const items = [
    normalizeItem({ type: 'kitap', title: 'İnce Memed', rating: 4, createdAt: 1 }),
    normalizeItem({ type: 'oyun', title: 'Celeste', rating: 5, createdAt: 2 }),
    normalizeItem({ type: 'kitap', title: 'Çalıkuşu', rating: 3, createdAt: 3 }),
  ];
  const names = (o) => filterItems(items, o).map((i) => i.title);
  assert.deepEqual(names({ query: 'ince' }), ['İnce Memed']);
  assert.deepEqual(names({ type: 'kitap' }), ['Çalıkuşu', 'İnce Memed']);
  assert.deepEqual(filterItems([normalizeItem({ type: 'kitap', title: 'Infinite Mage' })], { query: 'infinite' }).length, 1);
  assert.deepEqual(names({ query: 'CALIKUSU' }), ['Çalıkuşu']);
  assert.deepEqual(names({ sort: 'title' }), ['Celeste', 'Çalıkuşu', 'İnce Memed']);
  assert.deepEqual(names({ sort: 'rating' }), ['Celeste', 'İnce Memed', 'Çalıkuşu']);
});

test('yarım bırakma yalnızca mangada var, eski kaydın son okuma tarihi eklenme tarihidir', () => {
  assert.equal(normalizeItem({ type: 'kitap', title: 'A', status: 'dropped' }).status, 'dropped');
  assert.equal(normalizeItem({ type: 'muzik', title: 'A', status: 'dropped' }).status, 'planned');
  assert.equal(normalizeItem({ type: 'kitap', title: 'A', createdAt: 5 }).updatedAt, 5);
});

test('katalog bilgileri denetlenir', () => {
  const ok = normalizeItem({ type: 'kitap', title: 'A', source: 'anilist:12', kind: 'manhwa', cover: 'https://a.test/k.jpg', tags: ['Wuxia', 'Wuxia', ' ', 3] });
  assert.deepEqual([ok.source, ok.kind, ok.cover, ok.tags], ['anilist:12', 'manhwa', 'https://a.test/k.jpg', ['Wuxia']]);
  const bad = normalizeItem({ type: 'kitap', title: 'A', source: 'x', kind: 'toString', cover: 'javascript:alert(1)', tags: 'x' });
  assert.deepEqual([bad.source, bad.kind, bad.cover, bad.tags], ['', '', '', []]);
});

test('şarkının küsuratlı puanı kuralların kabul ettiği alanda saklanır', () => {
  const song = normalizeItem({ id: 'a', type: 'muzik', title: 'A', rating: 7.4, createdAt: 1 });
  const { id, ...data } = { ...toDoc(song), id: 'a' };
  assert.deepEqual([data.rating, data.progress, 'id' in toDoc(song)], [0, 7.4, false]);
  assert.deepEqual(fromDoc(data, id), song);
  assert.deepEqual([toDoc({ ...song, rating: 0 }).progress, fromDoc({ ...data, progress: null }, id).rating], [null, 0]);
  assert.equal(fromDoc({ ...data, rating: 4, progress: null }, id).rating, 8);
  // Oyunda saat progress alanındadır, puan etikette durur; 5 üzerinden verilmiş eski puan ikiye katlanır.
  const game = normalizeItem({ id: 'b', type: 'oyun', title: 'B', rating: 7.4, scores: [], progress: 12.5, tags: ['steam', 'vitrin:1;kor;1;Vitrinim'], createdAt: 1 });
  const doc = toDoc(game);
  assert.deepEqual([doc.rating, doc.progress, doc.tags], [4, 12.5, ['steam', 'vitrin:1;kor;1;Vitrinim', 'puan:7.4']]);
  assert.deepEqual(fromDoc(doc, 'b'), game);
  assert.equal(fromDoc({ ...doc, rating: 4, tags: ['steam'] }, 'b').rating, 8);
});

test('manganın ayrıntılı puanları kuralların kabul ettiği biçimde saklanır ve aynen geri gelir', () => {
  const manga = normalizeItem({ id: 'm', type: 'kitap', title: 'Nano Machine', rating: 8.7, scores: [9, 9.5, 0, '8.4', 11], tags: ['Murim', 'Action'], createdAt: 1 });
  assert.deepEqual([manga.rating, manga.scores], [8.7, [9, 9.5, 0, 8.4, 0]]);
  const doc = toDoc(manga);
  assert.deepEqual([doc.rating, 'scores' in doc, doc.tags], [4, false, ['Murim', 'Action', 'puan:8.7;9;9.5;0;8.4;0']]);
  assert.deepEqual(fromDoc(doc, 'm'), manga);
  // Hiç puan yoksa etiketlere bir şey eklenmez, etiketler doluysa sınır aşılmaz.
  assert.deepEqual(toDoc({ ...manga, rating: 0, scores: [0, 0, 0, 0, 0] }).tags, manga.tags);
  assert.equal(toDoc({ ...manga, tags: Array.from({ length: 20 }, (_, i) => `t${i}`) }).tags.length, 20);
  // Eski kayıt ve etiketsiz saklanan kayıt 5 üzerindendir.
  const { tags, ...old } = doc;
  assert.deepEqual([fromDoc(old, 'm').rating, fromDoc({ ...doc, rating: 5, tags: ['Murim'] }, 'm').rating], [8, 10]);
});
