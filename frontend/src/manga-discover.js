import { coverImg } from './cover.js';
import { h } from './dom.js';
import { KINDS } from './model.js';
import { findMine, searchSeries } from './catalog.js';
import { kindChips } from './manga-catalog.js';
import { errorText, openSeries, seriesCard } from './manga-series.js';
import { byDay, timeAgo } from './manga-stats.js';
import { TURKISH_SOURCES, turkishOf, turkishShort } from './turkish.js';

const fmt = new Intl.NumberFormat('tr-TR');
const STALE = 10 * 60e3;

const KEY = 'hobi-takip:discover';
function remembered() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* bozuksa baştan başlar */ }
  const kinds = Array.isArray(saved.kinds) ? saved.kinds.filter((k) => Object.hasOwn(KINDS, k)) : [];
  return { kinds: kinds.length ? kinds : ['manhwa', 'manhua'], only: { murim: saved.murim === true, mine: false } };
}

/** Keşfet sekmesi: yeni gelen bölümler, altında bu hafta yükselen seriler. */
export function createDiscover(nav) {
  const { kinds, only } = remembered();
  let items = [];
  let feed = null; // { checkedAt, events }
  let feedError = null;
  let rising = null;
  let loadedAt = 0;
  let risingFor = '';
  let shown = 30;

  const news = h('div', { class: 'news' });
  const trend = h('div', {});

  function matches(e) {
    return kinds.includes(e.kind) && (!only.murim || e.tags.includes('Murim') || e.tags.includes('Wuxia')) && (!only.mine || findMine(items, e));
  }

  function eventRow(e) {
    const mine = findMine(items, e);
    const count = e.chapter - e.from;
    const turkish = turkishOf(e);
    return h('li', {}, h('button', { type: 'button', class: 'news-row', 'data-key': `event-${e.id}-${e.at}`, onclick: () => openSeries(e, nav) },
      e.cover ? coverImg(e.cover, 82) : h('span', { class: 'no-cover' }),
      h('span', { class: 'news-text' },
        h('strong', {}, e.title),
        h('span', { class: 'news-chapter' }, count > 1 ? `${fmt.format(Math.floor(e.from) + 1)}-${fmt.format(e.chapter)}. bölümler` : `${fmt.format(e.chapter)}. bölüm`),
        h('span', { class: 'news-meta' }, `${KINDS[e.kind]}, ${timeAgo(e.at)}`),
        turkish && h('span', { class: 'news-meta tr' }, turkishShort(turkish)),
        mine && h('span', { class: 'news-mine' }, mine.status === 'active' ? `Sen ${fmt.format(mine.progress ?? 0)}. bölümdesin` : 'Listende'))));
  }

  function drawNews() {
    if (feedError) { news.replaceChildren(h('p', { class: 'blank' }, 'Yeni bölümler yüklenemedi. Bağlantını kontrol edip sayfayı yenile.')); return; }
    if (!feed) { news.replaceChildren(h('p', { class: 'blank' }, 'Yeni bölümler geliyor…')); return; }
    const list = feed.events.filter(matches);
    const checked = feed.checkedAt ? `Birkaç saatte bir yenilenir, son bakış ${timeAgo(feed.checkedAt)}.` : '';
    if (!list.length) {
      news.replaceChildren(h('p', { class: 'blank' }, only.mine ? 'Listendeki serilere yeni bölüm gelmedi. ' : only.murim ? 'Yeni murim bölümü henüz yok. ' : 'Henüz yeni bölüm yok. ', checked));
      return;
    }
    news.replaceChildren(
      ...byDay(list.slice(0, shown)).map(([label, events]) => h('section', {}, h('h2', {}, label), h('ul', { class: 'news-list' }, events.map(eventRow)))),
      list.length > shown ? h('button', { type: 'button', class: 'line-btn', onclick: () => { shown += 30; drawNews(); } }, 'Daha fazla göster') : '',
      h('p', { class: 'credit' }, `${checked} Bölüm sayıları: `, h('a', { href: 'https://mangabaka.org', target: '_blank', rel: 'noopener' }, 'MangaBaka'), `. Türkçe çeviriler: ${TURKISH_SOURCES}.`));
  }

  function drawTrend() {
    if (!rising) return;
    trend.replaceChildren(h('section', { 'aria-labelledby': 'm-trend' }, h('h2', { id: 'm-trend' }, 'Bu hafta yükselenler'),
      rising.error ? h('p', { class: 'blank' }, errorText(rising.error))
        : rising.list.length ? h('ul', { class: 'covers' }, rising.list.map((s) => seriesCard(s, items, (x) => openSeries(x, nav))))
        : h('p', { class: 'blank' }, 'Bu seçime uyan seri yok.')));
  }
  function draw() {
    drawNews();
    drawTrend();
  }

  async function loadFeed() {
    try {
      const res = await fetch('./data/new-chapters.json', { cache: 'no-cache' });
      // Bilgisayarda denerken bu dosya yoktur; yerine 404 ya da sayfanın kendisi gelir.
      const missing = res.status === 404 || res.headers.get('content-type')?.includes('html');
      if (!missing && !res.ok) throw new Error(`Yeni bölümler ${res.status}`);
      feed = missing ? { checkedAt: null, events: [] } : await res.json();
      feedError = null;
    } catch (e) {
      console.error(e);
      feedError = e;
    }
    drawNews();
  }
  async function loadTrend() {
    const key = risingFor = `${[...kinds].sort()}|${only.murim}`;
    let next;
    try {
      next = await searchSeries({ kinds, tags: only.murim ? ['Murim'] : [], sort: 'trending_7d', limit: 12 });
    } catch (e) {
      console.error(e);
      next = { error: e };
    }
    if (key !== risingFor) return;
    rising = next;
    drawTrend();
  }

  function remember() {
    try { localStorage.setItem(KEY, JSON.stringify({ kinds, murim: only.murim })); } catch { /* saklanamazsa önemli değil */ }
  }
  const switcher = (name, label) => h('button', { type: 'button', 'aria-pressed': String(only[name]), onclick: (e) => {
    only[name] = !only[name];
    e.currentTarget.setAttribute('aria-pressed', String(only[name]));
    shown = 30;
    remember();
    drawNews();
    if (name === 'murim') loadTrend();
  } }, label);

  return {
    el: h('div', { class: 'parts' },
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Süzgeç' }, kindChips(kinds, () => { shown = 30; remember(); drawNews(); loadTrend(); }), switcher('murim', 'Murim'), switcher('mine', 'Yalnızca serilerim')),
      news, trend),
    update(list) { items = list; draw(); },
    open() {
      if (Date.now() - loadedAt < STALE) return;
      loadedAt = Date.now();
      loadFeed();
      loadTrend();
    },
  };
}
