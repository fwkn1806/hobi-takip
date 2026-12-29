import test, { before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, collection, deleteDoc } from 'firebase/firestore';
import { normalizeItem, toDoc } from '../../frontend/src/model.js';
import { setDay, shiftDay } from '../../frontend/src/reading-log.js';

let env;
const manga = normalizeItem({ type: 'kitap', title: 'Nano Machine', status: 'done', total: 160, rating: 9.5, scores: [9, 10, 9.5, 10, 9], finishedAt: '2026-01-02' });
const { id } = manga;
const valid = toDoc({ ...manga, rating: 0, scores: [0, 0, 0, 0, 0] });
const at = (uid, owner = 'ali', itemId = id) =>
  doc((uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore(), 'users', owner, 'items', itemId);

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hobi',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 },
  });
});
after(() => env.cleanup());

test('kullanıcı kendi kaydını yazar, okur, siler', async () => {
  await assertSucceeds(setDoc(at('ali'), valid));
  await assertSucceeds(setDoc(at('ali'), { ...valid, progress: 12.5, rating: 0, finishedAt: null }));
  await assertSucceeds(setDoc(at('ali'), { ...valid, status: 'dropped', source: 'anilist:30002', kind: 'manhwa', cover: 'https://ornek.test/kapak.jpg', tags: ['Wuxia', 'Dövüş'] }));
  await assertSucceeds(setDoc(at('ali'), toDoc(normalizeItem({ type: 'muzik', title: 'Reckoner', status: 'done', rating: 7.4, cover: 'https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg' }))));
  // Oyun kartı: küsuratlı puan ve vitrindeki yer etiketlerde durur.
  await assertSucceeds(setDoc(at('ali'), toDoc(normalizeItem({ type: 'oyun', title: 'Hades', status: 'active', progress: 38.6, rating: 8.8, scores: [], source: 'steam:1145360', tags: ['steam', 'sonsuz', 'vitrin:5;zehir;1;En, uzun vitrin adı bu'] }))));
  // Ayrıntılı puanlar, bütün etiketler doluyken de kurallara uyar.
  await assertSucceeds(setDoc(at('ali'), toDoc(manga)));
  await assertSucceeds(setDoc(at('ali'), toDoc({ ...manga, tags: Array.from({ length: 20 }, (_, i) => `${i}`.padEnd(38, 'a')) })));
  // Okuma günlüğü: her günü üç haneli dolu bir artık yıl.
  let log = [];
  for (let d = '2028-01-01'; d < '2029'; d = shiftDay(d, 1)) log = [setDay(log, d, 999)];
  await assertSucceeds(setDoc(at('ali', 'ali', log[0].id), toDoc(log[0])));
  await assertSucceeds(getDoc(at('ali')));
  await assertSucceeds(getDocs(collection(env.authenticatedContext('ali').firestore(), 'users/ali/items')));
  await assertSucceeds(deleteDoc(at('ali')));
});

test('yeni alanları olmayan eski kayıt da yazılabilir', async () => {
  const { updatedAt, source, kind, cover, tags, ...old } = valid;
  await assertSucceeds(setDoc(at('ali'), old));
});

test('başkası ve giriş yapmamış kişi erişemez', async () => {
  for (const uid of ['veli', null]) {
    await assertFails(getDoc(at(uid)));
    await assertFails(setDoc(at(uid), valid));
    await assertFails(deleteDoc(at(uid)));
  }
});

test('bozuk kayıt yazılamaz', async () => {
  const { note, ...missing } = valid;
  const bad = [
    missing, { ...valid, extra: 1 }, { ...valid, type: 'film' }, { ...valid, status: 'x' },
    { ...valid, title: '' }, { ...valid, title: 'a'.repeat(201) }, { ...valid, note: 'a'.repeat(2001) },
    { ...valid, rating: 6 }, { ...valid, rating: 2.5 }, { ...valid, total: -1 }, { ...valid, progress: '5' },
    { ...valid, finishedAt: 'dün' },
    { ...valid, updatedAt: 'x' }, { ...valid, source: 'x' }, { ...valid, source: 5 }, { ...valid, kind: 'film' },
    { ...valid, cover: 'http://a.test/x.jpg' }, { ...valid, cover: `https://a.test/${'a'.repeat(300)}` },
    { ...valid, tags: 'x' }, { ...valid, tags: [{ a: 1 }] }, { ...valid, tags: Array(21).fill('a') }, { ...valid, tags: ['a'.repeat(801)] },
  ];
  for (const data of bad) await assertFails(setDoc(at('ali'), data)).catch((e) => { throw new Error(`${e.message} ${JSON.stringify(data).slice(0, 400)}`); });
  await assertFails(setDoc(at('ali', 'ali', 'a'.repeat(65)), valid));
});
