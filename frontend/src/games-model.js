// Oyun kartlarının kuralları. Oyunun nerede oynandığı, sonu olup olmadığı ve vitrindeki yeri kaydın etiketlerinde durur.
import { foldText } from './titles.js';

// 'telefon' yalnızca eskiden yapılmış kartlarda bulunur, yeni kartta seçilmez.
export const PLATFORMS = { steam: 'Steam', telefon: 'Telefon', diger: 'Başka yer' };
const ENDLESS = 'sonsuz';

/** Kartın seviyeleri: kaç saatte ulaşılır ve adı. Kart oynadıkça gelişir. */
export const TIERS = [
  { id: 'mat', name: 'Mat', from: 0 },
  { id: 'bronz', name: 'Bronz', from: 5 },
  { id: 'gumus', name: 'Gümüş', from: 20 },
  { id: 'altin', name: 'Altın', from: 50 },
  { id: 'holo', name: 'Holografik', from: 100 },
  { id: 'prizma', name: 'Prizma', from: 250 },
  { id: 'efsane', name: 'Efsane', from: 500 },
];

export const hoursOf = (item) => item.progress ?? 0;
export const isEndless = (item) => item.tags.includes(ENDLESS);
export const platformOf = (item) => Object.keys(PLATFORMS).find((p) => item.tags.includes(p)) ?? (item.source.startsWith('steam:') ? 'steam' : '');
export const steamId = (item) => (item.source.startsWith('steam:') ? Number(item.source.slice(6)) : null);

/** Kaydın etiketlerini yeni yer ve son bilgisiyle yazar; vitrindeki ve masadaki yerine dokunmaz. */
export const gameTags = ({ platform, endless, tags = [] }) => [platform, endless && ENDLESS, ...tags.filter((t) => t.startsWith(SHELF) || t.startsWith(TABLE))].filter(Boolean);

/** Kartın seviyesi (0-6). */
export const levelOf = (hours) => TIERS.findLastIndex((t) => hours >= t.from);
/** Sonraki seviye: { name, left (saat), percent } ya da en üstteyse null. */
export function nextTier(hours) {
  const level = levelOf(hours);
  const next = TIERS[level + 1];
  if (!next) return null;
  const { from } = TIERS[level];
  return { name: next.name, left: Math.round((next.from - hours) * 10) / 10, percent: Math.round(((hours - from) / (next.from - from)) * 100) };
}

/** Oyunun kabaca yüzde kaçı geride kaldı. Sonu olmayan ya da süresi bilinmeyen oyunda null; bitmeden 100 olmaz. */
export function storyOf(item) {
  if (isEndless(item) || !item.total || !hoursOf(item) || item.status === 'done') return null;
  return Math.min(99, Math.round((hoursOf(item) / item.total) * 100));
}

/* ---------- Vitrin ---------- */
const SHELF = 'vitrin:';
export const SHELF_SIZE = 5;
/** Vitrinin ışık renkleri. */
export const LIGHTS = { kor: 'Kor', altin: 'Altın', buz: 'Buz', zehir: 'Zehir', mor: 'Mor' };
export const SHELF_TITLE = 'Vitrinim';
const SHELF_TITLE_MAX = 22;
export const shelfTitle = (text) => String(text ?? '').replace(/;/g, ',').trim().slice(0, SHELF_TITLE_MAX).trim() || SHELF_TITLE;

/**
 * Vitrindeki kartlar ve görünümü: { cards, light, scene, title, chosen }. Seçim yapılmadıysa en çok oynadıkların durur.
 * Güvenlik kuralları yeni alan almadığı için bilgi her karta "vitrin:sıra;ışık;sahne;ad" etiketi olarak yazılır.
 */
export function readShelf(items) {
  const chosen = items.flatMap((item) => {
    const tag = item.tags.find((t) => t.startsWith(SHELF));
    if (!tag) return [];
    const [place, light, scene, ...title] = tag.slice(SHELF.length).split(';');
    return [{ item, place: Number(place) || SHELF_SIZE, light, scene, title: title.join(';') }];
  }).sort((a, b) => a.place - b.place).slice(0, SHELF_SIZE);
  const { light, scene, title } = chosen[0] ?? {};
  const cards = chosen.length ? chosen.map((c) => c.item)
    : items.filter((i) => hoursOf(i) > 0).sort((a, b) => hoursOf(b) - hoursOf(a)).slice(0, SHELF_SIZE);
  return { cards, light: Object.hasOwn(LIGHTS, light ?? '') ? light : 'kor', scene: scene !== '0', title: shelfTitle(title), chosen: chosen.length > 0 };
}

/** Vitrini kartlara yazar; yalnızca etiketi değişen kayıtları döndürür. */
export function writeShelf(items, { cards, light, scene, title }) {
  const place = new Map(cards.slice(0, SHELF_SIZE).map((c, i) => [c.id, i + 1]));
  return items.flatMap((item) => {
    const rest = item.tags.filter((t) => !t.startsWith(SHELF));
    const n = place.get(item.id);
    const tags = n ? [...rest, `${SHELF}${n};${light};${scene ? 1 : 0};${shelfTitle(title)}`] : rest;
    return tags.join('|') === item.tags.join('|') ? [] : [{ ...item, tags }];
  });
}

/* ---------- Masa ---------- */
const TABLE = 'masa:';
/** Giriş sayfasındaki masaya seçilen üç oyun, soldan sağa; seçilmeyen yer null. Yeri karta "masa:0", "masa:1", "masa:2" diye yazılır. */
export const readTable = (items) => [0, 1, 2].map((n) => items.find((i) => i.tags.includes(TABLE + n)) ?? null);
/** Boş yerlere sıradaki oyunları koyar; önce orta dolar. */
export function fillTable(chosen, ranked) {
  const cards = [...chosen];
  const rest = ranked.filter((i) => !chosen.some((c) => c?.id === i.id));
  for (const n of [1, 0, 2]) cards[n] ??= rest.shift() ?? null;
  return cards;
}
/** Seçimi kartlara yazar; yalnızca etiketi değişen kayıtları döndürür. */
export function writeTable(items, cards) {
  return items.flatMap((item) => {
    const n = cards.findIndex((c) => c?.id === item.id);
    const tags = [...item.tags.filter((t) => !t.startsWith(TABLE)), ...(n >= 0 ? [TABLE + n] : [])];
    return tags.length === item.tags.length && tags.every((t) => item.tags.includes(t)) ? [] : [{ ...item, tags }];
  });
}

/* ---------- Albüm ---------- */
const byTitle = (a, b) => a.title.localeCompare(b.title, 'tr');
export const SORTS = {
  no: ['Kart numarası', (a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)],
  saat: ['En çok oynanan', (a, b) => hoursOf(b) - hoursOf(a) || byTitle(a, b)],
  puan: ['Puanıma göre', (a, b) => b.rating - a.rating || hoursOf(b) - hoursOf(a) || byTitle(a, b)],
  yeni: ['Son değişen', (a, b) => b.updatedAt - a.updatedAt || byTitle(a, b)],
  ad: ['Ada göre', byTitle],
};
/** Her kartın değişmeyen numarası: kayıt no → albüme girdiği sıra. */
export const numbersOf = (items) => new Map([...items].sort(SORTS.no[1]).map((item, i) => [item.id, i + 1]));

/* ---------- Oyuncu ---------- */
/**
 * Oyuncu sayfasının sayıları. Steam bağlıysa bütün kitaplık, değilse yalnızca kartlar sayılır;
 * Steam dışında oynanan kartlar da eklenir.
 */
export function playerStats(items, library) {
  const own = library?.games ?? [];
  const have = new Set(own.map((g) => steamId(g)));
  const others = items.filter((i) => !have.has(steamId(i)));
  const games = [
    ...own.map((g) => ({ title: g.title, cover: g.cover, source: g.source, genre: g.genre, hours: g.hours })),
    ...others.map((i) => ({ title: i.title, cover: i.cover, source: i.source, genre: i.genre, hours: hoursOf(i) })),
  ].sort((a, b) => b.hours - a.hours || byTitle(a, b));
  const feats = library?.feats ?? new Map();
  const withFeats = [...feats.values()].filter((f) => f.total);
  const genres = new Map();
  for (const g of games) {
    const first = g.genre.split(',')[0].trim();
    if (first && g.hours) genres.set(first, (genres.get(first) ?? 0) + g.hours);
  }
  const rated = items.filter((i) => i.rating);
  return {
    games,
    hours: games.reduce((sum, g) => sum + g.hours, 0),
    played: games.filter((g) => g.hours > 0).length,
    recent: own.reduce((sum, g) => sum + (g.recent ?? 0), 0),
    feats: withFeats.reduce((sum, f) => sum + f.done, 0),
    perfect: withFeats.filter((f) => f.done === f.total).length,
    genres: [...genres].sort((a, b) => b[1] - a[1]).slice(0, 6),
    tiers: TIERS.map((t, level) => items.filter((i) => levelOf(hoursOf(i)) === level).length),
    finished: items.filter((i) => i.status === 'done').length,
    rating: rated.length ? rated.reduce((sum, i) => sum + i.rating, 0) / rated.length : null,
    // Aynı oyunun başarımları listeyi kaplamasın: oyun başına en çok iki.
    rarest: own.flatMap((g) => [...(feats.get(steamId(g))?.best ?? [])].sort((a, b) => a.percent - b.percent).slice(0, 2).map((f) => ({ ...f, game: g.title })))
      .sort((a, b) => a.percent - b.percent).slice(0, 8),
  };
}

/** Steam'deki saat kayıttakinden ilerideyse kaydı ona çeker. library: Map(steam no → saat). Değişen kayıtlar döner. */
export function syncHours(items, library) {
  return items.filter((i) => i.type === 'oyun' && (library.get(steamId(i)) ?? 0) > hoursOf(i))
    .map((i) => ({ ...i, progress: library.get(steamId(i)) }));
}

/** Kitaplığın bölümleri: oynananlar son oynanandan başlar, hiç açılmayanlar ve hepsi ada göre dizilir. */
export function libraryParts(games) {
  const named = [...games].sort(byTitle);
  return { played: games.filter((g) => g.hours || g.playedAt), unplayed: named.filter((g) => !g.hours && !g.playedAt), all: named };
}

/** Steam mağaza bağlantısından ya da düz numaradan oyunun numarası. */
export const steamLink = (text) => Number(text.trim().match(/^(?:.*steampowered\.com\/app\/|.*steamcommunity\.com\/app\/)?(\d{1,9})(?:\D.*)?$/)?.[1] ?? 0) || null;

/** Adında aranan geçen oyunlar; adı aranan sözle başlayanlar önce. */
export function searchGames(games, query, max = 40) {
  const q = foldText(query.trim());
  if (!q) return [];
  const [first, rest] = [[], []];
  for (const g of games) {
    const name = foldText(g.title);
    if (name.startsWith(q)) first.push(g);
    else if (name.includes(q) || g.names?.some((n) => foldText(n).includes(q))) rest.push(g);
    if (first.length === max) break;
  }
  return [...first, ...rest].slice(0, max);
}

const words = (text) => foldText(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const NUMBER = /^(\d+|[ivx]+)$/;
/** Haber başlığında oyunun adı geçiyor mu? "Hades" kartı "Hades II" haberini almaz; kısa adlar başka sözle karışır. */
export function mentions(headline, title) {
  const name = words(title);
  if (name.join('').length < 4) return false;
  const text = words(headline);
  return text.some((_, i) => name.every((w, k) => text[i + k] === w) && !NUMBER.test(text[i + name.length] ?? ''));
}
