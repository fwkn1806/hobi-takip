import test from 'node:test';
import assert from 'node:assert/strict';
import { checkChapter, findSeries, isFree, lastChapter, matchSeries, needsMatch, ownNews, rejectMatch, setCounts, setFree } from '../src/latest.js';
import { setTurkish } from '../src/turkish.js';

test('çıkmamış bölüm geçmez, birkaç bölüm fazlası sorulur', () => {
  assert.equal(checkChapter(44, 44), 'ok');
  assert.equal(checkChapter(45, 44), 'new');
  assert.equal(checkChapter(50, 44), 'over');
  assert.equal(checkChapter(419, 44), 'over');
  assert.equal(checkChapter(419, null), 'ok');
});

test('son bölüm katalogdan gelir, Türkçesi ilerideyse o sayılır', () => {
  const item = { source: 'mangabaka:355156', title: "A Regressor's Tale of Cultivation" };
  assert.equal(lastChapter(item), null);
  setCounts({ 355156: 44 });
  assert.equal(lastChapter(item), 44);
  setTurkish('Okutoon', { list: { regressor: ["A Regressor's Tale of Cultivation", 33, 32, 1] }, links: {} });
  assert.equal(lastChapter(item), 44);
  setTurkish('Webtoon Hattı', { list: { regressor: ["A Regressor's Tale of Cultivation", 0, 46, 't', [], 0] }, links: {} });
  assert.equal(lastChapter(item), 46);
  // Sınır seri seri kapatılıp açılabilir.
  setFree(item, true);
  assert.equal(lastChapter(item), null);
  assert.equal(isFree(item), true);
  setFree(item, false);
  assert.equal(lastChapter(item), 46);
  // Katalogda bilinmeyen seriye sınır konmaz.
  assert.equal(lastChapter({ source: '', title: 'Nano Machine' }), null);
});

test('"bu seri değil" denen eşleşme yeniden aranmaz', async () => {
  const item = { source: '', title: 'Aynı Adlı Başka Seri' };
  rejectMatch(item);
  assert.equal(await findSeries(item), null);
  assert.equal(lastChapter(item), null);
});

/** Kataloğun yanıtlarını taklit eder. */
function catalog(t, answer) {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url) => { asked.push(String(url)); return Response.json(answer(new URL(url))); });
  return asked;
}

test('kapaksız kayıt adıyla, Türkçe yazılmışsa çevirisinin numarasıyla bulunur', async (t) => {
  setTurkish('Okutoon', { list: { 'kilic-hissi': ['Mutlak Kılıç Hissi', 200, 213, 1] }, links: { 77: 'kilic-hissi' } });
  const asked = catalog(t, (u) => ({ data: u.pathname.endsWith('/77') ? { id: 77, title: 'Absolute Sword Sense' } : [{ id: 5, title: 'Nano Machine' }], pagination: { count: 1 } }));
  assert.equal((await matchSeries({ source: '', title: 'nano machine' })).id, 5);
  assert.equal((await matchSeries({ source: '', title: 'Mutlak Kılıç Hissi' })).id, 77);
  assert.match(asked.at(-1), /\/series\/77/);
  // Bulunamayan seri hatırlanır, her açılışta yeniden sorulmaz. Kapağı olan ve "bu seri değil" denen de sorulmaz.
  const lost = { source: '', title: 'Hiç Olmayan Seri' };
  assert.equal(needsMatch(lost), true);
  assert.equal(await matchSeries(lost), null);
  assert.equal(needsMatch(lost), false);
  assert.equal(needsMatch({ source: 'mangabaka:5', title: 'Nano Machine' }), false);
  rejectMatch({ source: '', title: 'Yanlış Eşleşen' });
  assert.equal(needsMatch({ source: '', title: 'Yanlış Eşleşen' }), false);
});

test('izlenmeyen serinin artan bölümü Keşfet olayına dönüşür', async (t) => {
  const item = { source: 'mangabaka:900', title: 'Az Bilinen Murim', kind: 'manhwa', cover: '', tags: ['Murim'] };
  let total = 40;
  catalog(t, () => ({ data: { id: 900, title: item.title, total_chapters: String(total) } }));
  setCounts({});
  await findSeries(item);
  assert.deepEqual(ownNews([item]), []);
  total = 42;
  await findSeries(item);
  await findSeries(item);
  const [event] = ownNews([item]);
  assert.deepEqual([event.id, event.from, event.chapter, event.kind, event.own], [900, 40, 42, 'manhwa', true]);
  // Toplayıcı izlemeye başladıysa ya da üstünden iki hafta geçtiyse ayrıca yazılmaz.
  assert.deepEqual(ownNews([item], Date.now() + 15 * 864e5), []);
  setCounts({ 900: 42 });
  assert.deepEqual(ownNews([item]), []);
});
