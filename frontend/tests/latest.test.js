import test from 'node:test';
import assert from 'node:assert/strict';
import { checkChapter, findSeries, isFree, lastChapter, rejectMatch, setCounts, setFree } from '../src/latest.js';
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
