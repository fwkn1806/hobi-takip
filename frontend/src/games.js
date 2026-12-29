import '@fontsource-variable/archivo/wdth.css';
import './games.css';
import { h } from './dom.js';
import { libraryParts, readShelf, SHELF_SIZE, steamId, syncHours, writeShelf } from './games-model.js';
import { accountCode, hoursById, loadLibrary, rememberHeroes } from './games-data.js';
import { createBinder } from './games-binder.js';
import { createHand } from './games-hand.js';
import { createShelf, openShelfEditor } from './games-shelf.js';
import { createPlayer } from './games-player.js';
import { createNews } from './games-news.js';
import { openGameAdd } from './games-add.js';
import { openGameLinks } from './games-links.js';

/** Sekmeler: adresteki ad ve başlık. İlk sekme vitrin ile albümdür. */
export const GAME_TABS = { '': 'Albüm', profil: 'Profil', haberler: 'Haberler' };

/** Oyun sayfası. Bir kez kurulur, veri geldikçe update() çağrılır. */
export function createGames(actions) {
  let list = [];
  let library = null;
  let code = '';
  let owner = null; // library kimin; başka hesapla girilince boşalır
  let link = null; // Açık bağlantılar penceresi
  let tab = '';

  /** Kartın Steam'den gelen bilgileri. */
  function info(item) {
    const id = steamId(item);
    const game = id && library?.games?.find((g) => steamId(g) === id);
    return { feats: library?.feats?.get(id), number: binder.number(item), playedAt: game?.playedAt ?? 0, live: !!game };
  }
  const add = (part) => openGameAdd({ actions, items: () => list, library: () => library, links, part });
  function links() { link = openGameLinks({ library: () => library, code: () => code, add: () => add(), onclose: () => { link = null; } }); }
  const take = (id, ids, from) => hand.open(id, ids, list, { from });
  const arrange = () => openShelfEditor({ items: list, onsave: (next) => { actions.put(writeShelf(list, next)); actions.say('Vitrinin hazır.'); } });

  /** Desteden rastgele bir kart: oynanıyor olur, eline kapalı gelir ve açılır. */
  function draw() {
    const deck = list.filter((i) => i.status === 'planned');
    if (!deck.length) return;
    const { id } = deck[Math.floor(Math.random() * deck.length)];
    actions.change(list.find((i) => i.id === id), { status: 'active', updatedAt: Date.now() });
    hand.open(id, [id], list, { reveal: true });
  }

  const hand = createHand({
    info,
    actions: {
      change: actions.change,
      edit: actions.edit,
      onShelf: (item) => { const s = readShelf(list); return s.chosen && s.cards.some((c) => c.id === item.id); },
      /** Vitrine koyar ya da oradan alır. Henüz seçim yapılmadıysa kart öne geçer, kalan yerlerde en çok oynananlar durur. */
      shelf(item) {
        const now = readShelf(list);
        const has = now.chosen && now.cards.some((c) => c.id === item.id);
        const others = now.cards.filter((c) => c.id !== item.id);
        if (!has && now.chosen && others.length >= SHELF_SIZE) { hand.close(); arrange(); actions.say('Vitrin dolu. Yer açmak için birini çıkar.'); return; }
        actions.put(writeShelf(list, { ...now, cards: has ? others : now.chosen ? [...others, item] : [item, ...others] }));
        actions.say(has ? `“${item.title}” vitrinden alındı.` : `“${item.title}” vitrine kondu.`);
      },
    },
  });
  const binder = createBinder({ info, actions: { add: () => add(), take, draw, unplayed: () => add('unplayed') } });
  const shelf = createShelf({ info, actions: { add: () => add(), take, arrange } });
  const player = createPlayer({ links, unplayed: () => add('unplayed') });
  const news = createNews({ links });

  const tabs = Object.entries(GAME_TABS).map(([id, label]) => h('a', { href: `#video-oyunu${id && `/${id}`}`, 'data-tab': id }, label));
  const views = { '': h('main', {}, shelf.el, binder.el), profil: player.el, haberler: news.el };
  const el = h('div', { class: 'games' },
    h('header', { class: 'g-top' }, h('a', { class: 'away', href: '#' }, '← Giriş'), h('nav', { class: 'g-tabs', 'aria-label': 'Bölümler' }, tabs),
      h('button', { type: 'button', class: 'g-btn', onclick: links }, 'Bağlantılar'), h('button', { type: 'button', class: 'g-btn main', onclick: () => add() }, 'Oyun ekle')),
    Object.values(views));

  /** Kitaplığı okur; Steam'de ilerleyen saatleri kartlara yazar. */
  async function connect(userId) {
    if (owner !== userId) { owner = userId; library = null; }
    code = await accountCode(userId);
    const found = await loadLibrary(code);
    if (owner !== userId) return;
    library = found;
    if (library.games) rememberHeroes(library.games);
    update(list);
    link?.update();
  }

  function update(items) {
    const before = new Set(list.map((i) => i.id));
    list = items.filter((i) => i.type === 'oyun');
    const have = new Set(list.map((i) => i.source));
    binder.update(list, libraryParts(library?.games ?? []).unplayed.filter((g) => !have.has(g.source)).length);
    // Tek bir kart eklendiyse albüm onun sayfasını açar.
    const fresh = before.size ? list.filter((i) => !before.has(i.id)) : [];
    if (fresh.length === 1) binder.show(fresh[0].id);
    shelf.update(list);
    hand.update(list);
    if (tab === 'profil') player.update(list, library);
    if (tab === 'haberler') news.update(list, library);
    const ahead = library?.games ? syncHours(list, hoursById(library)) : [];
    if (ahead.length) queueMicrotask(() => actions.sync(ahead));
  }

  let shown = false;
  let connected = null;
  return {
    el,
    update(items, user, next = '') {
      tab = next;
      for (const [id, view] of Object.entries(views)) view.hidden = id !== tab;
      for (const a of tabs) if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      if (!shown) {
        shown = true;
        addEventListener('scroll', binder.shine, { passive: true });
        addEventListener('resize', binder.fit);
        if (connected !== user) { connected = user; connect(user); }
      }
      update(items);
    },
    /** Sayfadan çıkınca eldeki kart bırakılır, dinleyiciler kapanır. */
    leave() {
      if (!shown) return;
      shown = false;
      connected = null;
      hand.close();
      removeEventListener('scroll', binder.shine);
      removeEventListener('resize', binder.fit);
    },
  };
}
