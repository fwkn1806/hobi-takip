import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeItem, filterItems, isDate, today } from '../src/model.js';

test('geçersiz kayıtlar reddedilir', () => {
  for (const bad of [null, 'x', {}, { type: 'film', title: 'A' }, { type: 'toString', title: 'A' }, { type: 'kitap', title: '  ' }]) {
    assert.equal(normalizeItem(bad), null);
  }
});

test('form verisi doğru türlere çevrilir', () => {
  const i = normalizeItem({ type: 'kitap', title: ' Tutunamayanlar ', status: 'done', rating: '5', progress: '', total: '724', finishedAt: '2026-03-01' });
  assert.equal(i.title, 'Tutunamayanlar');
  assert.equal(i.rating, 5);
  assert.equal(i.progress, null);
  assert.equal(i.total, 724);
  assert.equal(i.finishedAt, '2026-03-01');
  assert.match(i.id, /^[0-9a-f-]{36}$/);
});

test('hobiye ait olmayan alanlar ve bitmemiş kaydın tarihi temizlenir', () => {
  const i = normalizeItem({ type: 'muzik', title: 'A', status: 'active', progress: 4, total: 9, finishedAt: '2026-03-01', rating: 9, id: '../x' });
  assert.deepEqual([i.progress, i.total, i.finishedAt, i.rating], [null, null, null, 0]);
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
  assert.deepEqual(names({ sort: 'title' }), ['Celeste', 'Çalıkuşu', 'İnce Memed']);
  assert.deepEqual(names({ sort: 'rating' }), ['Celeste', 'İnce Memed', 'Çalıkuşu']);
});
