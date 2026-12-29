import { coverImg } from './cover.js';
import { h } from './dom.js';
import { lastChapter, ownNews } from './latest.js';
import { KINDS } from './model.js';
import { findMine, searchSeries } from './catalog.js';
import { kindChips } from './manga-catalog.js';
import { errorText, openSeries, seriesCard } from './manga-series.js';
import { pickPanels } from './manga-panels.js';
import { brushTitle, clothCover, lengthClass } from './manga-parts.js';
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

const WIDE = matchMedia('(min-width: 1000px)');

/** Keşfet: kılıç kesiği paneller, yeni eklenen seriler, yeni bölümler ve bu hafta yükselenler. */
export function createDiscover(nav) {
  const { kinds, only, lang: savedLang } = remembered();
  let lang = savedLang;
  let items = [];
  const feeds = {}; // tr ve original: { checkedAt, events } ya da { error }
  // Yandan kayan iki kapak sırası: katalogdaki sıralaması, başlığı ve gelen seriler.
  const rails = {
    latest: { title: 'Yeni murim serileri', el: h('div', {}), result: null },
    trending_7d: { title: 'Bu hafta yükselenler', el: h('div', {}), result: null },
  };
  let loadedAt = 0;
  let railsFor = '';
  let shown = 30;

  const news = h('div', { class: 'news' });
  const cuts = h('ul', { class: 'cuts' });
  const lead = h('div', { class: 'cuts-lead' });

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
      e.cover ? coverImg(e.cover, 82) : clothCover(e.title),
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
      ...byDay(list.slice(0, shown)).map(([label, events]) => h('section', {}, h('h3', {}, label), h('ul', { class: 'news-list' }, events.map(eventRow)))),
      list.length > shown ? h('button', { type: 'button', class: 'line-btn', onclick: () => { shown += 30; drawNews(); } }, 'Daha fazla göster') : '',
      h('p', { class: 'credit' }, lang === 'tr' ? `${checked} Son yedi günün bölümleri: ${TURKISH_SOURCES}. Seri bilgileri: ` : `${checked} Bölüm sayıları: `,
        h('a', { href: 'https://mangabaka.org', target: '_blank', rel: 'noopener' }, 'MangaBaka'), lang === 'tr' ? '.' : `. Türkçe çeviriler: ${TURKISH_SOURCES}.`));
  }

  /* ---------- Kılıç kesiği paneller ---------- */
  const cutEls = new Map(); // Kapaklar her yenilemede göz kırpmasın diye aynı panel yeniden kullanılır.
  let cutsNow = '';
  function cut(p) {
    const { item, event } = p;
    const key = JSON.stringify([item?.id, item?.progress, event?.id, event?.at, p.title, p.cover, p.chapter, p.waiting]);
    if (cutEls.has(key)) return [key, cutEls.get(key)];
    const open = () => (event ? openSeries(event, nav) : item.source ? openSeries({ id: item.source.split(':')[1], title: item.title }, nav) : nav.actions.edit(item));
    const el = h('li', { class: 'cut' }, h('button', { type: 'button', class: 'cut-face', onclick: open },
      h('span', { class: 'cut-art', 'aria-hidden': 'true' },
        p.cover ? [coverImg(p.cover, 60, { class: 'cut-wash', loading: 'eager' }), coverImg(p.cover, 320, { class: 'cut-cover', loading: 'eager' })] : clothCover(p.title)),
      h('span', { class: 'cut-words' },
        h('span', { class: `cut-tag${item && p.fresh ? '' : ' quiet-tag'}` }, !item ? 'Listende yok' : p.fresh ? 'Yeni' : `${fmt.format(p.waiting)} bölüm bekliyor`),
        h('strong', { class: `cut-title${lengthClass(p.title)}` }, p.title),
        h('span', { class: 'cut-chapter' }, `Bölüm ${fmt.format(p.chapter)}`),
        h('span', { class: 'cut-meta' }, item ? `Sen ${fmt.format(item.progress ?? 0)}. bölümdesin` : [KINDS[event.kind], event.site].filter(Boolean).join(', ')))));
    cutEls.set(key, el);
    return [key, el];
  }
  function drawCuts() {
    const ready = feeds.tr && feeds.original;
    const events = Object.values(feeds).flatMap((f) => f.events ?? []);
    const panels = pickPanels(items, [...events, ...ownNews(items)], {
      count: WIDE.matches ? 5 : 3, lastOf: lastChapter, fits: (e) => kinds.includes(e.kind) && (!only.murim || e.tags.includes('Murim') || e.tags.includes('Wuxia')),
    });
    const made = ready || panels.some((p) => p.item) ? panels.map(cut) : [];
    const now = made.map(([key]) => key).join();
    if (now !== cutsNow || !cuts.childElementCount) {
      cutsNow = now;
      cuts.replaceChildren(...(made.length ? made.map(([, el]) => el) : ready ? [] : Array.from({ length: WIDE.matches ? 5 : 3 }, () => h('li', { class: 'cut cut-empty', 'aria-hidden': 'true' }, h('span', { class: 'cut-face' })))));
    }
    cuts.hidden = ready && !made.length;
    const mine = panels.filter((p) => p.item);
    const fresh = mine.filter((p) => p.fresh).length;
    lead.replaceChildren(h('h2', {}, mine.length === panels.length && mine.length ? 'Takip ettiklerim' : mine.length ? 'Takip ettiklerim ve yeniler' : 'Yeni bölümler'),
      h('p', {}, fresh ? `${fresh === 1 ? 'Bir serine' : `${fresh} serine`} yeni bölüm geldi.` : mine.length ? 'Kaldığın yerden devam edebileceğin bölümler var.'
        : items.some((i) => i.status === 'active') ? 'Okuduğun serilere yeni bölüm gelince en önde burada görünür.' : 'Okuduğun serileri ekledikçe yeni bölümleri en önde burada görünür.'));
  }
  WIDE.addEventListener('change', () => drawCuts());

  function drawRail(sort) {
    const { title, el, result } = rails[sort];
    if (!result) return;
    el.replaceChildren(h('section', { 'aria-labelledby': `m-${sort}` }, h('h2', { id: `m-${sort}`, class: 'ruled' }, title),
      result.error ? h('p', { class: 'blank' }, errorText(result.error))
        : result.list.length ? h('ul', { class: 'covers rail' }, result.list.map((s) => seriesCard(s, items, (x) => openSeries(x, nav))))
        : h('p', { class: 'blank' }, 'Bu seçime uyan seri yok.')));
  }
  function draw() {
    drawCuts();
    drawNews();
    Object.keys(rails).forEach(drawRail);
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
    drawCuts();
    if (name === lang) drawNews();
  }
  async function loadRails() {
    const key = railsFor = `${[...kinds].sort()}|${only.murim}`;
    await Promise.all(Object.keys(rails).map(async (sort) => {
      let next;
      try {
        next = await searchSeries({ kinds, tags: only.murim || sort === 'latest' ? ['Murim'] : [], sort, limit: 12 });
      } catch (e) {
        console.error(e);
        next = { error: e };
      }
      if (key !== railsFor) return;
      rails[sort].result = next;
      drawRail(sort);
    }));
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
    if (name === 'murim') { drawCuts(); loadRails(); }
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
    el: h('div', { class: 'discover' },
      h('section', { class: 'cuts-stage', 'aria-label': 'Takip ettiklerim' },
        h('div', { class: 'snow', 'aria-hidden': 'true' }, Array.from({ length: 16 }, () => h('i', {}))),
        h('div', { class: 'cuts-head' }, brushTitle('Keşfet'), lead), cuts),
      h('div', { class: 'page' },
        rails.latest.el,
        h('section', { class: 'chapters', 'aria-labelledby': 'm-news' },
          h('h2', { id: 'm-news', class: 'ruled' }, 'Yeni bölümler'),
          h('div', { class: 'feeds', role: 'group', 'aria-label': 'Hangi dildeki bölümler' }, feedButtons),
          h('div', { class: 'chips', role: 'group', 'aria-label': 'Süzgeç' }, kindChips(kinds, () => { shown = 30; remember(); drawCuts(); drawNews(); loadRails(); }), switcher('murim', 'Murim'), switcher('mine', 'Yalnızca serilerim'), human),
          news),
        rails.trending_7d.el)),
    update(list) { items = list; draw(); },
    open() {
      if (Date.now() - loadedAt < STALE) return;
      loadedAt = Date.now();
      Object.keys(FEEDS).forEach(loadFeed);
      loadSummaries();
      loadRails();
    },
  };
}
