import '@fontsource-variable/archivo/wdth.css';
import './games.css';
import { h, showDialog } from './dom.js';
import { today } from './model.js';
import { fillOf, hoursOf, isEndless, LEVEL, levelOf, platformOf, steamId, syncHours } from './games-model.js';
import { accountCode, hoursById, loadLibrary, rememberHeroes } from './games-data.js';
import { BACK, calm, createCard, hoursText, picture } from './games-card.js';
import { openGameAdd } from './games-add.js';
import { openGameLinks } from './games-links.js';
import { createNews } from './games-news.js';

const PLACE = { steam: 'Steam’de', telefon: 'Telefonda', diger: 'Oynuyorsun', '': 'Oynuyorsun' };
const MOVE = 'cubic-bezier(0.77, 0, 0.175, 1)';
const ALBUM_FIRST = 15;

/** Oyun sayfası: masa (oynananlar), deste (sıradakiler) ve albüm (bitenler). Bir kez kurulur, veri geldikçe update() çağrılır. */
export function createGames(actions) {
  const cards = new Map(); // kayıt no → masadaki kart
  const pockets = new Map(); // kayıt no → albümdeki kart
  const leaving = new Set(); // Az önce biten kartlar: albüme konana kadar masada parlar.
  let list = [];
  let table = [];
  let selected = null;
  let library = null;
  let code = '';
  let owner = null; // library kimin; başka hesapla girilince boşalır
  let showAll = false;
  let link = null; // Açık bağlantılar penceresi

  const fan = h('div', { class: 'fan' });
  // Masa boşken ortada duran kart yeri.
  const seat = h('button', { type: 'button', class: 'seat', onclick: add }, h('span', { 'aria-hidden': 'true' }, '+'), 'İlk kartını koy');
  const now = h('div', { class: 'now', 'aria-live': 'polite' });
  const pile = h('button', { type: 'button', class: 'pile', 'aria-label': 'Desteden rastgele kart çek', onclick: draw });
  const deckLine = h('p', {});
  const drawButton = h('button', { type: 'button', class: 'g-btn main', onclick: draw }, 'Kart çek');
  const deckButton = h('button', { type: 'button', class: 'g-link', onclick: openDeck }, 'Desteyi aç');
  const albumLine = h('p', {});
  const page = h('div', { class: 'binder' });
  const more = h('button', { type: 'button', class: 'g-btn more', onclick: () => { showAll = true; drawAlbum(); } }, 'Bütün albümü göster');
  const linkButton = h('button', { type: 'button', class: 'g-btn', onclick: links }, 'Bağlantılar');

  const planned = () => list.filter((i) => i.status === 'planned').sort((a, b) => b.updatedAt - a.updatedAt);
  const current = () => table.find((i) => i.id === selected) ?? null;
  const live = (item) => !!library?.games && steamId(item) !== null && hoursById(library).has(steamId(item));

  /* ---------- Masa ---------- */
  function layout() {
    const at = table.findIndex((i) => i.id === selected);
    const n = table.length;
    const step = innerWidth <= 760 ? 78 : 168;
    table.forEach((item, i) => {
      let o = i - at;
      if (n > 2) { if (o > n / 2) o -= n; if (o < -n / 2) o += n; }
      const a = Math.abs(o);
      const slot = cards.get(item.id).el.parentElement;
      slot.style.transform = a < 2 ? `translateX(${o * step}px) translateY(${a * 26}px) rotate(${o * 9}deg) scale(${a ? 0.8 : 1})`
        : `translateX(${Math.sign(o) * step * 1.2}px) translateY(62px) rotate(${Math.sign(o) * 15}deg) scale(.66)`;
      slot.style.zIndex = 9 - Math.min(a, 8);
      slot.classList.toggle('far', a > 2);
      slot.classList.toggle('side', a > 0);
      cards.get(item.id).el.setAttribute('aria-label', a ? `${item.title}, öne al` : `${item.title}, kartı çevir`);
    });
  }

  function select(id) {
    if (id === selected) { cards.get(id).flip(); return; }
    cards.get(selected)?.flip(false);
    selected = id;
    layout();
    drawNow();
  }
  function turn(by) {
    if (table.length < 2) return;
    const at = table.findIndex((i) => i.id === selected);
    select(table[(at + by + table.length) % table.length].id);
  }

  function drawTable() {
    table = list.filter((i) => i.status === 'active' || leaving.has(i.id)).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    const ids = new Set(table.map((i) => i.id));
    // Masaya sonradan gelen kart öne geçer.
    const arrived = cards.size ? table.findLast((i) => !cards.has(i.id)) : null;
    if (arrived) { cards.get(selected)?.flip(false); selected = arrived.id; }
    if (!ids.has(selected)) selected = [...table].sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id ?? null;
    for (const [id, card] of cards) if (!ids.has(id)) { card.el.parentElement.remove(); cards.delete(id); }
    for (const item of table) {
      if (!cards.has(item.id)) {
        const card = createCard(() => select(item.id));
        cards.set(item.id, card);
        fan.append(h('div', { class: 'slot' }, card.el));
      }
      cards.get(item.id).paint(item);
    }
    if (table.length) seat.remove(); else fan.append(seat);
    layout();
  }

  /** Ortadaki kartın altındaki söz: kart neden böyle görünüyor. */
  function story(item) {
    const hours = hoursOf(item);
    if (item.status === 'done') return 'Kart tamamlandı ve parladı. Puanını ver, albüme koy.';
    if (isEndless(item)) return `${hoursText(LEVEL - (hours % LEVEL))} saat sonra seviye ${levelOf(item) + 1}. Seviye arttıkça kartın kenarı değişir.`;
    if (!hours) return 'Kartın henüz soluk, oynadıkça renklenecek.';
    if (!item.total) return 'Oynadıkça renkleniyor. Oyunun kaç saat sürdüğünü yazarsan yüzdesi de görünür.';
    const { percent } = fillOf(item);
    return percent === 99 && hours >= item.total ? 'Ortalama süresini doldurdun. Bitirdiysen Bitirdim’e bas, kart parlasın.' : `Kartın %${percent} kadarı renklendi. Bitince parlayacak.`;
  }

  function drawNow() {
    const item = current();
    const focused = now.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    if (!item) {
      now.replaceChildren(h('h2', {}, 'Masan boş'),
        h('p', {}, planned().length ? 'Desteden bir kart çek ya da yeni bir oyun ekle.' : 'Oynadığın oyunu ekle ya da Steam’i bağla, kitaplığından seç.'),
        h('div', { class: 'acts' }, !planned().length && library && !library.games && h('button', { type: 'button', class: 'g-btn main', 'data-key': 'link', onclick: links }, 'Steam’i bağla')));
      return;
    }
    const act = (key, label, run, main) => h('button', { type: 'button', class: main ? 'g-btn main' : 'g-btn', 'data-key': key, onclick: run }, label);
    const done = item.status === 'done';
    const fromSteam = live(item);
    now.replaceChildren(
      h('h2', {}, item.title),
      h('span', { class: 'on' }, fromSteam ? 'Saatler Steam’den geliyor' : PLACE[platformOf(item)]),
      h('div', { class: 'hours' }, hoursText(hoursOf(item)), h('small', {}, 'saat')),
      h('p', {}, story(item)),
      done ? h('div', { class: 'scores', role: 'group', 'aria-label': 'Puan' }, [1, 2, 3, 4, 5].map((n) => h('button', {
        type: 'button', 'data-key': `score${n}`, 'aria-pressed': String(item.rating === n), 'aria-label': `5 üzerinden ${n}`,
        onclick: () => actions.change(item, { rating: item.rating === n ? 0 : n }),
      }, String(n)))) : '',
      h('div', { class: 'acts' }, done ? act('put', 'Albüme koy', () => put(item), true) : [
        !fromSteam && act('plus', '+1 saat', () => actions.change(item, { progress: hoursOf(item) + 1, updatedAt: Date.now() }), true),
        !isEndless(item) && act('end', 'Bitirdim', () => finish(item), fromSteam),
      ], act('flip', 'Çevir', () => cards.get(item.id).flip()), h('button', { type: 'button', class: 'g-link', 'data-key': 'edit', onclick: () => actions.edit(item) }, 'Düzenle')));
    if (focused) now.querySelector(`[data-key="${focused}"]`)?.focus();
  }

  function finish(item) {
    leaving.add(item.id);
    cards.get(item.id)?.flip(false);
    actions.change(item, { status: 'done', finishedAt: today(), updatedAt: Date.now() });
  }
  function put(item) {
    leaving.delete(item.id);
    update(list);
    const pocket = pockets.get(item.id);
    pocket?.el.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
    actions.say(`“${item.title}” albümüne girdi.`);
  }

  /* ---------- Deste ---------- */
  function drawDeck() {
    const n = planned().length;
    const layers = Math.min(n, 5);
    pile.innerHTML = Array.from({ length: layers }, (_, i) => {
      const k = layers - 1 - i;
      return `<i style="transform:translate(${k * 5}px,${k * 6}px) rotate(${k * 1.4}deg)">${BACK}</i>`;
    }).join('') || '<i class="empty"></i>';
    pile.disabled = !n;
    drawButton.disabled = !n;
    deckButton.hidden = !n;
    deckLine.textContent = n ? `${n} oyun seni bekliyor.${n > 1 ? ' Karar veremezsen deste seçsin.' : ''}` : 'Oynamak istediklerini buraya koy.';
  }

  /** Desteden rastgele bir kart masaya uçar ve havada döner. */
  function draw() {
    const deck = planned();
    if (!deck.length) return;
    const item = deck[Math.floor(Math.random() * deck.length)];
    fan.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    const from = pile.getBoundingClientRect();
    selected = item.id;
    actions.change(item, { status: 'active', updatedAt: Date.now() });
    const card = cards.get(item.id);
    if (!card || calm.matches) return;
    const slot = card.el.parentElement;
    const to = slot.getBoundingClientRect();
    slot.style.zIndex = 20;
    const timing = { duration: 750, easing: MOVE };
    slot.animate([{ transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px,${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width})` }, { transform: 'none' }], timing);
    const cover = h('span', { class: 'gc-sleeve' });
    cover.innerHTML = BACK;
    card.rear.append(cover);
    card.body.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0)' }], timing).finished.catch(() => {}).then(() => { cover.remove(); slot.style.zIndex = 9; layout(); });
  }

  /** Destedeki kartların listesi: belli bir oyunu seçmek ya da düzenlemek için. */
  function openDeck() {
    const rows = h('ul', { class: 'g-rows' }, planned().map((item) => h('li', {},
      h('span', { class: 'g-thumb' }, picture(item)),
      h('span', { class: 'g-name' }, h('strong', {}, item.title), h('span', {}, item.genre)),
      h('span', { class: 'g-acts' },
        h('button', { type: 'button', class: 'g-btn small', onclick: () => { dialog.close(); actions.edit(item); } }, 'Düzenle'),
        h('button', { type: 'button', class: 'g-btn small main', onclick: () => { dialog.close(); selected = item.id; actions.change(item, { status: 'active', updatedAt: Date.now() }); } }, 'Masaya al')))));
    const dialog = h('dialog', { class: 'g-dialog', 'aria-labelledby': 'deck-title', onclose: () => dialog.remove(), onclick: (e) => { if (e.target === dialog) dialog.close(); } },
      h('div', { class: 'g-sheet' }, h('div', { class: 'g-head' }, h('h2', { id: 'deck-title' }, 'Desten'), h('button', { type: 'button', class: 'g-close', 'aria-label': 'Kapat', onclick: () => dialog.close() }, '×')), rows));
    document.body.append(dialog);
    showDialog(dialog);
  }

  /* ---------- Albüm ---------- */
  function drawAlbum() {
    const done = list.filter((i) => i.status === 'done' && !leaving.has(i.id))
      .sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? '') || b.updatedAt - a.updatedAt);
    const shown = showAll ? done : done.slice(0, ALBUM_FIRST);
    const ids = new Set(shown.map((i) => i.id));
    for (const id of pockets.keys()) if (!ids.has(id)) pockets.delete(id);
    const cells = shown.map((item) => {
      if (!pockets.has(item.id)) { const card = createCard(() => card.flip()); pockets.set(item.id, card); }
      const card = pockets.get(item.id);
      card.paint(item);
      return h('li', { class: 'pocket' }, card.el,
        h('button', { type: 'button', class: 'cap', 'aria-label': `${item.title}, düzenle`, onclick: () => actions.edit(item) },
          h('strong', {}, item.title), h('span', {}, `${hoursText(hoursOf(item))} saat`)));
    });
    page.replaceChildren(h('ul', {}, cells, shown.length === done.length && h('li', { class: 'pocket empty' }, done.length ? 'Sıradaki bitirdiğin oyun buraya gelecek' : 'Bitirdiğin ilk oyun buraya gelecek')));
    more.hidden = shown.length === done.length;
    albumLine.textContent = done.length ? `${done.length} oyun bitti, ${hoursText(done.reduce((sum, i) => sum + hoursOf(i), 0))} saat` : '';
  }

  /* ---------- Pencereler ---------- */
  function add() { openGameAdd({ actions, items: () => list, library: () => library, links }); }
  function links() { link = openGameLinks({ library: () => library, code: () => code, add, onclose: () => { link = null; } }); }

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

  /** Telefonda ışık, sayfa kaydıkça kartların üstünde gezer. */
  function shine() {
    let n = 0;
    for (const { el } of [...cards.values(), ...pockets.values()]) {
      n++;
      if (el.classList.contains('live')) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      el.style.setProperty('--my', Math.round(100 - ((r.top + r.height / 2) / innerHeight) * 100));
      el.style.setProperty('--mx', 18 + ((n * 29) % 70));
    }
  }

  // Parmakla sağa sola kaydırınca sıradaki kart öne gelir.
  let touch = null;
  fan.addEventListener('touchstart', (e) => { touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  fan.addEventListener('touchend', (e) => {
    if (!touch) return;
    const [dx, dy] = [e.changedTouches[0].clientX - touch.x, e.changedTouches[0].clientY - touch.y];
    touch = null;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    e.preventDefault(); // Kaydırma dokunuş sayılıp kartı çevirmesin.
    turn(dx < 0 ? 1 : -1);
  });

  const news = createNews({ links });
  const tabs = [['', 'Kartlarım'], ['/haberler', 'Haberler']].map(([path, label]) => h('a', { href: `#video-oyunu${path}` }, label));
  const cardsView = h('div', {},
    h('main', { class: 'mat' },
      h('div', { class: 'table' },
        h('div', { class: 'who' }, h('h1', {}, 'Video ', h('br', {}), 'Oyunu'), now),
        fan,
        h('div', { class: 'deck' }, pile, h('h3', {}, 'Sıradakiler'), deckLine, drawButton, deckButton))),
    h('section', { class: 'album' }, h('div', { class: 'album-head' }, h('h2', {}, 'Albümüm'), albumLine), page, more));
  const el = h('div', { class: 'games' },
    h('header', { class: 'mat-bar' }, h('a', { class: 'away', href: '#' }, '← Giriş'), h('nav', { class: 'g-tabs', 'aria-label': 'Bölümler' }, tabs),
      linkButton, h('button', { type: 'button', class: 'g-btn main', onclick: add }, 'Oyun ekle')),
    cardsView, news.el);

  let tab = '';
  function open(next) {
    tab = next;
    cardsView.hidden = tab === 'haberler';
    news.el.hidden = tab !== 'haberler';
    tabs.forEach((a, i) => { if ((i === 1) === (tab === 'haberler')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }

  function update(items) {
    list = items.filter((i) => i.type === 'oyun');
    drawTable();
    drawNow();
    drawDeck();
    drawAlbum();
    shine();
    if (tab === 'haberler') news.update(list, library);
    const ahead = library?.games ? syncHours(list, hoursById(library)) : [];
    if (ahead.length) queueMicrotask(() => actions.sync(ahead));
  }

  let shown = false;
  let connected = null;
  return {
    el,
    update(items, user, tab = '') {
      open(tab);
      if (!shown) {
        shown = true;
        addEventListener('scroll', shine, { passive: true });
        addEventListener('resize', layout);
        if (connected !== user) { connected = user; connect(user); }
      }
      update(items);
    },
    /** Sayfadan çıkınca: masada bekleyen bitmiş kartlar albüme geçer, dinleyiciler kapanır. */
    leave() {
      if (!shown) return;
      shown = false;
      connected = null;
      leaving.clear();
      removeEventListener('scroll', shine);
      removeEventListener('resize', layout);
    },
  };
}
