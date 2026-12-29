// Haberler sekmesi: kendi oyunlarından haberler, bedava oyunlar ve gündem. Haberler kendi sitelerinde açılır.
import { h } from './dom.js';
import { loadNews } from './games-data.js';
import { mentions, steamId } from './games-model.js';
import { timeAgo } from './manga-stats.js';

const DAY = 864e5;
const STORE = { steam: 'Steam', epic: 'Epic Games', gog: 'GOG' };
const FEED_FIRST = 18;
const dayName = new Intl.DateTimeFormat('tr', { day: 'numeric', month: 'long' });
/** "31 Aralık’a kadar" */
const untilDay = (at) => { const day = dayName.format(at); return `${day}’${/(Eylül|Ekim)$/.test(day) ? 'e' : 'a'} kadar`; };
const dollars = new Intl.NumberFormat('tr', { maximumFractionDigits: 2 });

const dayStart = (at) => new Date(at).setHours(0, 0, 0, 0);
function dayTitle(at) {
  const days = Math.round((dayStart(Date.now()) - dayStart(at)) / DAY);
  return days < 1 ? 'Bugün' : days === 1 ? 'Dün' : dayName.format(at);
}

/** Haber görseli. Yüklenmezse yerini boş bırakmaz: gone() çağrılır. */
function photo(src, gone) {
  return h('img', { src, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', onerror: gone });
}
const out = (href, props, ...children) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', ...props }, ...children);

/** Kendi oyunlarından haberler: Steam duyuruları ve adı bir kartta geçen gündem haberleri. Masadaki oyunlar öne geçmez, sıra zamana göredir. */
export function ownStories(list, library, news) {
  const cards = list.map((i) => ({ id: steamId(i), title: i.title, cover: i.cover }));
  const games = new Map([...(library?.games ?? []).map((g) => [steamId(g), g]), ...cards.filter((c) => c.id).map((c) => [c.id, c])]);
  const steam = (library?.news ?? []).filter(([id]) => games.has(id))
    .map(([id, title, link, at, image]) => ({ game: games.get(id), title, link, at, image, site: 'Steam' }));
  const press = news.flatMap((n) => {
    const game = cards.find((c) => mentions(n.title, c.title));
    return game ? [{ ...n, game }] : [];
  });
  const count = new Map();
  return [...steam, ...press].sort((a, b) => b.at - a.at).filter(({ game }) => {
    // Tek bir oyunun duyuruları listeyi kaplamasın.
    count.set(game.title, (count.get(game.title) ?? 0) + 1);
    return count.get(game.title) <= 3;
  });
}

export function createNews({ links }) {
  let data = null;
  let list = [];
  let library = null;
  let moreOwn = false;
  let moreFeed = false;

  const own = h('div', { class: 'n-own' });
  const checked = h('p', {});
  const free = h('section', { class: 'album n-free' });
  const feed = h('section', { class: 'n-feed' });
  const el = h('div', { class: 'g-news' },
    h('main', { class: 'mat n-top' }, h('div', { class: 'n-title' }, h('h1', {}, 'Oyun ', h('br', {}), 'Haberleri'), checked), own),
    free, feed);

  const meta = (n) => h('span', { class: 'n-meta' }, h('b', {}, n.site), timeAgo(n.at));

  function lead(n) {
    const card = out(n.link, { class: 'n-lead' },
      h('span', { class: 'n-shot' }, photo(n.image, () => card.classList.add('bare')), n.game && h('i', {}, n.game.title)),
      h('strong', {}, n.title), n.summary && h('span', { class: 'n-sum' }, n.summary), meta(n));
    return card;
  }
  function row(n) {
    const src = n.game?.cover || n.image;
    const thumb = src && h('span', { class: n.game?.cover ? 'n-thumb' : 'n-thumb wide' }, photo(src, () => thumb.remove()));
    return h('li', {}, out(n.link, { class: 'n-row' }, thumb,
      h('span', { class: 'n-text' }, n.game && h('em', {}, n.game.title), h('strong', {}, n.title), meta(n))));
  }

  function drawOwn() {
    const mine = ownStories(list, library, data.news);
    // Kendi oyunlarından haber yoksa yer boş kalmaz, gündemin görselli haberleri öne çıkar.
    const stories = mine.length ? mine : data.news.filter((n) => n.image).slice(0, 5);
    const first = stories.find((n) => n.image) ?? stories[0];
    const rest = stories.filter((n) => n !== first);
    const shown = moreOwn ? rest : rest.slice(0, 4);
    const connect = library && !library.games;
    own.replaceChildren(
      h('div', { class: 'n-head' }, h('h2', {}, mine.length ? 'Senin oyunlarından' : 'Öne çıkanlar'),
        connect && h('p', {}, 'Steam’i bağlarsan oyunlarının güncellemeleri burada çıkar. ', h('button', { type: 'button', class: 'g-link', onclick: links }, 'Steam’i bağla'))),
      first ? h('div', { class: 'n-spread' }, lead(first),
        h('div', {}, h('ul', { class: 'n-rows' }, shown.map(row)),
          rest.length > shown.length && h('button', { type: 'button', class: 'g-link', onclick: () => { moreOwn = true; drawOwn(); } }, `${rest.length - shown.length} haber daha`)))
        : h('p', { class: 'n-none' }, 'Haberler şu an okunamadı. Sayfayı biraz sonra yenile.'));
    return new Set(stories.slice(0, mine.length ? stories.length : 5).map((n) => n.link));
  }

  function drawFree() {
    const now = Date.now();
    const games = data.free.filter((g) => STORE[g.store] && (!g.end || g.end > now)).slice(0, 8);
    free.hidden = !games.length;
    if (!games.length) return;
    free.replaceChildren(
      h('div', { class: 'album-head' }, h('h2', {}, 'Bedava oyunlar'), h('p', {}, 'Süresi dolmadan al, senin olsun. Liste: ', out('https://www.gamerpower.com/', {}, 'GamerPower'))),
      h('ul', {}, games.map((g) => {
        const days = g.end ? Math.round((dayStart(g.end) - dayStart(now)) / DAY) : null;
        const until = days === null ? 'Kodlar bitene kadar' : days === 0 ? 'Bugün bitiyor' : days === 1 ? 'Yarın bitiyor' : untilDay(g.end);
        const shot = h('span', { class: 'n-shot' }, g.image && photo(g.image, (e) => e.target.remove()), h('i', {}, STORE[g.store]));
        return h('li', {}, out(g.link, { class: 'n-gift' }, shot, h('strong', {}, g.title),
          h('span', {}, h('b', { class: days !== null && days <= 1 ? 'soon' : null }, until), g.worth ? h('s', {}, `${dollars.format(g.worth)} dolar`) : '')));
      })));
  }

  function drawFeed(used) {
    const rest = data.news.filter((n) => !used.has(n.link));
    feed.hidden = !rest.length;
    const pictures = rest.filter((n) => n.image).slice(0, 3);
    const lines = rest.filter((n) => !pictures.includes(n));
    const shown = moreFeed ? lines : lines.slice(0, FEED_FIRST);
    const days = new Map();
    for (const n of shown) days.set(dayTitle(n.at), [...(days.get(dayTitle(n.at)) ?? []), n]);
    feed.replaceChildren(...[
      h('h2', {}, 'Gündem'),
      h('div', { class: 'n-pics' }, pictures.map(lead)),
      ...[...days].map(([day, stories]) => h('div', { class: 'n-day' }, h('h3', {}, day),
        h('ul', {}, stories.map((n) => h('li', {}, out(n.link, {}, h('strong', {}, n.title), n.summary && h('span', { class: 'n-sum' }, n.summary), meta(n))))))),
      lines.length > shown.length && h('button', { type: 'button', class: 'g-btn', onclick: () => { moreFeed = true; drawFeed(used); } }, 'Daha eski haberler'),
    ].filter(Boolean));
  }

  function draw() {
    if (!data) return;
    checked.textContent = data.at ? `Son yenileme: ${timeAgo(data.at)}` : '';
    const used = drawOwn();
    drawFree();
    drawFeed(used);
  }

  return {
    el,
    update(items, lib) {
      const changed = items !== list || lib !== library;
      list = items;
      library = lib;
      if (!data) loadNews().then((d) => { data = d; draw(); });
      else if (changed) draw();
    },
  };
}
