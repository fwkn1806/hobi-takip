// Oyun sayfasının dışarıdan gelen bilgileri: Steam kitaplığın, arama kataloğu ve bağlantıların durumu.
// Dosyaları backend/games üretir. Kitaplık şifrelidir; kodu hesabının numarasından çıkar ve yalnızca giriş yapınca bilinir.
import { open } from './lock.js';
import { steamId } from './games-model.js';

const STEAM_FILES = 'https://shared.steamstatic.com/store_item_assets/steam/apps/';
const IGDB_FILES = 'https://images.igdb.com/igdb/image/upload/';
const PLAY = 'hobi-takip:play-store';
const COVER = 'library_600x900_2x.jpg';
const HERO = 'library_hero.jpg';

export const steamCover = (id, file = 0) => (file === '' ? '' : `${STEAM_FILES}${id}/${file || COVER}`);
const steamHero = (id, file = 0) => (file === '' ? '' : `${STEAM_FILES}${id}/${file || HERO}`);

/** Toplayıcının kısa satırlarını sitenin oyun kaydına çevirir. */
const fromSteam = ([id, title, creator, genre, cover, hero, endless]) => ({
  source: `steam:${id}`, title, creator, genre, cover: steamCover(id, cover), hero: steamHero(id, hero), endless: !!endless, platform: 'steam',
});
const fromPhone = ([id, title, creator, genre, cover, art, , names]) => ({
  source: `igdb:${id}`, title, creator, genre, names, cover: `${IGDB_FILES}t_cover_big_2x/${cover}.jpg`, hero: art ? `${IGDB_FILES}t_720p/${art}.jpg` : '', endless: true, platform: 'telefon',
});

/** Hesabın kodu: GitHub'a HOBI_KODU olarak yazılır, kitaplığın kilidini açar. */
export async function accountCode(userId) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`hobi-takip-kodu:${userId}`)));
  return [...hash.slice(0, 20)].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('').replace(/(.{5})(?=.)/g, '$1-');
}

async function read(name) {
  try {
    const res = await fetch(`./data/${name}`, { cache: 'no-cache' });
    return res.ok && !res.headers.get('content-type')?.includes('html') ? await res.json() : null;
  } catch {
    return null;
  }
}

/** Steam: { status, checkedAt, games: [{…, hours, playedAt, recent}] | null, news }. news oyunlarının duyurularıdır. status 'lock' kodun uymadığını söyler. */
export async function loadLibrary(code) {
  const [links, box] = await Promise.all([read('connections.json'), read('steam.json')]);
  const library = { status: links?.steam ?? 'none', catalog: links?.catalog ?? 'none', checkedAt: box?.at ?? 0, games: null };
  if (!box) return library;
  const mine = await open(box, code);
  if (!mine) return { ...library, status: 'lock' };
  const info = new Map(mine.info.map((row) => [row[0], fromSteam(row)]));
  library.games = mine.games.map(([id, name, hours, playedAt, recent]) => ({
    ...(info.get(id) ?? fromSteam([id, name, '', '', 0, 0, 0])), hours, playedAt: playedAt * 1000, recent,
  })).sort((a, b) => b.playedAt - a.playedAt || b.hours - a.hours);
  library.news = mine.news ?? [];
  return library;
}
export const hoursById = (library) => new Map((library.games ?? []).map((g) => [Number(g.source.slice(6)), g.hours]));

/** Haberler: { at, news: [{title, link, site, at, summary, image}], free: [{title, image, link, worth, end, store}] } */
export async function loadNews() {
  const data = await read('game-news.json');
  return {
    at: data?.at ?? 0,
    news: (data?.news ?? []).map(([title, link, site, at, summary, image]) => ({ title, link, site, at, summary, image })),
    free: (data?.free ?? []).map(([title, image, link, worth, end, store]) => ({ title, image, link, worth, end, store })),
  };
}

let catalog;
/** Arama kataloğu: { steam, phone, lengthOf(steam no) }. Büyük olduğu için yalnızca oyun eklerken istenir. */
export function loadCatalog() {
  catalog ??= read('games.json').then((data) => {
    if (!data) catalog = undefined;
    return {
      steam: (data?.steam ?? []).map(fromSteam),
      phone: (data?.phone ?? []).map(fromPhone),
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

/** Play Store'dan gelen uygulamalar bu tarayıcıda durur: kart olmayanı buluta yazmaya gerek yok. */
export function playList(next) {
  try {
    if (next) localStorage.setItem(PLAY, JSON.stringify(next));
    return JSON.parse(localStorage.getItem(PLAY)) ?? [];
  } catch {
    return next ?? [];
  }
}
