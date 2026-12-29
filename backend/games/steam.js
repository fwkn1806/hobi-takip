// Steam: kendi kitaplığın ve oynama saatlerin, bir de aramada kullanılan popüler oyun listesi.
const API = 'https://api.steampowered.com/';
const PLACE = { language: 'turkish', country_code: 'TR' };
const COVER = 'library_600x900_2x.jpg';
const HERO = 'library_hero.jpg';
// Yetişkinlere yönelik oyunlar (3) ve ağırlıkla cinsel içerik (4) aramada yer almaz.
const ADULT = new Set([3, 4]);

// Tür sayılan etiketler. Adları Türkçe olarak Steam'den gelir; "Tek oyunculu" gibi özellikler tür sayılmaz.
const GENRES = new Set([9, 19, 21, 122, 128, 599, 699, 701, 1621, 1625, 1628, 1646, 1662, 1663, 1664, 1666, 1667, 1677, 1695, 1716, 1718, 1720, 1743, 1774, 3799, 3959, 29482, 42804]);
// Bu etiketler oyunun belli bir sonu olmadığını düşündürür: MMO, MOBA, rekabetçi, e-spor.
const ENDLESS = new Set([128, 1718, 3878, 5055]);

const call = (path, params) => `${API}${path}?${new URLSearchParams(params)}`;
const store = (path, key, body) => call(path, { key, input_json: JSON.stringify(body) });

/** Profil bağlantısını, kullanıcı adını ya da 17 haneli numarayı Steam numarasına çevirir; bulunamazsa null. */
export async function steamIdOf(profile, key, ask) {
  const text = profile.trim().replace(/\/+$/, '');
  const id = text.match(/(?:^|\/profiles\/)(\d{17})$/)?.[1];
  if (id) return id;
  const name = text.match(/\/id\/([^/?#]+)/)?.[1] ?? text.match(/^[\w-]{2,64}$/)?.[0];
  if (!name) return null;
  const { response } = await ask(call('ISteamUser/ResolveVanityURL/v1/', { key, vanityurl: decodeURIComponent(name) }));
  return response?.success === 1 ? response.steamid : null;
}

const hours = (minutes) => Math.round((minutes ?? 0) / 6) / 10;

/** Sahip olduğun oyunlar: [no, ad, saat, son oynama (saniye), son iki haftadaki saat]. Kitaplık kapalıysa null. */
export async function ownedGames(steamid, key, ask) {
  const { response } = await ask(call('IPlayerService/GetOwnedGames/v1/', {
    key, steamid, include_appinfo: 'true', include_played_free_games: 'true',
    skip_unvetted_apps: 'false', // Steam küçük yapımcıların oyunlarını söylenmezse listeden çıkarır.
    format: 'json',
  }));
  if (!Array.isArray(response?.games)) return null;
  return response.games.map((g) => [g.appid, g.name, hours(g.playtime_forever), g.rtime_last_played ?? 0, hours(g.playtime_2weeks)]);
}

/** Etiket numarası → Türkçe ad. */
export async function tagNames(key, ask) {
  const { response } = await ask(call('IStoreService/GetTagList/v1/', { key, language: 'turkish' }));
  return new Map((response?.tags ?? []).map((t) => [t.tagid, t.name]));
}

/** Mağaza kaydını kısa satıra çevirir: [no, ad, yapımcı, tür, kapak, geniş görsel, sonu yok mu]. Görsel olağan addaysa 0 yazılır. */
export function storeRow(item, tags) {
  const { asset_url_format: format = '', library_capsule_2x: cover, library_capsule: small, library_hero: hero } = item.assets ?? {};
  const t = format.split('?')[1];
  const file = (name, usual) => (!name ? '' : name === usual ? 0 : t ? `${name}?${t}` : name);
  const genre = (item.tagids ?? []).filter((id) => GENRES.has(id) && tags.has(id)).slice(0, 2).map((id) => tags.get(id)).join(', ');
  return [item.appid, item.name.replace(/[™®©]/g, '').trim(), item.basic_info?.developers?.[0]?.name ?? '', genre.slice(0, 60),
    file(cover ?? small, COVER), file(hero, HERO), (item.tagids ?? []).slice(0, 5).some((id) => ENDLESS.has(id)) ? 1 : 0];
}

const WANTED = { include_assets: true, include_basic_info: true, include_tag_count: 8, include_reviews: true };

/** Verilen oyunların mağaza bilgisi, elli elli. */
export async function storeItems(ids, key, ask) {
  const found = [];
  for (let n = 0; n < ids.length; n += 50) {
    const { response } = await ask(store('IStoreBrowseService/GetItems/v1/', key, { ids: ids.slice(n, n + 50).map((appid) => ({ appid })), context: PLACE, data_request: WANTED }));
    found.push(...(response?.store_items ?? []).filter((i) => i.success === 1 && i.appid && i.name));
  }
  return found;
}

/** Aramada çıkacak popüler oyunlar, çok yorum alandan aza. */
export async function popularGames(key, ask, pages = 40) {
  const seen = new Map();
  for (const sort of [11, 12]) {
    for (let page = 0; page < pages; page++) {
      const { response } = await ask(store('IStoreQueryService/Query/v1/', key, {
        query: { start: page * 100, count: 100, sort, filters: { released_only: true, type_filters: { include_games: true } } },
        context: PLACE, data_request: WANTED,
      }));
      const list = response?.store_items ?? [];
      for (const i of list) if (i.appid && i.name && !(i.content_descriptorids ?? []).some((c) => ADULT.has(c))) seen.set(i.appid, i);
      if (list.length < 100) break;
    }
  }
  const votes = (i) => i.reviews?.summary_filtered?.review_count ?? 0;
  return [...seen.values()].sort((a, b) => votes(b) - votes(a));
}
