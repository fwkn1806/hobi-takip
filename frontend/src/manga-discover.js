import { coverImg } from './cover.js';
import { h } from './dom.js';
import { ownNews } from './latest.js';
import { KINDS } from './model.js';
import { findMine, searchSeries } from './catalog.js';
import { kindChips } from './manga-catalog.js';
import { errorText, openSeries, seriesCard } from './manga-series.js';
import { byDay, oneRowPerSeries, timeAgo } from './manga-stats.js';
import { loadSummaries } from './summaries.js';
import { TURKISH_SOURCES, turkishOf, turkishShort } from './turkish.js';

const fmt = new Intl.NumberFormat('tr-TR');
const STALE = 10 * 60e3;

const KEY = 'hobi-takip:discover';
// Orijinal: serinin kendi dilindeki son bölümler. Türkçe: çeviri sitelerine eklenen bölümler.
const FEEDS = { tr: ['Türkçe', 'new-chapters-tr.json'], original: ['Orijinal', 'new-chapters.json'] };
function remembered() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* bozuksa baştan başlar */ }
  const kinds = Array.isArray(saved.kinds) ? saved.kinds.filter((k) => Object.hasOwn(KINDS, k)) : [];
  return { kinds: kinds.length ? kinds : ['manhwa', 'manhua'], only: { murim: saved.murim === true, mine: false, human: saved.human === true }, lang: saved.lang === 'original' ? 'original' : 'tr' };
}

/** Keşfet sekmesi: yeni gelen bölümler, altında bu hafta yükselen seriler. */
export function createDiscover(nav) {
  const { kinds, only, lang: savedLang } = remembered();
  let lang = savedLang;
  let items = [];
  const feeds = {}; // tr ve original: { checkedAt, events } ya da { error }
  let rising = null;
  let loadedAt = 0;
  let risingFor = '';
  let shown = 30;

  const news = h('div', { class: 'news' });
  const trend = h('div', {});

  function matches(e) {
    return kinds.includes(e.kind) && (!only.murim || e.tags.includes('Murim') || e.tags.includes('Wuxia')) && (!only.mine || findMine(items, e)) && !(lang === 'tr' && only.human && e.ai);
  }

  function eventRow(e) {
    const mine = findMine(items, e);
    const count = e.chapter - e.from;
    const turkish = lang === 'original' && turkishOf(e);
    const chapters = lang === 'tr' && !e.from ? `Yeni seri, ilk ${fmt.format(e.chapter)} bölüm`
      : count > 1 ? `${fmt.format(Math.floor(e.from) + 1)}-${fmt.format(e.chapter)}. bölümler` : `${fmt.format(e.chapter)}. bölüm`;
    return h('li', {}, h('button', { type: 'button', class: 'news-row', 'data-key': `event-${e.id}-${e.at}`, onclick: () => openSeries(e, nav) },
      e.cover ? coverImg(e.cover, 82) : h('span', { class: 'no-cover' }),
      h('span', { class: 'news-text' },
        h('strong', {}, e.title),
        h('span', { class: 'news-chapter' }, chapters),
        h('span', { class: 'news-meta' }, lang === 'tr' ? `${KINDS[e.kind]}, ${e.site}${e.ai ? ', yapay zekâ çevirisi' : ''}` : `${KINDS[e.kind]}, ${e.own ? 'listenden' : timeAgo(e.at)}`),
        turkish && h('span', { class: 'news-meta tr' }, turkishShort(turkish), turkish.ai && ', yapay zekâ çevirisi'),
        mine && h('span', { class: 'news-mine' }, mine.status === 'active' ? `Sen ${fmt.format(mine.progress ?? 0)}. bölümdesin` : 'Listende'))));
  }

  function drawNews() {
    const feed = feeds[lang];
    if (feed?.error) { news.replaceChildren(h('p', { class: 'blank' }, 'Yeni bölümler yüklenemedi. Bağlantını kontrol edip sayfayı yenile.')); return; }
    if (!feed) { news.replaceChildren(h('p', { class: 'blank' }, 'Yeni bölümler geliyor…')); return; }
    const events = lang === 'tr' ? feed.events : [...feed.events, ...ownNews(items)].sort((a, b) => b.at - a.at);
    const found = events.filter(matches);
    const list = lang === 'tr' ? oneRowPerSeries(found) : found;
    const checked = feed.checkedAt ? `Birkaç saatte bir yenilenir, son bakış ${timeAgo(feed.checkedAt)}.` : '';
    if (!list.length) {
      const what = lang === 'tr' ? 'yeni Türkçe bölüm' : 'yeni bölüm';
      news.replaceChildren(h('p', { class: 'blank' }, only.mine ? `Listendeki serilere ${what} gelmedi. ` : only.murim ? `Murimde henüz ${what} yok. ` : `Henüz ${what} yok. `, checked));
      return;
    }
    news.replaceChildren(
      ...byDay(list.slice(0, shown)).map(([label, events]) => h('section', {}, h('h2', {}, label), h('ul', { class: 'news-list' }, events.map(eventRow)))),
      list.length > shown ? h('button', { type: 'button', class: 'line-btn', onclick: () => { shown += 30; drawNews(); } }, 'Daha fazla göster') : '',
      h('p', { class: 'credit' }, lang === 'tr' ? `${checked} Son yedi günün bölümleri: ${TURKISH_SOURCES}. Seri bilgileri: ` : `${checked} Bölüm sayıları: `,
        h('a', { href: 'https://mangabaka.org', target: '_blank', rel: 'noopener' }, 'MangaBaka'), lang === 'tr' ? '.' : `. Türkçe çeviriler: ${TURKISH_SOURCES}.`));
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

  async function loadFeed(name) {
    try {
      const res = await fetch(`./data/${FEEDS[name][1]}`, { cache: 'no-cache' });
      // Bilgisayarda denerken bu dosya yoktur; yerine 404 ya da sayfanın kendisi gelir.
      const missing = res.status === 404 || res.headers.get('content-type')?.includes('html');
      if (!missing && !res.ok) throw new Error(`Yeni bölümler ${res.status}`);
      feeds[name] = missing ? { checkedAt: null, events: [] } : await res.json();
    } catch (e) {
      console.error(e);
      feeds[name] = { error: e };
    }
    if (name === lang) drawNews();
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
    try { localStorage.setItem(KEY, JSON.stringify({ kinds, murim: only.murim, human: only.human, lang })); } catch { /* saklanamazsa önemli değil */ }
  }
  const switcher = (name, label) => h('button', { type: 'button', 'aria-pressed': String(only[name]), onclick: (e) => {
    only[name] = !only[name];
    e.currentTarget.setAttribute('aria-pressed', String(only[name]));
    shown = 30;
    remember();
    drawNews();
    if (name === 'murim') loadTrend();
  } }, label);
  const human = switcher('human', 'Yapay zekâ çevirisi olmasın');
  human.hidden = lang !== 'tr';
  const feedButtons = Object.entries(FEEDS).map(([name, [label]]) => h('button', { type: 'button', 'aria-pressed': String(name === lang), onclick: () => {
    if (name === lang) return;
    lang = name;
    feedButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(FEEDS)[i] === lang)));
    human.hidden = lang !== 'tr';
    shown = 30;
    remember();
    drawNews();
  } }, label));

  return {
    el: h('div', { class: 'parts' },
      h('div', { class: 'feeds', role: 'group', 'aria-label': 'Hangi dildeki bölümler' }, feedButtons),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Süzgeç' }, kindChips(kinds, () => { shown = 30; remember(); drawNews(); loadTrend(); }), switcher('murim', 'Murim'), switcher('mine', 'Yalnızca serilerim'), human),
      news, trend),
    update(list) { items = list; draw(); },
    open() {
      if (Date.now() - loadedAt < STALE) return;
      loadedAt = Date.now();
      Object.keys(FEEDS).forEach(loadFeed);
      loadSummaries();
      loadTrend();
    },
  };
}
