// Devam eden serilerin bölüm sayılarına bakar, artanları "yeni bölüm" olarak yazar.
// Kullanım: node collect.js <çıktı klasörü>   (GitHub Actions birkaç saatte bir çalıştırır)
//
// Önceki durum yayındaki siteden okunur; böylece veritabanı ya da gizli anahtar gerekmez.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { brief, compare, mergeTurkish } from './events.js';
import { collectTurkish, linkSeries } from './turkish.js';
import { collectWebtoonHatti } from './webtoonhatti.js';
import { THEMES } from '../../frontend/src/manga-tags.js';
import { nameKeys, titleKey } from '../../frontend/src/titles.js';

const SITE = process.env.SITE_URL ?? 'https://fwkn1806.github.io/hobi-takip/';
const API = 'https://api.mangabaka.org/v1/series/search';
const KEEP_TAGS = new Set(THEMES.map(([tag]) => tag));
// İzlenenler arasında olmayan seriler için her seferinde en çok bu kadar arama yapılır.
const MAX_SEARCHES = 120;
// İzlenen seriler: en popüler devam eden 1000 manhwa/manhua ve 400 manga. Sayfa başına 100 seri.
const WATCH = [{ types: ['manhwa', 'manhua'], pages: 10 }, { types: ['manga'], pages: 4 }];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Geçici hatalarda birkaç kez dener. 404 null döner. Site "hayır" derse (403) zorlanmaz. */
async function get(url, read) {
  for (let attempt = 1; ; attempt++) {
    let problem;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'hobi-takip-new-chapters/1.0' }, signal: AbortSignal.timeout(20000) });
      if (res.ok) return await res[read]();
      if (res.status === 404) return null;
      problem = `HTTP ${res.status}`;
      if (res.status === 403) attempt = 4;
      if (res.status === 429) await wait(Number(res.headers.get('retry-after') ?? 10) * 1000);
    } catch (e) {
      problem = e.message;
    }
    if (attempt === 4) throw new Error(`${url}: ${problem}`);
    await wait(1500 * attempt);
  }
}

const getJson = (url) => get(url, 'json');

const previousFile = (name) => getJson(new URL(`data/${name}?t=${Date.now()}`, SITE));

async function readCatalog() {
  const list = [];
  for (const { types, pages } of WATCH) {
    for (let page = 1; page <= pages; page++) {
      const query = new URLSearchParams([
        ...types.map((t) => ['type', t]), ['status', 'releasing'],
        ['content_rating', 'safe'], ['content_rating', 'suggestive'],
        ['sort_by', 'popularity_asc'], ['limit', '100'], ['page', String(page)],
      ]);
      list.push(...(await getJson(`${API}?${query}`)).data);
      await wait(2100); // Katalog dakikada 30 aramaya izin veriyor.
    }
  }
  return list;
}

const out = process.argv[2];
if (!out) throw new Error('Çıktı klasörünü yaz: node collect.js <klasör>');

// Önceki durum okunamazsa durur; yoksa birikmiş liste boş dosyayla silinirdi.
const [counts, published, publishedTr, oldTurkish, oldHatti] = await Promise.all(
  ['chapter-counts.json', 'new-chapters.json', 'new-chapters-tr.json', 'turkish.json', 'turkish-webtoonhatti.json'].map(previousFile),
);
let state = { counts: counts ?? {}, events: published?.events ?? [] };
let checkedAt = published?.checkedAt ?? null;
let catalog = [];
try {
  const now = Date.now();
  const known = state.events.length;
  catalog = await readCatalog();
  state = compare(state, catalog, now, KEEP_TAGS);
  checkedAt = now;
  console.log(`${Object.keys(state.counts).length} seri izleniyor, listede ${state.events.length} yeni bölüm var (önceki ${known}).`);
} catch (e) {
  console.warn(`Katalog okunamadı, eski liste korunuyor. ${e.message}`);
}

// Türkçe kaynaklar. Biri okunamazsa eski bilgisi kalır, diğeri etkilenmez.
async function readOkutoon() {
  const { left, ...next } = await collectTurkish(oldTurkish, catalog, (url) => get(url, 'text'), wait, Date.now(), !publishedTr);
  console.log(`Okutoon: ${Object.keys(next.list).length} seri, ${Object.keys(next.links).length} tanesi izlenenlerle eşleşti, ${left} serinin son bölümü sonraki sefere kaldı.`);
  return next;
}

async function readWebtoonHatti() {
  const { problem, ...next } = await collectWebtoonHatti(oldHatti, catalog, get, wait, Date.now());
  console.log(`Webtoon Hattı: ${Object.keys(next.list).length} seri, ${Object.keys(next.links).length} tanesi izlenenlerle eşleşti, ${next.waiting.length} serinin sayfası sonraki sefere kaldı.${problem ? ` Yarıda kaldı: ${problem}` : ''}`);
  return next;
}

async function orOld(name, read, old) {
  try {
    if (catalog.length) return await read();
  } catch (e) {
    console.warn(`${name} okunamadı, eski bilgi korunuyor. ${e.message}`);
  }
  return old ?? { checkedAt: null, list: {}, links: {} };
}

const [{ news: okutoonNews = [], ...turkish }, { news: hattiNews = [], ...hatti }] = await Promise.all([
  orOld('Okutoon', readOkutoon, oldTurkish),
  orOld('Webtoon Hattı', readWebtoonHatti, oldHatti),
]);

let searches = 0;
/** İzlenenler arasında olmayan seriyi katalogda adıyla arar; adı tam tutmayan sonuç alınmaz. */
async function findSeries([title, , , , names = []]) {
  const keys = new Set([title, ...names].map(titleKey));
  for (const q of [title, ...names.slice(0, 1)]) {
    if (searches++ >= MAX_SEARCHES) return null;
    await wait(2100);
    const query = new URLSearchParams([['q', q], ['type', 'manhwa'], ['type', 'manhua'], ['type', 'manga'], ['content_rating', 'safe'], ['content_rating', 'suggestive'], ['limit', '10']]);
    const found = (await getJson(`${API}?${query}`)).data.find((s) => nameKeys(s).some((k) => keys.has(k)));
    if (found) return found;
  }
  return null;
}

/** Türkçe yeni bölümlere serinin adını, kapağını ve etiketlerini ekler. Katalogda bulunamayan seri atlanır. */
async function describe(news, { list, links }, site) {
  const watched = new Map(catalog.map((s) => [links[s.id], s]));
  const events = [];
  for (const { slug, ...latest } of news) {
    try {
      const series = watched.get(slug) ?? await findSeries(list[slug]);
      if (!series) continue;
      const item = brief(series);
      // Katalogda yalnızca Korece ya da Japonca okunuşu varsa sitedeki ad daha anlaşılırdır.
      if (!item.alt && series.title === series.romanized_title) Object.assign(item, { title: list[slug][0], alt: series.title });
      events.push({ series, event: { ...item, tags: item.tags.filter((t) => KEEP_TAGS.has(t)), ...latest, site, ...(list[slug][5] ? { ai: true } : {}) } });
    } catch (e) {
      console.warn(`${list[slug][0]} katalogda aranamadı. ${e.message}`);
    }
  }
  console.log(`${site}: ${news.length} seride yeni Türkçe bölüm, ${events.length} tanesi katalogda bulundu.`);
  return events;
}

const okutoonFresh = await describe(okutoonNews, turkish, 'Okutoon');
const hattiFresh = await describe(hattiNews, hatti, 'Webtoon Hattı');
const inOkutoon = linkSeries(turkish.list, hattiFresh.map((f) => f.series));
const turkishEvents = mergeTurkish(
  { okutoon: okutoonFresh.map((f) => f.event), hatti: hattiFresh.map((f) => f.event) },
  publishedTr?.events ?? [], Date.now(), (id) => turkish.list[inOkutoon[id]]?.[2] ?? 0,
);
console.log(`Türkçe listede ${turkishEvents.length} yeni bölüm var.`);

await mkdir(out, { recursive: true });
await writeFile(join(out, 'chapter-counts.json'), JSON.stringify(state.counts));
await writeFile(join(out, 'turkish.json'), JSON.stringify(turkish));
await writeFile(join(out, 'turkish-webtoonhatti.json'), JSON.stringify(hatti));
await writeFile(join(out, 'new-chapters-tr.json'), JSON.stringify({ checkedAt: Math.max(turkish.checkedAt ?? 0, hatti.checkedAt ?? 0) || null, events: turkishEvents }));
await writeFile(join(out, 'new-chapters.json'), JSON.stringify({ checkedAt, events: state.events }));
