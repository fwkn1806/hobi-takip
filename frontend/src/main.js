import './style.css';
import { h, showDialog } from './dom.js';
import { TYPES, STATUSES, normalizeItem, filterItems, today } from './model.js';
import { computeStats, finishedYears } from './stats.js';
import { timelineChart, genreChart, hideTip } from './charts.js';
import { createStore } from './store.js';
import { createHome } from './home.js';
import { createManga, TABS } from './manga.js';
import { openMangaForm } from './manga-form.js';
import { createGames } from './games.js';
import { openGameForm } from './games-form.js';
import { gameTags } from './games-model.js';
import { lastChapter } from './latest.js';
import { missingFields } from './catalog.js';

const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
const fmt = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });

const state = {
  user: undefined, // undefined: bekleniyor, null: giriş yapılmamış
  items: null,
  type: 'all', status: 'all', query: '', sort: 'new', period: 'all',
};
let store;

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
    state.items = isNew ? [...state.items, item] : state.items.map((i) => (i.id === item.id ? item : i));
    render();
    save([item]);
    toast(isNew ? `“${item.title}” ${item.type === 'oyun' ? PLACED[item.status] : 'listene eklendi'}.` : 'Kaydedildi.');
  },
  remove: (item) => removeItem(item),
};
/** Kaydı açar. Mangaların ve oyunların kendi penceresi vardır, müzik ortak formu kullanır. */
function openForm(item, type = item?.type ?? (state.type === 'all' ? 'kitap' : state.type), title = '') {
  if (type === 'kitap') openMangaForm(item, item ? ownForm : { ...ownForm, swap: (next, name) => openForm(undefined, next, name) }, title);
  else if (type === 'oyun') openGameForm(item, ownForm, { title });
  else openPlainForm(item, type, title);
}

function openPlainForm(item, typeKey, title) {
  const field = (label, input, cls) => h('label', { class: `field ${cls ?? ''}` }, h('span', {}, label), input);
  const radios = (name, options, checked, cls) => h('div', { class: cls, role: 'radiogroup' },
    options.map(([v, label]) => h('label', {},
      h('input', { type: 'radio', name, value: v, checked: v === checked }), h('span', {}, label))));

  const dynamic = h('div', { class: 'row' });
  const statusBox = h('div', {});
  const dateBox = h('div', {});
  const creatorLabel = h('span', {});
  const values = { progress: item?.progress ?? '', total: item?.total ?? '', finishedAt: item?.finishedAt ?? '' };

  const form = h('form', { method: 'dialog' },
    h('h2', { id: 'form-title' }, item ? 'Kaydı düzenle' : 'Yeni kayıt'),
    h('fieldset', {}, h('legend', {}, 'Hobi'),
      radios('type', Object.entries(TYPES).map(([k, t]) => [k, t.label]), typeKey, 'segmented')),
    field('Ad', h('input', { name: 'title', required: true, maxlength: 200, autocomplete: 'off', value: item?.title ?? title })),
    h('div', { class: 'row' },
      h('label', { class: 'field' }, creatorLabel, h('input', { name: 'creator', maxlength: 200, autocomplete: 'off', value: item?.creator })),
      field('Tür', h('input', { name: 'genre', maxlength: 60, list: 'genres', autocomplete: 'off', value: item?.genre }))),
    h('datalist', { id: 'genres' }, [...new Set(state.items.map((i) => i.genre).filter(Boolean))].map((g) => h('option', { value: g }))),
    h('fieldset', {}, h('legend', {}, 'Durum'), statusBox),
    dynamic, dateBox,
    h('fieldset', {}, h('legend', {}, 'Puan'),
      radios('rating', [['0', 'Yok'], ...[1, 2, 3, 4, 5].map((n) => [String(n), `${n}`])], String(item?.rating ?? 0), 'segmented')),
    h('label', { class: 'field' }, h('span', {}, 'Not'), (() => {
      const t = h('textarea', { name: 'note', rows: 3, maxlength: 2000 });
      t.value = item?.note ?? '';
      return t;
    })()),
    h('div', { class: 'actions' },
      item && h('button', { type: 'button', class: 'danger', onclick: () => { dialog.close(); removeItem(item); } }, 'Sil'),
      h('button', { type: 'button', class: 'ghost', onclick: () => dialog.close() }, 'Vazgeç'),
      h('button', { type: 'submit', class: 'primary' }, item ? 'Kaydet' : 'Ekle')));

  const picked = (name) => form.querySelector(`input[name="${name}"]:checked`)?.value;
  const remember = (name) => (e) => { values[name] = e.target.value; };

  function drawAmounts() {
    const t = TYPES[picked('type')];
    creatorLabel.textContent = t.creator;
    const num = (name, step) => h('input', {
      name, type: 'number', min: 0, max: 100000, step, inputmode: 'decimal', value: values[name], oninput: remember(name),
    });
    dynamic.replaceChildren(...[
      t.progress && field(t.progress, num('progress', t.total ? 1 : 0.5)),
      t.total && field(t.total, num('total', 1)),
    ].filter(Boolean));
  }
  function drawStatus(current) {
    const options = TYPES[picked('type')].status;
    statusBox.replaceChildren(radios('status', Object.entries(options), Object.hasOwn(options, current) ? current : 'active', 'segmented'));
  }
  function drawDate() {
    dateBox.replaceChildren(picked('status') === 'done'
      ? field('Bitiş tarihi (bilmiyorsan boş bırak)', h('input', { name: 'finishedAt', type: 'date', value: values.finishedAt, oninput: remember('finishedAt') }))
      : '');
  }
  form.addEventListener('change', (e) => {
    if (e.target.name === 'type' && e.target.value !== 'muzik' && !item) { dialog.close(); openForm(undefined, e.target.value, form.elements.title.value); return; }
    if (e.target.name === 'type') { const s = picked('status'); drawStatus(s); drawAmounts(); }
    if (e.target.name === 'status') {
      if (e.target.value === 'done' && !values.finishedAt) values.finishedAt = today();
      drawDate();
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    // Hobi değişmediyse kapak gibi formda görünmeyen bilgiler korunur.
    const base = item?.type === data.type ? item : { id: item?.id, createdAt: item?.createdAt };
    const next = normalizeItem({ ...base, ...data, updatedAt: Date.now() });
    if (!next) { form.elements.title.focus(); return; }
    save([next]);
    dialog.close();
    toast(item ? 'Kaydedildi.' : `“${next.title}” eklendi.`);
  });

  const dialog = h('dialog', { 'aria-labelledby': 'form-title', onclose: () => dialog.remove() }, form);
  drawStatus(item?.status ?? 'planned');
  drawAmounts();
  drawDate();
  document.body.append(dialog);
  showDialog(dialog);
  if (!item) form.elements.title.focus();
}

function removeItem(item) {
  store.remove(item.id).catch(fail);
  toast(`“${item.title}” silindi.`, { label: 'Geri al', run: () => save([item]) });
}

/* ---------- Yedek ---------- */
function exportData() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state.items, null, 2)], { type: 'application/json' }));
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
      save(items);
      const skipped = list.length - items.length;
      toast(`${items.length} kayıt yüklendi.${skipped ? ` ${skipped} geçersiz kayıt atlandı.` : ''}`);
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
      item.rating > 0 && h('span', { class: 'stars', role: 'img', 'aria-label': `5 üzerinden ${item.rating}` }, `★ ${item.rating}`))));
}

function shelfView() {
  const results = h('div', {});
  const pills = (name, options) => h('div', { class: 'pills', role: 'group', 'aria-label': name === 'type' ? 'Hobi' : 'Durum' },
    options.map(([v, label]) => h('button', {
      type: 'button', 'aria-pressed': String(state[name] === v),
      onclick: (e) => {
        state[name] = v;
        // Kendi sayfası olan hobi rafta yalnızca süzülür, adres rafta kalır.
        if (name === 'type') history.replaceState(null, '', v === 'muzik' ? '#muzik' : '#raf');
        for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        draw();
      },
    }, label)));

  function draw() {
    const list = filterItems(state.items, state);
    if (!state.items.length) {
      results.replaceChildren(h('div', { class: 'empty' },
        h('h2', {}, 'Rafın boş'),
        h('p', {}, 'Okuduğun bir mangayı, oynadığın bir video oyununu veya dinlediğin bir albümü ekleyerek başla.'),
        h('button', { type: 'button', class: 'primary', onclick: () => openForm() }, 'İlk kaydı ekle')));
    } else if (!list.length) {
      const untouched = state.type !== 'all' && !state.items.some((i) => i.type === state.type);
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
    state.items.length > 0 && h('div', { class: 'filters' },
      pills('type', [['all', 'Hepsi'], ...Object.entries(TYPES).map(([k, t]) => [k, t.plural])]),
      pills('status', [['all', 'Tüm durumlar'], ...Object.entries(STATUSES)]),
      h('div', { class: 'find' },
        h('input', { type: 'search', placeholder: 'Ad, kişi veya tür ara', 'aria-label': 'Ara', value: state.query, oninput: (e) => { state.query = e.target.value; draw(); } }),
        sort)),
    results);
}

/* ---------- İstatistik ---------- */
function statsView() {
  const years = finishedYears(state.items);
  if (state.period !== 'all' && !years.includes(state.period)) state.period = 'all';
  const s = computeStats(state.items, state.period);
  const tile = (value, label) => h('div', { class: 'tile' }, h('dt', {}, label), h('dd', {}, value));

  const select = h('select', { id: 'period', onchange: (e) => { state.period = e.target.value; render(); document.getElementById('period')?.focus(); } },
    [['all', 'Tüm zamanlar'], ...years.map((y) => [y, y])].map(([v, l]) => h('option', { value: v, selected: v === state.period }, l)));

  if (!s.total) {
    return h('main', {}, h('div', { class: 'empty' },
      h('h2', {}, 'Henüz biten kayıt yok'),
      h('p', {}, 'Bir kaydın durumunu bitti olarak işaretlediğinde istatistikler burada görünür.')));
  }

  const width = Math.max(280, Math.min(app.clientWidth, 1080) - (innerWidth < 640 ? 64 : 96));
  return h('main', { class: 'stats' },
    h('label', { class: 'period' }, h('span', {}, 'Dönem'), select),
    h('dl', { class: 'tiles' },
      tile(fmt.format(s.counts.kitap), 'Okunan manga'),
      tile(fmt.format(s.counts.oyun), 'Bitirilen video oyunu'),
      tile(fmt.format(s.counts.muzik), 'Dinlenen müzik'),
      tile(fmt.format(s.chapters), 'Okunan bölüm'),
      tile(fmt.format(s.hours), 'Biten oyunlarda saat'),
      tile(s.avgRating === null ? '–' : fmt.format(s.avgRating), 'Ortalama puan (5 üzerinden)')),
    s.timeline.length > 0 && h('section', { class: 'panel' },
      h('h2', {}, state.period === 'all' ? 'Yıllara göre bitenler' : `${state.period} yılında aylara göre bitenler`),
      timelineChart(s.timeline, width),
      s.undated > 0 && h('p', { class: 'hint' }, `Bitiş tarihi olmayan ${s.undated} kayıt bu grafikte yer almıyor.`)),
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
function change(item, patch) {
  const next = normalizeItem({ ...item, ...patch });
  // Yalnızca bölüm değişince sayı kısa bir an büyür.
  bumped = Object.hasOwn(patch, 'progress') ? next.id : null;
  clearTimeout(change.timer);
  change.timer = setTimeout(() => { bumped = null; }, 220);
  put([next]);
  return next;
}
function put(items) {
  const next = new Map(items.map((i) => [i.id, i]));
  state.items = state.items.map((i) => next.get(i.id) ?? i);
  render();
  save(items);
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
    change(item, { progress: Math.max(0, by > 0 ? Math.floor(from) + 1 : Math.ceil(from) - 1), updatedAt: Date.now() });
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
    toast(`“${item.title}” bitti, bitirdiklerine kaldırıldı.`, { label: 'Puan ver', run: () => openForm(next) });
  },
};

/* ---------- Video oyunu sayfası ---------- */
const PLACED = { active: 'masana kondu', planned: 'destene girdi', done: 'albümüne girdi' };
const gameActions = {
  say: (message) => toast(message),
  edit: (item) => openForm(item),
  create: ({ title, ...known }) => openGameForm(undefined, ownForm, { title, tags: gameTags(known) }),
  change: (item, patch) => change(item, patch),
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

/** Adresteki ad sayfayı seçer: #manga ve #video-oyunu kendi sayfasını, #muzik rafın o bölümünü açar. */
function readRoute() {
  const [name, sub] = location.hash.slice(1).split('/');
  const type = Object.keys(TYPES).find((k) => TYPES[k].slug === name);
  if (type) state.type = type;
  else if (name === 'raf') state.type = 'all';
  if (type === 'kitap') {
    mangaTab = Object.hasOwn(TABS, sub ?? '') ? sub : 'kesfet';
    return 'manga';
  }
  if (type === 'oyun') { gamesTab = sub === 'haberler' ? sub : ''; return 'oyun'; }
  return type || name === 'raf' ? 'raf' : name === 'istatistik' ? name : 'home';
}

let mangaTab = 'kesfet';
let gamesTab = '';
let route = readRoute();
let home;
let manga;
let games;
// Sekmedeki simge açık sayfaya göre değişir.
const tabIcon = document.querySelector('link[rel=icon]');
const ICONS = { kitap: './icon-manga.svg', oyun: './icon-oyun.svg', muzik: './icon-muzik.svg' };
const themeColors = [...document.querySelectorAll('meta[name=theme-color]')].map((el) => [el, el.content]);

function render() {
  hideTip();
  const onHome = route === 'home' || state.user === null;
  const onManga = !onHome && route === 'manga';
  const onGames = !onHome && route === 'oyun';
  document.body.classList.toggle('is-home', onHome);
  document.body.classList.toggle('is-manga', onManga);
  document.body.classList.toggle('is-oyun', onGames);
  for (const [el, color] of themeColors) el.content = onGames ? '#f4652f' : onHome || onManga ? '#22355f' : color;
  const icon = (!onHome && route !== 'istatistik' && ICONS[state.type]) || './icon.svg';
  if (tabIcon.getAttribute('href') !== icon) tabIcon.setAttribute('href', icon);
  if (!onManga) manga?.leave();
  if (!onGames) games?.leave();
  if (onHome) {
    if (!home) {
      home = createHome({ signIn, go });
      home.el.classList.add('intro');
    }
    home.update(state);
    if (!home.el.isConnected) app.replaceChildren(home.el);
    return;
  }
  home?.el.classList.remove('intro');
  if (!state.user || !state.items) { app.replaceChildren(h('p', { class: 'boot' }, 'Yükleniyor…')); return; }
  if (onManga) {
    manga ??= createManga(mangaActions);
    manga.update(state.items, mangaTab);
    if (!manga.el.isConnected) app.replaceChildren(manga.el);
    return;
  }
  if (onGames) {
    games ??= createGames(gameActions);
    if (!games.el.isConnected) app.replaceChildren(games.el);
    games.update(state.items, state.user.id, gamesTab);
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

render();
createStore().then((s) => {
  store = s;
  store.start({
    onUser(user) { state.user = user; state.items = null; render(); },
    onItems(items) { state.items = items; render(); },
    onError(err) { fail(err); state.items ??= []; render(); },
  });
}).catch((err) => {
  console.error(err);
  document.body.classList.remove('is-home', 'is-manga', 'is-oyun');
  app.replaceChildren(h('p', { class: 'boot' }, 'Site başlatılamadı. Sayfayı yenile; sürerse src/firebase-config.js değerlerini kontrol et.'));
});
