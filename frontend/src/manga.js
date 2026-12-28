import '@fontsource/protest-revolution/latin-400.css';
import '@fontsource/protest-revolution/latin-ext-400.css';
import './manga.css';
import { h } from './dom.js';
import { mangaStats, rankOf } from './manga-stats.js';
import { createMine } from './manga-mine.js';
import { createDiscover } from './manga-discover.js';
import { createCatalog } from './manga-catalog.js';
import { nightScene } from './ink.js';
import { LIN, WU } from './wulin.js';
import { loadTurkish } from './turkish.js';
import { loadLatest } from './latest.js';

const fmt = new Intl.NumberFormat('tr-TR');

/** Sekmeler: adres, ad ve başlığın altındaki cümle. */
export const TABS = {
  kesfet: ['#manga', 'Keşfet', 'Yeni gelen bölümler, en yenisi başta.'],
  serilerim: ['#manga/serilerim', 'Serilerim', null],
  seriler: ['#manga/seriler', 'Seriler', 'Aradığını bul, listene ekle.'],
};

function calligraphy() {
  const el = h('div', { class: 'wulin', 'aria-hidden': 'true' });
  el.innerHTML = `<svg viewBox="0 0 1000 2000"><path d="${WU}"/><path d="${LIN}" transform="translate(0 980)"/></svg>`;
  return el;
}

/** Manga sayfası bir kez kurulur; sekme değişince ve veri geldikçe update() çağrılır. */
export function createManga(actions) {
  const scene = h('div', { class: 'art', 'aria-hidden': 'true' });
  scene.innerHTML = nightScene();
  let list = [];
  // Seri penceresinin ihtiyaç duyduğu ortak kapı: listen, işlemler ve etikete göre gezinme.
  const nav = { actions, items: () => list, browse(tag) { views.seriler.pick(tag); location.hash = TABS.seriler[0]; } };
  const views = { kesfet: createDiscover(nav), serilerim: createMine(actions), seriler: createCatalog(nav) };
  const links = Object.fromEntries(Object.entries(TABS).map(([k, [href, label]]) => [k, h('a', { href }, label)]));
  const intro = h('div', { class: 'intro' });
  const main = h('main', {});
  let open = null;
  const redraw = () => { if (open) views[open].update(list); };

  function rankBlock() {
    const { chapters } = mangaStats(list);
    const rank = rankOf(chapters);
    return [
      h('p', { class: 'rank' }, 'Murim rütben: ', h('strong', {}, rank.name)),
      h('div', { class: 'qi', 'aria-hidden': 'true' }, h('i', { style: `width:${rank.percent}%` })),
      h('p', { class: 'rank-next' }, `${fmt.format(chapters)} bölüm okudun. `,
        rank.next ? `${rank.next} olmana ${fmt.format(rank.left)} bölüm kaldı.` : 'Murimin zirvesindesin.'),
      h('button', { type: 'button', class: 'seal-btn', 'data-key': 'add', onclick: actions.add }, 'Seri ekle'),
    ];
  }

  return {
    el: h('div', { class: 'manga' },
      h('header', { class: 'murim' }, scene,
        h('div', { class: 'petals', 'aria-hidden': 'true' }, Array.from({ length: 7 }, () => h('i', {}))),
        h('div', { class: 'murim-bar' },
          h('nav', { class: 'away', 'aria-label': 'Sayfalar' }, h('a', { href: '#' }, '← Giriş')),
          h('nav', { class: 'tabs', 'aria-label': 'Manga bölümleri' }, Object.values(links))),
        h('div', { class: 'murim-title' }, calligraphy(), h('div', {}, h('h1', {}, 'Manga'), intro))),
      main),
    update(items, tab) {
      list = items.filter((i) => i.type === 'kitap');
      views[tab].update(list);
      intro.replaceChildren(...(tab === 'serilerim' ? rankBlock() : [h('p', { class: 'rank' }, TABS[tab][2])]));
      if (tab === open) return;
      open = tab;
      for (const [k, a] of Object.entries(links)) k === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
      loadTurkish().then((fresh) => { if (fresh) redraw(); });
      if (tab === 'serilerim') loadLatest(list.filter((i) => i.status === 'active'), redraw);
      if (views[tab].open) { views[tab].open(); views[tab].update(list); }
      main.replaceChildren(views[tab].el);
    },
    /** Sayfadan çıkıldığında çağrılır; dönüşte sıra yenilenir. */
    leave() { open = null; },
  };
}
