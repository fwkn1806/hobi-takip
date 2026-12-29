import '@fontsource/kaushan-script/latin-400.css';
import '@fontsource/kaushan-script/latin-ext-400.css';
import '@fontsource-variable/faustina';
import './manga.css';
import { h } from './dom.js';
import { icon } from './manga-parts.js';
import { createMine } from './manga-mine.js';
import { createDiscover } from './manga-discover.js';
import { createProfile } from './manga-profile.js';
import { createCatalog } from './manga-catalog.js';
import { WU } from './wulin.js';
import { loadTurkish } from './turkish.js';
import { loadLatest } from './latest.js';

/** Bölümler: adres ve ad. */
export const TABS = {
  kesfet: ['#manga', 'Keşfet'],
  serilerim: ['#manga/serilerim', 'Serilerim'],
  profil: ['#manga/profil', 'Profil'],
  arsiv: ['#manga/arsiv', 'Arşiv'],
};

/** Kırmızı mühür ve sayfanın adı; giriş sayfasına döner. */
function brand() {
  const seal = h('span', { class: 'brand-seal', 'aria-hidden': 'true' });
  seal.innerHTML = `<svg viewBox="0 0 1000 1000"><path d="${WU}"/></svg>`;
  return h('a', { class: 'brand', href: '#', 'aria-label': 'Manga, giriş sayfasına dön' }, icon('geri'), seal, h('span', {}, 'Manga'));
}

/** Manga sayfası bir kez kurulur; bölüm değişince ve veri geldikçe update() çağrılır. */
export function createManga(actions) {
  let list = [];
  let logs = [];
  // Seri penceresinin ihtiyaç duyduğu ortak kapı: listen, işlemler ve etikete göre gezinme.
  const nav = { actions, items: () => list, browse(tag) { views.arsiv.pick(tag); location.hash = TABS.arsiv[0]; } };
  const views = { kesfet: createDiscover(nav), serilerim: createMine(actions), profil: createProfile(actions), arsiv: createCatalog(nav) };
  const links = Object.fromEntries(Object.entries(TABS).map(([k, [href, label]]) => [k, h('a', { href }, icon(k), h('span', {}, label))]));
  const main = h('main', {});
  let open = null;
  const redraw = () => { if (open) views[open].update(list, logs); };

  // Büyüteç Serilerim'de kendi listeni, öteki bölümlerde bütün arşivi arar.
  const search = h('button', { type: 'button', class: 'search-open', 'aria-label': 'Ara', onclick: () => {
    if (open === 'serilerim' && views.serilerim.search()) return;
    if (open !== 'arsiv') location.hash = TABS.arsiv[0];
    setTimeout(() => views.arsiv.search(), open === 'arsiv' ? 0 : 60);
  } }, icon('ara'));

  const el = h('div', { class: 'manga' },
    h('header', { class: 'manga-top' }, brand(), h('i', { class: 'gold-line', 'aria-hidden': 'true' }),
      h('nav', { class: 'manga-nav', 'aria-label': 'Manga bölümleri' }, Object.values(links)), search),
    main);

  return {
    el,
    update(items, tab, readingLogs = []) {
      list = items.filter((i) => i.type === 'kitap');
      logs = readingLogs;
      views[tab].update(list, logs);
      if (tab === open) return;
      open = tab;
      el.dataset.tab = tab;
      for (const [k, a] of Object.entries(links)) k === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
      loadTurkish().then((fresh) => { if (fresh) redraw(); });
      if (tab !== 'arsiv') loadLatest(list.filter((i) => i.status === 'active'), redraw);
      if (views[tab].open) { views[tab].open(); views[tab].update(list, logs); }
      main.replaceChildren(views[tab].el);
    },
    /** Sayfadan çıkıldığında çağrılır; dönüşte sıra yenilenir. */
    leave() { open = null; },
  };
}
