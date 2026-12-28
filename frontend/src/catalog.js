// Seri kataloğu: MangaBaka (https://mangabaka.org). Anahtar istemez, tarayıcıdan doğrudan okunur.
import { KINDS } from './model.js';
import { GENRES, tagName, THEMES } from './manga-tags.js';
import { nameKeys, titleKey } from './titles.js';

const API = 'https://api.mangabaka.org/v1';
const SAFE = ['safe', 'suggestive'];
export const PAGE_SIZE = 24;
// Katalog bir aramanın en fazla ilk 12.000 sonucunu veriyor. Listenin sonuna ters sıralamayla baştan sayarak ulaşılır.
const WINDOW = 12000;
const REVERSE = { name_asc: 'name_desc', name_desc: 'name_asc', popularity_asc: 'popularity_desc', score_desc: 'score_asc', chapters_desc: 'chapters_asc' };

export const SORTS = {
  name_asc: 'Ada göre (A-Z)', name_desc: 'Ada göre (Z-A)', popularity_asc: 'En çok okunan', score_desc: 'En yüksek puanlı',
  trending_7d: 'Bu hafta yükselen', latest: 'Yeni eklenen', chapters_desc: 'En çok bölümlü',
};
export const PUBLISHING = { releasing: 'Devam ediyor', completed: 'Tamamlandı', hiatus: 'Ara verdi', cancelled: 'İptal edildi', upcoming: 'Yakında' };

async function get(path, params, signal) {
  const res = await fetch(`${API}${path}?${new URLSearchParams(params)}`, { signal });
  if (res.status === 429) throw Object.assign(new Error('429'), { busy: true });
  if (!res.ok) throw new Error(`Katalog ${res.status}`);
  return res.json();
}

export function searchParams({ query = '', kinds = [], status = '', genres = [], tags = [], sort = 'name_asc', rated = false, page = 1, limit = PAGE_SIZE }) {
  return [
    ...(query ? [['q', query]] : []),
    ...kinds.map((k) => ['type', k]),
    ...(status ? [['status', status]] : []),
    ...SAFE.map((r) => ['content_rating', r]),
    ...(rated ? [['rating_lower', '1']] : []),
    ...genres.map((g) => ['genre', g]), ...tags.map((t) => ['tag', t]),
    ['sort_by', sort], ['limit', String(limit)], ['page', String(page)],
  ];
}

/**
 * İstenen sayfanın katalogdaki karşılığı: { sort, page, flipped }. İki uçtan da ulaşılamıyorsa null.
 * known: önceki yanıttan bilinen sonuç sayısı.
 */
export function locatePage(sort, page, known, limit = PAGE_SIZE) {
  if (page * limit <= WINDOW) return { sort, page, flipped: false };
  const back = Math.ceil(known / limit) - page + 1;
  return REVERSE[sort] && back >= 1 && back * limit <= WINDOW ? { sort: REVERSE[sort], page: back, flipped: true } : null;
}

/** Gezilebilen sayfa sayısı ve varsa ortada kalan ulaşılamayan aralık. */
export function pageRange(sort, count, limit = PAGE_SIZE) {
  const reach = WINDOW / limit;
  const all = Math.max(1, Math.ceil(count / limit));
  if (all <= reach) return { pages: all, gap: null };
  if (!REVERSE[sort]) return { pages: reach, gap: null };
  return { pages: all, gap: all > reach * 2 ? [reach + 1, all - reach] : null };
}

/** { list, count, pages, gap }; sayfa ulaşılamayan aralıktaysa list null olur. */
export async function searchSeries(options, signal, known = 0) {
  const { sort = 'name_asc', page = 1, limit = PAGE_SIZE } = options;
  const at = locatePage(sort, page, known, limit);
  if (!at) return { list: null, count: known, ...pageRange(sort, known, limit) };
  const { data, pagination } = await get('/series/search', searchParams({ ...options, sort: at.sort, page: at.page }), signal);
  return { list: at.flipped ? data.reverse() : data, count: pagination.count, ...pageRange(sort, pagination.count, limit) };
}

export async function getSeries(id) {
  const { data } = await get(`/series/${Number(id)}`, []);
  return data.merged_with ? getSeries(data.merged_with) : data;
}

/** Listede olmayan etiketler için arama. */
export async function searchTags(query, signal) {
  const { data } = await get('/tags', [['q', query], ['limit', '12'], ...SAFE.map((r) => ['content_rating', r])], signal);
  return data.filter((t) => !t.is_spoiler && t.series_count > 0).map((t) => t.name);
}

const people = (s) => [...new Set([...(s.authors ?? []), ...(s.artists ?? [])])].join(', ');
export const chaptersOf = (s) => (Number(s.total_chapters) > 0 ? Number(s.total_chapters) : null);

/** Serinin süzgeçte de bulunan tür ve temaları. */
export function knownTags(s) {
  const has = new Set([...(s.genres ?? []), ...(s.tags ?? [])]);
  return [...THEMES, ...GENRES].map(([tag]) => tag).filter((tag) => has.has(tag));
}

/** Katalogdaki seriden kayda yazılacak bilgiler. Devam eden seride toplam bölüm boş kalır, çünkü değişir. */
export function catalogFields(s) {
  const genre = GENRES.find(([g]) => s.genres?.includes(g));
  return {
    title: s.title, creator: people(s).slice(0, 200), genre: genre ? genre[1] : '',
    total: s.status === 'completed' ? chaptersOf(s) : null,
    source: `mangabaka:${s.id}`, kind: Object.hasOwn(KINDS, s.type) ? s.type : '',
    cover: s.cover?.x250?.x2 ?? s.cover?.x250?.x1 ?? '', tags: knownTags(s),
  };
}

/** Elle eklenen kayda katalogdaki seriden eklenecekler. Senin yazdığın ad, tür ve bölümler kalır; yalnızca eksikler dolar. */
export function missingFields(item, series) {
  const { source, kind, cover, tags, creator, genre, total } = catalogFields(series);
  return { source, kind, cover, tags, creator: item.creator || creator, genre: item.genre || genre, total: item.total ?? total };
}

/** Seri listende varsa kaydını bulur: önce katalog numarasıyla, yoksa adıyla. */
export function findMine(items, s) {
  const bySource = items.find((i) => i.source === `mangabaka:${s.id}`);
  if (bySource) return bySource;
  const names = new Set(nameKeys(s));
  return items.find((i) => !i.source && names.has(titleKey(i.title)));
}

export const tagLabels = (s) => knownTags(s).map((tag) => [tag, tagName(tag)]);

/** Açıklamadaki biçim işaretlerini atar, düz metin bırakır. */
export const plainText = (text) => (text ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_~]{2,}/g, '').replace(/\n{3,}/g, '\n\n').trim();
