// İkinci Türkçe kaynak: Webtoon Hattı (webtoonhatti.com.tr).
// Seri listesi sitenin herkese açık WordPress listesinden, son bölüm ve serinin diğer adları seri sayfasından okunur.
import { latestChapters } from './events.js';
import { decode, linkSeries, parseChapters, parseLastChapter } from './turkish.js';

const SITE = 'https://webtoonhatti.com.tr';
const PAGE = 100;
// Her seferinde en çok bu kadar seri sayfası açılır, kalanlar sırada bekler.
const MAX_DETAILS = 150;
const AI = 'yapay-zeka-ceviri';
const MARTIAL = 'dovus-sanatlari';

// Site bazen bütün adları tek satırda "/" ile ayırarak verir.
const splitNames = (names) => [...new Set(names.flatMap((n) => n.split(/\s+\/\s+|[|;\n]/)).map((n) => n.trim()))]
  .filter((n) => n && n.length <= 150).slice(0, 15);

/** Seri sayfasından: { last: son bölüm ya da null, names: diğer adlar } */
export function parseSeries(html, slug) {
  let names = [];
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const data = JSON.parse(json);
      if (data['@type'] === 'ComicSeries') names = [data.alternateName ?? []].flat();
    } catch {
      // Bozuk veri: seri yalnızca kendi adıyla eşleşir.
    }
  }
  return { last: parseLastChapter(html, slug), names: splitNames(names.filter((n) => typeof n === 'string').map(decode)) };
}

/**
 * Sonuç: { checkedAt, list, links, waiting, problem, news }; news yeni gelen bölümlerdir: [{ slug, from, chapter, at }]
 * list: slug → [ad, 0, son bölüm (bakılmadıysa null, bulunamadıysa 0), sitede güncellenme zamanı, diğer adlar, yapay zekâ çevirisi mi]
 * late: süre dolunca true döner; kalan sayfalar sonraki sefere kalır.
 * waiting: sayfasına henüz bakılmamış ya da baktıktan sonra güncellenmiş seriler
 */
export async function collectWebtoonHatti(previous, seriesList, get, wait, now, late = () => false) {
  const api = `${SITE}/wp-json/wp/v2`;
  const genres = await get(`${api}/manga_genre?slug=${AI},${MARTIAL}&_fields=id,slug`, 'json');
  const genreId = (slug) => genres?.find((g) => g.slug === slug)?.id;
  const list = {};
  const waiting = new Set(previous?.waiting ?? []);
  const martial = new Set();
  const fresh = new Set();
  for (let offset = 0; ; offset += PAGE) {
    if (late()) throw new Error('Webtoon Hattı çok yavaş yanıt veriyor');
    await wait(500);
    const batch = await get(`${api}/manga?per_page=${PAGE}&offset=${offset}&orderby=id&order=asc&_fields=slug,title,modified,manga_genre`, 'json');
    if (!Array.isArray(batch)) throw new Error('Webtoon Hattı listesi okunamadı');
    for (const s of batch) {
      const old = previous?.list?.[s.slug];
      if (old?.[3] !== s.modified) {
        waiting.add(s.slug);
        if (previous) fresh.add(s.slug);
      }
      if (s.manga_genre?.includes(genreId(MARTIAL))) martial.add(s.slug);
      list[s.slug] = [decode(s.title.rendered), 0, old?.[2] ?? null, s.modified, splitNames(old?.[4] ?? []), s.manga_genre?.includes(genreId(AI)) ? 1 : 0];
    }
    if (batch.length < PAGE) break;
  }
  if (!Object.keys(list).length) throw new Error('Webtoon Hattı listesi boş geldi');

  // Önce az önce güncellenenler, sonra izlenen serilerle eşleşenler, sonra dövüş sanatları (murim), sonra diğerleri.
  const linked = new Set(Object.values(linkSeries(list, seriesList)));
  const rank = (slug) => (fresh.has(slug) ? 0 : linked.has(slug) ? 1 : martial.has(slug) ? 2 : 3);
  const queue = [...waiting].filter((slug) => list[slug]).sort((a, b) => rank(a) - rank(b) || list[b][3].localeCompare(list[a][3]));
  const left = new Set(queue);
  const news = [];
  let problem = null;
  for (const slug of queue.slice(0, MAX_DETAILS)) {
    if (late()) break;
    try {
      const html = (await get(`${SITE}/manga/${slug}/`, 'text')) ?? '';
      const { last, names } = parseSeries(html, slug);
      const latest = latestChapters(parseChapters(html), list[slug][2], now);
      if (latest) news.push({ slug, ...latest });
      list[slug][2] = last ?? 0;
      list[slug][4] = names;
      left.delete(slug);
    } catch (e) {
      // Site yanıt vermeyi keserse zorlanmaz; okunanlar saklanır, kalanlar sonraki sefere kalır.
      problem = e.message;
      break;
    }
    await wait(700);
  }
  return { checkedAt: now, list, links: linkSeries(list, seriesList), waiting: [...left], problem, news };
}
