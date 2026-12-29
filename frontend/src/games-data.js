// Oyun sayfasının dışarıdan gelen bilgileri: Steam kitaplığın, arama kataloğu ve bağlantıların durumu.
// Dosyaları backend/games üretir. Kitaplık şifrelidir; kodu hesabının numarasından çıkar ve yalnızca giriş yapınca bilinir.
import { open } from './lock.js';
import { steamId } from './games-model.js';

const STEAM_FILES = 'https://shared.steamstatic.com/store_item_assets/steam/apps/';
const COVER = 'library_600x900_2x.jpg';
const HERO = 'library_hero.jpg';
const ICONS = 'https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/';

export const steamCover = (id, file = 0) => (file === '' ? '' : `${STEAM_FILES}${id}/${file || COVER}`);
const steamHero = (id, file = 0) => (file === '' ? '' : `${STEAM_FILES}${id}/${file || HERO}`);

/** Toplayıcının kısa satırlarını sitenin oyun kaydına çevirir. */
const fromSteam = ([id, title, creator, genre, cover, hero, endless]) => ({
  source: `steam:${id}`, title, creator, genre, cover: steamCover(id, cover), hero: steamHero(id, hero), endless: !!endless, platform: 'steam',
});

/** Hesabın kodu: GitHub'a HOBI_KODU olarak yazılır, kitaplığın kilidini açar. */
export async function accountCode(userId) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`hobi-takip-kodu:${userId}`)));
  return [...hash.slice(0, 20)].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('').replace(/(.{5})(?=.)/g, '$1-');
}

/** Toplayıcıların yazdığı dosya; yoksa ya da okunamazsa null. */
export async function readData(name) {
  try {
    const res = await fetch(`./data/${name}`, { cache: 'no-cache' });
    return res.ok && !res.headers.get('content-type')?.includes('html') ? await res.json() : null;
  } catch {
    return null;
  }
}

/**
 * Steam: { status, checkedAt, games: [{…, hours, playedAt, recent}] | null, news, feats, featsState, player }.
 * news oyunlarının duyurularıdır. feats: Map(steam no → { done, total, best: [{ name, icon, percent, at }] }). status 'lock' kodun uymadığını söyler.
 */
export async function loadLibrary(code) {
  const [links, box] = await Promise.all([readData('connections.json'), readData('steam.json')]);
  const library = { status: links?.steam ?? 'none', catalog: links?.catalog ?? 'none', checkedAt: box?.at ?? 0, games: null };
  if (!box) return library;
  const mine = await open(box, code);
  if (!mine) return { ...library, status: 'lock' };
  const info = new Map(mine.info.map((row) => [row[0], fromSteam(row)]));
  library.games = mine.games.map(([id, name, hours, playedAt, recent]) => ({
    ...(info.get(id) ?? fromSteam([id, name, '', '', 0, 0, 0])), hours, recent,
    // Steam çok eski oyunlarda son oynama yerine 1970 yazar.
    playedAt: playedAt > 1e9 ? playedAt * 1000 : 0,
  })).sort((a, b) => b.playedAt - a.playedAt || b.hours - a.hours);
  library.news = mine.news ?? [];
  library.countedFrom = mine.countedFrom ?? 0;
  library.feats = new Map((mine.feats ?? []).map(([id, , , done, total, best]) => [id, {
    done, total, best: best.map(([name, icon, percent, at]) => ({ name, icon: icon && `${ICONS}${id}/${icon}`, percent, at: at * 1000 })),
  }]));
  library.featsState = mine.featsState ?? '';
  library.player = mine.player ?? null;
  return library;
}
export const hoursById = (library) => new Map((library.games ?? []).map((g) => [Number(g.source.slice(6)), g.hours]));

/** Haberler: { at, news: [{title, link, site, at, summary, image}], free: [{title, image, link, worth, end, store}] } */
export async function loadNews() {
  const data = await readData('game-news.json');
  return {
    at: data?.at ?? 0,
    news: (data?.news ?? []).map(([title, link, site, at, summary, image]) => ({ title, link, site, at, summary, image })),
    free: (data?.free ?? []).map(([title, image, link, worth, end, store]) => ({ title, image, link, worth, end, store })),
  };
}

let catalog;
/** Arama kataloğu: { steam, lengthOf(steam no) }. Büyük olduğu için yalnızca oyun eklerken istenir. */
export function loadCatalog() {
  catalog ??= readData('games.json').then((data) => {
    if (!data) catalog = undefined;
    return {
      steam: (data?.steam ?? []).map(fromSteam),
      lengthOf: (source) => data?.lengths?.[source.replace('steam:', '')] ?? null,
    };
  });
  return catalog;
}

/** Kartın arkasındaki geniş görsel. Kayıtta durmaz; bilinen oyunlarda kaynağından bulunur. */
const heroes = new Map();
export const rememberHeroes = (games) => { for (const g of games) if (g.hero !== undefined) heroes.set(g.source, g.hero); };
export function heroOf(item) {
  if (heroes.has(item.source)) return heroes.get(item.source);
  const id = steamId(item);
  return id ? steamHero(id) : '';
}
