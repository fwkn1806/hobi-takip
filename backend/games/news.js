// Haberler sekmesi: Türkçe oyun haberleri, bedava oyunlar ve kendi oyunlarının Steam duyuruları.
// Haber sitelerinin herkese açık RSS akışı okunur; başlık, kısa özet ve görsel alınır, haberin kendisi kendi sitesinde açılır.
const DAY = 864e5;
const KEEP_DAYS = 10;
const MAX_NEWS = 120;
const OWN_DAYS = 60;
const OWN_GAMES = 40;
const OWN_PER_GAME = 4;
const MAX_FREE = 12;

const SOURCES = [
  // Sitenin akışında sinema ve teknoloji de var, yalnızca oyun haberleri alınır.
  { site: 'Merlin’in Kazanı', url: 'https://www.merlininkazani.com/rss', only: /oyun/i },
  { site: 'Atarita', url: 'https://www.atarita.com/feed/' },
  { site: 'Oyun Günlüğü', url: 'https://www.oyungunlugu.com/feed/' },
];
// Oy isteyen ve ürün satan duyurular haber sayılmaz.
const ADS = /steam (awards|ödülleri)|merch/i;
const FREE = 'https://www.gamerpower.com/api/giveaways?sort-by=date&type=game';
// Steam ve telefon başta; ayrı hesap isteyen küçük siteler alınmaz.
const STORES = [['Steam', 'steam'], ['Android', 'telefon'], ['Epic Games Store', 'epic'], ['GOG', 'gog']];

const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—' };
const decode = (s) => s.replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&(\w+);/g, (m, n) => ENTITIES[n] ?? m);
const plain = (html) => decode(decode(html).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').replace(/ ([.,;:!?…])/g, '$1').trim();
const safeUrl = (text, host) => {
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && (!host || url.hostname === host) ? url.href : '';
  } catch {
    return '';
  }
};
const cut = (text, max) => (text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}…`);

/** RSS akışı → [{ title, link, at, summary, image, categories }] */
export function parseFeed(xml) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].map(([item]) => {
    const tag = (name) => (item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`))?.[1] ?? '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
    const description = tag('description');
    const image = item.match(/<enclosure[^>]*\burl="([^"]+)"[^>]*\btype="image/)?.[1] ?? tag('content:encoded').match(/<img[^>]*\bsrc="([^"]+)"/)?.[1] ?? '';
    return {
      title: plain(tag('title')),
      link: decode(tag('link')),
      at: Date.parse(tag('pubDate')) || 0,
      // WordPress özetin ardına "… yazısı ilk önce … üzerinde ortaya çıktı" ekler; ilk paragraf yeter.
      summary: plain(description.match(/<p>([\s\S]*?)<\/p>/)?.[1] ?? description),
      image: decode(image),
      categories: [...item.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/g)].map(([, c]) => plain(c.replace(/<!\[CDATA\[|\]\]>/g, ''))),
    };
  });
}

/** GamerPower listesi → [ad, görsel, bağlantı, değeri (dolar), bitiş, mağaza], değerlisi başta. */
export function freeRows(list, now) {
  return list.flatMap((g) => {
    const store = STORES.find(([name]) => g.platforms?.includes(name))?.[1];
    const end = Date.parse(`${g.end_date}`.replace(' ', 'T')) || 0;
    const [image, url] = [safeUrl(g.image, 'www.gamerpower.com'), safeUrl(g.open_giveaway_url, 'www.gamerpower.com')];
    if (g.type !== 'Game' || g.status !== 'Active' || !store || !url || (end && end < now)) return [];
    const title = decode(g.title).replace(/\s*(\([^)]*\)\s*)?(Key )?Giveaway$/i, '').trim();
    return [[title, image, url, Number(g.worth?.replace('$', '')) || 0, end, store]];
  }).sort((a, b) => b[3] - a[3]).slice(0, MAX_FREE);
}

/** Herkese açık haberler: { at, news: [[ad, bağlantı, site, zaman, özet, görsel]], free, freeAt }. Okunamayan kaynağın eski haberleri kalır. */
export async function collectNews({ old, ask, now = Date.now() }) {
  const next = { at: old?.at ?? 0, news: old?.news ?? [], free: old?.free ?? [], freeAt: old?.freeAt ?? 0 };
  const found = await Promise.all(SOURCES.map(async ({ site, url, only }) => {
    try {
      const host = new URL(url).hostname;
      const list = parseFeed(await ask(url, {}, 'text') ?? '')
        .filter((n) => n.title && n.at && safeUrl(n.link, host) && (!only || n.categories.some((c) => only.test(c))));
      if (list.length) next.at = now;
      return list.map((n) => [cut(n.title, 160), safeUrl(n.link, host), site, Math.min(n.at, now), cut(n.summary, 200), safeUrl(n.image)]);
    } catch (e) {
      console.log(`${site}: ${e.message}`);
      return [];
    }
  }));
  const seen = new Set();
  next.news = [...found.flat(), ...next.news].filter(([, link, , at]) => now - at < KEEP_DAYS * DAY && !seen.has(link) && seen.add(link))
    .sort((a, b) => b[3] - a[3]).slice(0, MAX_NEWS);
  try {
    const list = await ask(FREE);
    if (Array.isArray(list)) { next.free = freeRows(list, now); next.freeAt = now; }
  } catch (e) {
    console.log(`GamerPower: ${e.message}`);
  }
  next.free = next.free.filter(([, , , , end]) => !end || end > now);
  return next;
}

/**
 * Son oynadığın oyunların Steam duyuruları: [steam no, başlık, bağlantı, zaman, görsel].
 * played: [steam no, …] son oynanan başta. Hangi oyunlara bakıldığı kitaplığını ele verir; sonuç kitaplıkla birlikte şifrelenir.
 */
export async function ownNews(played, old, ask, now, late = () => false) {
  const news = [];
  let failed = 0;
  for (const id of played.slice(0, OWN_GAMES)) {
    let list = null;
    if (failed < 3 && !late()) {
      try {
        list = parseFeed(await ask(`https://store.steampowered.com/feeds/news/app/${id}/?l=turkish`, {}, 'text') ?? '')
          .filter((n) => n.title && !ADS.test(n.title) && safeUrl(n.link, 'store.steampowered.com'))
          .map((n) => [id, cut(n.title, 160), n.link, n.at, safeUrl(n.image)]);
      } catch {
        failed++;
      }
    }
    list ??= (old ?? []).filter((n) => n[0] === id);
    news.push(...list.filter((n) => now - n[3] < OWN_DAYS * DAY).sort((a, b) => b[3] - a[3]).slice(0, OWN_PER_GAME));
  }
  return news.sort((a, b) => b[3] - a[3]);
}
