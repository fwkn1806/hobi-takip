import test from 'node:test';
import assert from 'node:assert/strict';
import { setTurkish, turkishFor, turkishOf, turkishShort } from '../src/turkish.js';

test('Türkçe bölüm numarayla, adla ya da takma adla bulunur', () => {
  assert.equal(turkishOf({ id: 145, title: 'Nano Machine' }), null);
  setTurkish({ list: { 'nano-machine': ['Nano Machine', 340, 342, 1], 'crazy-demon': ['Return of the Crazy Demon', 220, 223, 1], kilic: ['Legend of the Northern Blade', 202, null, 1] }, links: { 49377: 'crazy-demon' } });
  assert.deepEqual(turkishOf({ id: 'x1', title: 'nano machine', source: '' }), { chapter: 342, exact: true });
  assert.deepEqual(turkishOf({ id: 'x2', title: 'Return of the Mad Demon', source: 'mangabaka:49377' }), { chapter: 223, exact: true });
  assert.deepEqual(turkishOf({ id: 9, title: 'Başka', secondary_titles: { en: [{ title: 'The Legend of the Northern Blade' }] } }), { chapter: 202, exact: false });
  assert.equal(turkishOf({ id: 10, title: 'Olmayan' }), null);
});

test('Türkçe bölüm cümleleri', () => {
  const t = { chapter: 342, exact: true };
  assert.equal(turkishFor(t, 253), 'Türkçesi 342. bölümde, 89\u00a0bölüm seni bekliyor');
  assert.equal(turkishFor(t, 342), 'Türkçesi 342. bölümde, çeviriye yetiştin');
  assert.equal(turkishFor({ chapter: 202, exact: false }, 5), 'Türkçesi 202 bölüm');
  assert.equal(turkishShort(t), 'Türkçe 342.\u00a0bölümde');
});
