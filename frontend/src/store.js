import { firebaseConfig } from './firebase-config.js';
import { fromDoc, normalizeItem, toDoc } from './model.js';

const KEY = 'hobi-takip:items';

function createLocalStore() {
  let onItems = () => {};
  const read = () => {
    try {
      const list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      return Array.isArray(list) ? list.map(normalizeItem).filter(Boolean) : [];
    } catch {
      return [];
    }
  };
  const write = (items) => {
    localStorage.setItem(KEY, JSON.stringify(items));
    onItems(items);
  };
  return {
    mode: 'local',
    start(handlers) {
      onItems = handlers.onItems;
      handlers.onUser({ id: 'deneme', name: null });
      onItems(read());
      addEventListener('storage', (e) => { if (e.key === KEY) onItems(read()); });
    },
    async save(items) {
      const ids = new Set(items.map((i) => i.id));
      write([...read().filter((i) => !ids.has(i.id)), ...items]);
    },
    async remove(id) { write(read().filter((i) => i.id !== id)); },
  };
}

async function createCloudStore() {
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import('firebase/app'), import('firebase/auth'), import('firebase/firestore'),
  ]);
  const app = initializeApp(firebaseConfig);
  const a = auth.getAuth(app);
  // Çevrimdışıyken de çalışsın, bağlantı gelince eşitlensin.
  const db = fs.initializeFirestore(app, {
    localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
  });
  const col = () => fs.collection(db, 'users', a.currentUser.uid, 'items');
  async function write(items, shape = toDoc) {
    // Firestore'da tek seferde en fazla 500 yazma yapılabilir.
    for (let n = 0; n < items.length; n += 400) {
      const batch = fs.writeBatch(db);
      for (const item of items.slice(n, n + 400)) batch.set(fs.doc(col(), item.id), shape(item));
      await batch.commit();
    }
  }

  return {
    mode: 'cloud',
    start({ onUser, onItems, onError }) {
      let stop = () => {};
      auth.onAuthStateChanged(a, (user) => {
        stop();
        stop = () => {};
        onUser(user ? { id: user.uid, name: user.displayName || user.email } : null);
        if (!user) return;
        stop = fs.onSnapshot(
          col(),
          (snap) => onItems(snap.docs.map((d) => fromDoc(d.data(), d.id)).filter(Boolean)),
          onError,
        );
      });
    },
    async save(items) {
      try {
        await write(items);
        return 'saved';
      } catch (e) {
        if (e.code !== 'permission-denied') throw e;
        // Konsoldaki kurallar eskiyse yeni alanları tanımaz; kayıt onlarsız saklanır.
        await write(items, (item) => {
          const { updatedAt, source, kind, cover, tags, ...old } = toDoc(item);
          return old;
        });
        return 'trimmed';
      }
    },
    async remove(id) { await fs.deleteDoc(fs.doc(col(), id)); },
    signIn: () => auth.signInWithPopup(a, new auth.GoogleAuthProvider()),
    signOut: () => auth.signOut(a),
  };
}

export async function createStore() {
  return firebaseConfig.apiKey ? createCloudStore() : createLocalStore();
}
