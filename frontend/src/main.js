import './style.css';
import { h, showDialog } from './dom.js';
import { TYPES, STATUSES, normalizeItem, filterItems, today } from './model.js';
import { computeStats, FINISHED, finishedYears } from './stats.js';
import { timelineChart, genreChart, hideTip } from './charts.js';
import { createStore } from './store.js';
import { createMusic } from './music.js';
import { openSongForm } from './music-form.js';
import { openMusicLinks } from './music-links.js';
import { loadMusic } from './music-data.js';
import { withPlaylist } from './music-model.js';
import { accountCode } from './games-data.js';
import { openTablePicker } from './games-table.js';
import { createHome } from './home.js';
import { createManga, TABS } from './manga.js';
import { openMangaForm } from './manga-form.js';
import { createGames, GAME_TABS } from './games.js';
import { openGameForm } from './games-form.js';
import { gameTags, writeTable } from './games-model.js';
import { lastChapter } from './latest.js';
import { missingFields } from './catalog.js';
import { addReading, isLog, mergeLog, readBetween, setDay } from './reading-log.js';

const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
const fmt = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });

const state = {
  user: undefined, // undefined: bekleniyor, null: giriş yapılmamış
  items: null,
  logs: [], // Okuma günlüğü kayıtları; rafta görünmez, yalnızca manga profilindeki takvimi besler
  music: null, // Çalma listesinden gelen şarkılar ve bağlantının durumu; yüklenene kadar null
  type: 'all', status: 'all', query: '', sort: 'new', period: 'all',
};
let store;
let code = ''; // Şifreli dosyaları açan hesap kodu

/** Kendi kayıtların ve çalma listendeki şarkılar. Aynı veri için hep aynı dizi döner. */
function everything() {
  const { items, music } = state;
  if (everything.items !== items || everything.music !== music) Object.assign(everything, { items, music, all: withPlaylist(items, music?.songs) });
  return everything.all;
}

/* ---------- Bildirim ---------- */
let toastTimer;
function toast(message, action) {
  clearTimeout(toastTimer);
  toastEl.replaceChildren(h('span', {}, message),
    action ? h('button', { type: 'button', onclick: () => { toastEl.replaceChildren(); action.run(); } }, action.label) : '');
  toastTimer = setTimeout(() => toastEl.replaceChildren(), action ? 8000 : 4000);
}
function fail(err) {
  console.error(err);
  toast(err?.code === 'permission-denied'
    ? 'Firestore erişime izin vermedi. Güvenlik kurallarını yayınladığından emin ol.'
    : 'İşlem tamamlanamadı. Bağlantını kontrol edip tekrar dene.');
}
// Çevrimdışıyken bulut yazması bağlantı gelene kadar bekler; arayüz onu beklemez.
const save = (items) => store.save(items).then((result) => {
  if (result !== 'trimmed' || save.warned) return;
  save.warned = true;
  toast('Kaydedildi, ama kapak ve etiketler saklanamadı. Firebase’de yeni güvenlik kurallarını yayınla.');
}).catch(fail);

/* ---------- Kayıt formu ---------- */
const ownForm = {
  save(item, isNew) {
    // Kaydın ekranda hemen değişmesi için buluttan dönmesi beklenmez.
    const log = item.type === 'kitap' && !isNew ? logReading(readBetween(state.items.find((i) => i.id === item.id), item)) : [];
    state.items = isNew ? [...state.items, item] : state.items.map((i) => (i.id === item.id ? item : i));
    render();
    save([item, ...log]);
    toast(isNew ? `“${item.title}” ${item.type === 'oyun' ? PLACED[item.status] : 'listene eklendi'}.` : 'Kaydedildi.');
  },
  remove: (item) => removeItem(item),
};
/** Kaydı açar. Her hobinin kendi penceresi vardır. */
function openForm(item, type = item?.type ?? (state.type === 'all' ? 'kitap' : state.type), title = '') {
  if (type === 'kitap') openMangaForm(item, item ? ownForm : { ...ownForm, swap: (next, name) => openForm(undefined, next, name) }, title);
  else if (type === 'oyun') openGameForm(item, ownForm, { title });
  else openSongForm(item, songActions, { title });
}

function removeItem(item) {
  store.remove(item.id).catch(fail);
  toast(`“${item.title}” silindi.`, { label: 'Geri al', run: () => save([item]) });
}

/* ---------- Yedek ---------- */
function exportData() {
  const url = URL.createObjectURL(new Blob([JSON.stringify([...state.items, ...state.logs], null, 2)], { type: 'application/json' }));
  h('a', { href: url, download: `hobi-takip-${today()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function importData() {
  const input = h('input', { type: 'file', accept: 'application/json,.json' });
  input.addEventListener('change', async () => {
    try {
      const list = JSON.parse(await input.files[0].text());
      const items = Array.isArray(list) ? list.map(normalizeItem).filter(Boolean) : [];
      if (!items.length) { toast('Bu dosyada geçerli kayıt bulunamadı.'); return; }
      const shown = items.filter((i) => !isLog(i));
      save([...shown, ...items.filter(isLog).map((log) => mergeLog(state.logs, log)).filter(Boolean)]);
      const skipped = list.length - items.length;
      toast(`${shown.length} kayıt yüklendi.${skipped ? ` ${skipped} geçersiz kayıt atlandı.` : ''}`);
    } catch {
      toast('Dosya okunamadı. Buradan indirdiğin yedek dosyasını seç.');
    }
  });
  input.click();
}

/* ---------- Raf ---------- */
function shade(title) {
  let n = 0;
  for (const c of title) n = (n * 31 + c.codePointAt(0)) >>> 0;
  return n % 4;
}

function card(item) {
  const t = TYPES[item.type];
  const pct = item.status === 'active' && item.total ? Math.min(100, Math.round(((item.progress ?? 0) / item.total) * 100)) : null;
  let detail = t.status[item.status];
  if (pct !== null) detail += `, %${pct}`;
  else if (item.type === 'oyun' && item.progress) detail = `${fmt.format(item.progress)} saat`;
  else if (item.type === 'kitap' && item.status === 'active' && item.progress) detail = `${item.progress}. bölüm`;
  return h('li', {}, h('button', { type: 'button', class: 'item', onclick: () => openForm(item) },
    h('span', { class: `cover c-${item.type} s-${shade(item.title)}` },
      h('span', { class: 'cover-title' }, item.title),
      h('span', { class: 'cover-by' }, item.creator),
      pct !== null && h('span', { class: 'cover-progress' }, h('i', { style: `width:${pct}%` }))),
    h('span', { class: 'meta' },
      h('span', {}, detail),
      item.rating > 0 && h('span', { class: 'stars', role: 'img', 'aria-label': `10 üzerinden ${item.rating}` }, `★ ${item.rating} / 10`))));
}

function shelfView() {
  const results = h('div', {});
  const pills = (name, options) => h('div', { class: 'pills', role: 'group', 'aria-label': name === 'type' ? 'Hobi' : 'Durum' },
    options.map(([v, label]) => h('button', {
      type: 'button', 'aria-pressed': String(state[name] === v),
      onclick: (e) => {
        state[name] = v;
        // Kendi sayfası olan hobi rafta yalnızca süzülür, adres rafta kalır.
        if (name === 'type') history.replaceState(null, '', '#raf');
        for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        draw();
      },
    }, label)));

  function draw() {
    const all = everything();
    const list = filterItems(all, state);
    if (!all.length) {
      results.replaceChildren(h('div', { class: 'empty' },
        h('h2', {}, 'Rafın boş'),
        h('p', {}, 'Okuduğun bir mangayı, oynadığın bir video oyununu veya sevdiğin bir şarkıyı ekleyerek başla.'),
        h('button', { type: 'button', class: 'primary', onclick: () => openForm() }, 'İlk kaydı ekle')));
    } else if (!list.length) {
      const untouched = state.type !== 'all' && !all.some((i) => i.type === state.type);
      results.replaceChildren(h('div', { class: 'empty' },
        h('p', {}, untouched ? 'Bu hobide henüz kayıt yok.' : 'Bu filtrelere uyan kayıt yok.'),
        untouched && h('button', { type: 'button', class: 'primary', onclick: () => openForm() }, 'İlk kaydı ekle')));
    } else if (state.status === 'all') {
      results.replaceChildren(...Object.entries(STATUSES).flatMap(([s, label]) => {
        const group = list.filter((i) => i.status === s);
        return group.length ? [h('section', {}, h('h2', {}, label, h('small', {}, ` ${group.length}`)), h('ul', { class: 'shelf' }, group.map(card)))] : [];
      }));
    } else {
      results.replaceChildren(h('ul', { class: 'shelf' }, list.map(card)));
    }
  }
  draw();

  const sort = h('select', { 'aria-label': 'Sıralama', onchange: (e) => { state.sort = e.target.value; draw(); } },
    [['new', 'Son eklenen'], ['title', 'Ada göre'], ['rating', 'Puana göre']]
      .map(([v, l]) => h('option', { value: v, selected: state.sort === v }, l)));

  return h('main', {},
    everything().length > 0 && h('div', { class: 'filters' },
      pills('type', [['all', 'Hepsi'], ...Object.entries(TYPES).map(([k, t]) => [k, t.plural])]),
      pills('status', [['all', 'Tüm durumlar'], ...Object.entries(STATUSES)]),
      h('div', { class: 'find' },
        h('input', { type: 'search', placeholder: 'Ad, kişi veya tür ara', 'aria-label': 'Ara', value: state.query, oninput: (e) => { state.query = e.target.value; draw(); } }),
        sort)),
    results);
}

/* ---------- İstatistik ---------- */
function statsView() {
  const years = finishedYears(everything());
  if (state.period !== 'all' && !years.includes(state.period)) state.period = 'all';
  const s = computeStats(everything(), state.period);
  const tile = (value, label) => h('div', { class: 'tile' }, h('dt', {}, label), h('dd', {}, value));

  const select = h('select', { id: 'period', onchange: (e) => { state.period = e.target.value; render(); document.getElementById('period')?.focus(); } },
    [['all', 'Tüm zamanlar'], ...years.map((y) => [y, y])].map(([v, l]) => h('option', { value: v, selected: v === state.period }, l)));

  if (!s.total && !s.counts.muzik) {
    return h('main', {}, h('div', { class: 'empty' },
      h('h2', {}, 'Henüz istatistik yok'),
      h('p', {}, 'Bir manga ya da oyun bitirdiğinde, galaksine şarkı eklediğinde istatistikler burada görünür.')));
  }

  const width = Math.max(280, Math.min(app.clientWidth, 1080) - (innerWidth < 640 ? 64 : 96));
  return h('main', { class: 'stats' },
    h('label', { class: 'period' }, h('span', {}, 'Dönem'), select),
    h('dl', { class: 'tiles' },
      tile(fmt.format(s.counts.kitap), 'Okunan manga'),
      tile(fmt.format(s.counts.oyun), 'Bitirilen video oyunu'),
      tile(fmt.format(s.counts.muzik), 'Eklenen şarkı'),
      tile(fmt.format(s.chapters), 'Okunan bölüm'),
      tile(fmt.format(s.hours), 'Biten oyunlarda saat'),
      tile(s.avgRating === null ? '–' : s.avgRating.toFixed(1).replace('.0', ''), 'Ortalama puan (10 üzerinden)')),
    s.total > 0 && s.timeline.length > 0 && h('section', { class: 'panel' },
      h('h2', {}, state.period === 'all' ? 'Yıllara göre bitenler' : `${state.period} yılında aylara göre bitenler`),
      timelineChart(s.timeline, width, FINISHED, 'Zamana göre biten kayıtlar'),
      s.undated > 0 && h('p', { class: 'hint' }, `Bitiş tarihi olmayan ${s.undated} kayıt bu grafikte yer almıyor.`)),
    s.counts.muzik > 0 && h('section', { class: 'panel' },
      h('h2', {}, state.period === 'all' ? 'Yıllara göre eklediğin şarkılar' : `${state.period} yılında aylara göre eklediğin şarkılar`),
      timelineChart(s.songs, width, ['muzik'], 'Zamana göre eklenen şarkılar')),
    s.genres.length > 0 && h('section', { class: 'panel' }, h('h2', {}, 'En çok bitirdiğin türler'), genreChart(s.genres)));
}

/* ---------- Sayfa ---------- */
async function signIn() {
  if (!store?.signIn) return false;
  try {
    await store.signIn();
    return true;
  } catch (e) {
    if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) return false;
    console.error(e);
    toast(e.code === 'auth/popup-blocked' ? 'Tarayıcı giriş penceresini engelledi. Açılır pencerelere izin ver.' : `Giriş yapılamadı (${e.code ?? 'bilinmeyen hata'}).`);
    return false;
  }
}

function go(hash) {
  if (location.hash === hash) navigate();
  else location.hash = hash;
}
function navigate() {
  route = readRoute();
  render();
  scrollTo(0, 0);
}

/* ---------- Manga sayfası ---------- */
let bumped = null;
/** Değişikliği beklemeden gösterir, arkada kaydeder; art arda dokunuşlar üst üste sayılır. */
function change(item, patch, read = 0) {
  const next = normalizeItem({ ...item, ...patch });
  // Yalnızca bölüm değişince sayı kısa bir an büyür.
  bumped = Object.hasOwn(patch, 'progress') ? next.id : null;
  clearTimeout(change.timer);
  change.timer = setTimeout(() => { bumped = null; }, 220);
  put([next], logReading(read));
  return next;
}
/** Okunan bölümleri bugünün hanesine yazar; kaydedilecek günlük kaydını döner. */
function logReading(by) {
  return keepLog(by ? addReading(state.logs, by) : null);
}
function keepLog(log) {
  if (!log) return [];
  state.logs = [...state.logs.filter((l) => l.id !== log.id), log];
  return [log];
}
function put(items, logs = []) {
  const next = new Map(items.map((i) => [i.id, i]));
  state.items = state.items.map((i) => next.get(i.id) ?? i);
  render();
  save([...items, ...logs]);
}
/** Katalogdan eklenen bilgileri geri alır; bu arada okunan bölümlere dokunmaz. */
function unlink(before) {
  const now = new Map(state.items.map((i) => [i.id, i]));
  put(before.filter((i) => now.has(i.id)).map(({ id, source, kind, cover, tags, creator, genre, total }) => normalizeItem({ ...now.get(id), source, kind, cover, tags, creator, genre, total })));
}
const mangaActions = {
  get bumped() { return bumped; },
  add: () => openMangaForm(undefined, ownForm),
  edit: (item) => openForm(item),
  addSeries(fields) {
    const item = normalizeItem({ ...fields, type: 'kitap', finishedAt: null });
    state.items = [...state.items, item];
    render();
    save([item]);
    toast(`“${item.title}” listene eklendi.`, { label: 'Geri al', run: () => store.remove(item.id).catch(fail) });
  },
  enrich(item, series) {
    change(item, missingFields(item, series));
    toast(`“${item.title}” için kapak ve bilgiler eklendi.`, { label: 'Geri al', run: () => unlink([item]) });
  },
  /** Toplu kapak getirmede tek kaydı doldurur. Kayıt bu arada silindiyse ya da bağlandıysa null döner. */
  fill(id, series) {
    const item = state.items?.find((i) => i.id === id && !i.source);
    if (item) change(item, missingFields(item, series));
    return item ?? null;
  },
  filled(before) {
    toast(before.length === 1 ? `“${before[0].title}” için kapak ve bilgiler eklendi.` : `${fmt.format(before.length)} serinin kapağı ve bilgileri eklendi.`, { label: 'Geri al', run: () => unlink(before) });
  },
  step(item, by) {
    // 10,5 gibi ara bölümlerden sonra tam sayıya döner.
    const from = item.progress ?? 0;
    const last = lastChapter(item);
    if (by > 0 && last !== null && from >= last) return;
    change(item, { progress: Math.max(0, by > 0 ? Math.floor(from) + 1 : Math.ceil(from) - 1), updatedAt: Date.now() }, by);
  },
  /** Takvimdeki bir günün bölüm sayısını elle düzeltir. */
  setDay(day, n) {
    const log = keepLog(setDay(state.logs, day, n));
    render();
    if (log.length) save(log);
  },
  /** Çıkmamış bir bölümde görünen kaydı son bölüme çeker. */
  fix(item, last) {
    change(item, { progress: last, updatedAt: Date.now() });
    toast(`“${item.title}” ${fmt.format(last)}. bölüme alındı.`, { label: 'Geri al', run: () => change(item, {}) });
  },
  start(item) {
    change(item, { status: 'active', updatedAt: Date.now() });
    toast(`“${item.title}” devam ettiklerine taşındı.`, { label: 'Geri al', run: () => change(item, {}) });
  },
  finish(item) {
    const next = change(item, { status: 'done', finishedAt: today(), updatedAt: Date.now() });
    toast(`“${item.title}” bitti, bitirdiklerine kaldırıldı.`, { label: 'Puan ver', run: () => openMangaForm(next, ownForm, '', { rate: true }) });
  },
};

/* ---------- Video oyunu sayfası ---------- */
const PLACED = { active: 'oynadıklarına eklendi', planned: 'sıraya eklendi', done: 'bitirdiklerine eklendi' };
const gameActions = {
  say: (message) => toast(message),
  edit: (item) => openForm(item),
  create: ({ title, ...known }) => openGameForm(undefined, ownForm, { title, tags: gameTags(known) }),
  change: (item, patch) => change(item, patch),
  put: (items) => { if (items.length) put(items); },
  add(fields) {
    const item = normalizeItem({ ...fields, type: 'oyun', finishedAt: null });
    state.items = [...state.items, item];
    render();
    save([item]);
    toast(`“${item.title}” ${PLACED[item.status]}.`, { label: 'Geri al', run: () => store.remove(item.id).catch(fail) });
  },
  /** Steam'den gelen yeni saatler. */
  sync(items) {
    put(items);
    toast(items.length === 1 ? `“${items[0].title}” Steam’den güncellendi: ${fmt.format(items[0].progress)} saat.` : `${items.length} oyunun saati Steam’den güncellendi.`);
  },
};

/** Giriş sayfasındaki masanın kartlarını seçtirir. */
const arrange = (items, ranked) => openTablePicker({ items, ranked, onsave(cards) {
  gameActions.put(writeTable(state.items.filter((i) => i.type === 'oyun'), cards));
  toast('Masan hazır.');
} });

/* ---------- Müzik sayfası ---------- */
const songActions = {
  say: (message) => toast(message),
  add: () => openForm(undefined, 'muzik'),
  edit: (item) => openForm(item),
  connect: () => openMusicLinks({ music: state.music, code }),
  listed: (id) => !!state.music?.songs?.some((s) => s.id === id),
  has(id) {
    const song = everything().find((i) => i.id === id);
    if (song) toast(`“${song.title}” zaten galaksinde.`);
    return !!song;
  },
  put(item) {
    // Çalma listesindeki şarkıya puan ya da not verilince kendi kaydı oluşur.
    state.items = state.items.some((i) => i.id === item.id) ? state.items.map((i) => (i.id === item.id ? item : i)) : [...state.items, item];
    render();
    save([item]);
  },
  rate(song) {
    // Puanı geri alınan şarkı listedekiyle aynı kaldıysa ayrı kaydına gerek kalmaz.
    const listed = !song.rating && !song.note && state.music?.songs?.find((s) => s.id === song.id);
    if (!listed || ['title', 'creator', 'cover', 'createdAt'].some((k) => listed[k] !== song[k])) { songActions.put(normalizeItem({ ...song, updatedAt: Date.now() })); return; }
    state.items = state.items.filter((i) => i.id !== song.id);
    render();
    store.remove(song.id).catch(fail);
  },
  save(item, isNew) {
    if (isNew) music?.arrive(item);
    songActions.put(item);
    if (!isNew) toast('Kaydedildi.');
    else if (route !== 'muzik') toast(`“${item.title}” galaksine eklendi.`);
  },
  remove: (item) => removeItem(item),
};

/** Adresteki ad sayfayı seçer; hobilerin her birinin kendi sayfası vardır. */
function readRoute() {
  const [name, sub] = location.hash.slice(1).split('/');
  const type = Object.keys(TYPES).find((k) => TYPES[k].slug === name);
  if (type) state.type = type;
  else if (name === 'raf') state.type = 'all';
  if (type === 'kitap') {
    mangaTab = sub === 'seriler' ? 'arsiv' : Object.hasOwn(TABS, sub ?? '') ? sub : 'kesfet'; // Arşivin eski adresi de açılır.
    return 'manga';
  }
  if (type === 'oyun') { gamesTab = Object.hasOwn(GAME_TABS, sub ?? '') ? sub ?? '' : ''; return 'oyun'; }
  if (type === 'muzik') return 'muzik';
  return name === 'raf' ? 'raf' : name === 'istatistik' ? name : 'home';
}

let mangaTab = 'kesfet';
let gamesTab = '';
let route = readRoute();
let home;
let manga;
let games;
let music;
// Sekmedeki simge açık sayfaya göre değişir.
const tabIcon = document.querySelector('link[rel=icon]');
const ICONS = { kitap: './icon-manga.svg', oyun: './icon-oyun.svg', muzik: './icon-muzik.svg' };
/** Yalnızca şarkılar. Kayıtlar değişmediyse hep aynı dizi döner, sahne boşuna yenilenmez. */
function songsOnly() {
  const all = everything();
  if (songsOnly.from !== all) Object.assign(songsOnly, { from: all, list: all.filter((i) => i.type === 'muzik') });
  return songsOnly.list;
}
const themeColors = [...document.querySelectorAll('meta[name=theme-color]')].map((el) => [el, el.content]);

function render() {
  hideTip();
  const onHome = route === 'home' || state.user === null;
  const onManga = !onHome && route === 'manga';
  const onGames = !onHome && route === 'oyun';
  const onMusic = !onHome && route === 'muzik';
  document.body.classList.toggle('is-home', onHome);
  document.body.classList.toggle('is-manga', onManga);
  document.body.classList.toggle('is-oyun', onGames);
  document.body.classList.toggle('is-muzik', onMusic);
  for (const [el, color] of themeColors) el.content = onGames ? '#120d0b' : onMusic ? '#05060a' : onManga ? '#0a111d' : onHome ? '#17263d' : color;
  const icon = (!onHome && route !== 'istatistik' && ICONS[state.type]) || './icon.svg';
  if (tabIcon.getAttribute('href') !== icon) tabIcon.setAttribute('href', icon);
  if (!onManga) manga?.leave();
  if (!onGames) games?.leave();
  if (!onMusic) music?.leave();
  if (onHome) {
    if (!home) {
      home = createHome({ signIn, go, arrange, account: { save: exportData, load: importData, leave: () => store.signOut().catch(fail) } });
      home.el.classList.add('intro');
    }
    home.update({ user: state.user, items: state.items && everything() });
    if (!home.el.isConnected) app.replaceChildren(home.el);
    return;
  }
  home?.el.classList.remove('intro');
  if (!state.user || !state.items) { app.replaceChildren(h('p', { class: 'boot' }, 'Yükleniyor…')); return; }
  if (onManga) {
    manga ??= createManga(mangaActions);
    manga.update(state.items, mangaTab, state.logs);
    if (!manga.el.isConnected) app.replaceChildren(manga.el);
    return;
  }
  if (onGames) {
    games ??= createGames(gameActions);
    if (!games.el.isConnected) app.replaceChildren(games.el);
    games.update(state.items, state.user.id, gamesTab);
    return;
  }
  if (onMusic) {
    music ??= createMusic(songActions);
    if (!music.el.isConnected) app.replaceChildren(music.el);
    music.update(songsOnly(), state.music);
    return;
  }
  const onStats = route === 'istatistik';
  const tab = (href, label, on) => h('a', { href, 'aria-current': on ? 'page' : null, onclick: () => { if (location.hash === href) navigate(); } }, label);
  // Arama kutusunda yazarken veri gelirse odak kaybolmasın.
  const active = document.activeElement;
  const caret = active?.type === 'search' ? active.selectionStart : null;

  app.replaceChildren(
    h('header', {},
      h('h1', {}, h('a', { href: '#' }, h('img', { src: './icon.svg', alt: '', width: 28, height: 28 }), 'Hobi Takip')),
      h('nav', { 'aria-label': 'Sayfalar' }, tab('#', 'Giriş', false), tab('#raf', 'Rafım', !onStats), tab('#istatistik', 'İstatistik', onStats)),
      h('button', { type: 'button', class: 'primary', onclick: () => openForm() }, 'Kayıt ekle')),
    store.mode === 'local' ? h('p', { class: 'notice' }, 'Deneme modu: kayıtlar yalnızca bu tarayıcıda duruyor. Cihazlar arası eşitleme için README’deki Firebase adımlarını tamamla.') : '',
    onStats ? statsView() : shelfView(),
    h('footer', {},
      state.user.name && h('span', {}, state.user.name),
      state.items.length > 0 && h('button', { type: 'button', onclick: exportData }, 'Yedek indir'),
      h('button', { type: 'button', onclick: importData }, 'Yedek yükle'),
      store.signOut && h('button', { type: 'button', onclick: () => store.signOut().catch(fail) }, 'Çıkış yap')));

  if (caret !== null) {
    const s = app.querySelector('input[type=search]');
    s?.focus();
    s?.setSelectionRange(caret, caret);
  }
}

addEventListener('hashchange', navigate);
let lastWidth = innerWidth;
addEventListener('resize', () => {
  if (innerWidth === lastWidth) return;
  lastWidth = innerWidth;
  if (route === 'istatistik') render();
});
addEventListener('scroll', hideTip, { passive: true });

async function loadSongs(userId) {
  const mine = await accountCode(userId);
  const loaded = await loadMusic(mine);
  // Bu arada hesap değiştiyse eskisinin şarkıları gösterilmez.
  if (state.user?.id !== userId) return;
  code = mine;
  state.music = loaded;
  if (state.items) render();
}

render();
createStore().then((s) => {
  store = s;
  store.start({
    onUser(user) {
      Object.assign(state, { user, items: null, logs: [], music: null });
      render();
      if (user) loadSongs(user.id);
    },
    onItems(items) { Object.assign(state, { items: items.filter((i) => !isLog(i)), logs: items.filter(isLog) }); render(); },
    onError(err) { fail(err); state.items ??= []; render(); },
  });
}).catch((err) => {
  console.error(err);
  document.body.classList.remove('is-home', 'is-manga', 'is-oyun', 'is-muzik');
  app.replaceChildren(h('p', { class: 'boot' }, 'Site başlatılamadı. Sayfayı yenile; sürerse src/firebase-config.js değerlerini kontrol et.'));
});
