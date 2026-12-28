import test, { before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, collection, deleteDoc } from 'firebase/firestore';
import { normalizeItem } from '../../frontend/src/model.js';

let env;
const { id, ...valid } = normalizeItem({ type: 'kitap', title: 'Kürk Mantolu Madonna', status: 'done', total: 160, rating: 5, finishedAt: '2026-01-02' });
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
  await assertSucceeds(getDoc(at('ali')));
  await assertSucceeds(getDocs(collection(env.authenticatedContext('ali').firestore(), 'users/ali/items')));
  await assertSucceeds(deleteDoc(at('ali')));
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
  ];
  for (const data of bad) await assertFails(setDoc(at('ali'), data));
  await assertFails(setDoc(at('ali', 'ali', 'a'.repeat(65)), valid));
});
