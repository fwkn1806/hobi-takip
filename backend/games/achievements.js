// Kartların arkasındaki başarımlar ve oyuncu sayfasının bilgileri. Kitaplıkla birlikte şifrelenir.
import { Refused } from './ask.js';

const API = 'https://api.steampowered.com/';
const call = (path, params) => `${API}${path}?${new URLSearchParams(params)}`;
const WEEK = 7 * 864e5;
const RAREST = 6;
const LATEST = 2;
const ICON = /^[\w-]{1,60}\.(jpg|png)$/i;

const row = (a, at) => [String(a.localized_name ?? a.name ?? '').trim().slice(0, 80), ICON.test(a.icon) ? a.icon : '', Number(a.player_percent_unlocked) || 0, at];

/** Steam bazı oyunlarda başarımları sorunca hep 500 döndürür. Onlarda açtıkların bu yoldan gelir, ne zaman açtığın bilinmez. */
async function topFeats(appid, steamid, key, ask) {
  const { response } = await ask(call('IPlayerService/GetTopAchievementsForGames/v1/', { key, steamid, language: 'turkish', max_achievements: 5000, 'appids[0]': appid }));
  const game = response?.games?.find((g) => g.appid === appid);
  if (!game?.total_achievements) return null;
  const rows = (game.achievements ?? []).map((a) => row(a, 0)).filter(([name]) => name);
  return [rows.length, game.total_achievements, rows.sort((a, b) => a[2] - b[2]).slice(0, RAREST)];
}

/**
 * Bir oyunun başarımları: [açtığın, toplam, [[ad, simge, oyuncuların yüzde kaçında var, açtığın an (sn)], …]].
 * Liste en nadir altı ve en yeni iki başarımdır. Başarımı olmayan oyunda [0, 0, []].
 */
export async function featsOf(appid, steamid, key, ask) {
  let mine;
  try {
    mine = (await ask(call('ISteamUserStats/GetPlayerAchievements/v1/', { key, steamid, appid }))).playerstats?.achievements ?? [];
  } catch (e) {
    // Steam, başarımı olmayan oyunda 400 döndürür.
    if (e instanceof Refused && e.status === 400) return [0, 0, []];
    const other = e.status === 500 && await topFeats(appid, steamid, key, ask).catch(() => null);
    if (other) return other;
    throw e;
  }
  const opened = new Map(mine.filter((a) => a.achieved).map((a) => [a.apiname, a.unlocktime ?? 0]));
  if (!opened.size) return [0, mine.length, []];
  const { response } = await ask(call('IPlayerService/GetGameAchievements/v1/', { appid, language: 'turkish' }));
  const rows = (response?.achievements ?? []).filter((a) => opened.has(a.internal_name))
    .map((a) => row(a, opened.get(a.internal_name)))
    .filter(([name]) => name);
  const rare = [...rows].sort((a, b) => a[2] - b[2]).slice(0, RAREST);
  const fresh = [...rows].sort((a, b) => b[3] - a[3]).slice(0, LATEST);
  return [opened.size, mine.length, [...new Set([...rare, ...fresh])]];
}

/**
 * Oynadığın bütün oyunların başarımları: { list: [[no, saat, bakıldığı an, açtığın, toplam, liste], …], state, trouble }.
 * Yalnızca saati ilerleyen ya da bir haftadır bakılmayan oyunlara yeniden bakılır. late() doğru dönünce durulur, yetişmeyenin eskisi kalır.
 * Bir oyunun okunamaması ötekileri durdurmaz. state: 'ok', hepsi geri çevrildiyse 'private' (Steam oyun ayrıntıların gizli), eldekiler de yoksa 'error'.
 * trouble okunamayan oyunların hata türleridir (ör. 'HTTP 500'); oyun adı ve sayısı içermez, kayda yazılabilir.
 */
export async function collectFeats(games, before = [], { steamid, key, ask, now, late = () => false }) {
  const known = new Map(before.map((row) => [row[0], row]));
  const played = games.filter((g) => g[2] > 0).sort((a, b) => b[3] - a[3]);
  const queue = played.filter(([id, , hours]) => { const old = known.get(id); return !old || old[1] !== hours || now - old[2] > WEEK; });
  const trouble = new Set();
  let read = 0;
  let refused = 0;
  const locked = () => !read && refused >= 6; // Hepsi geri çevriliyorsa profil gizlidir, kalanına sorulmaz.
  async function worker() {
    while (queue.length && !locked() && !late()) {
      const [id, , hours] = queue.shift();
      try {
        known.set(id, [id, hours, now, ...await featsOf(id, steamid, key, ask)]);
        read++;
      } catch (e) {
        if (e instanceof Refused) refused++;
        trouble.add(e.message);
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  const list = played.map(([id]) => known.get(id)).filter(Boolean);
  const state = read || !trouble.size ? 'ok' : refused ? 'private' : list.length ? 'ok' : 'error';
  return { list, state, trouble: [...trouble] };
}

/** Oyuncu: { name, avatar, since (sn), level }. Bilgi gelmezse alan boş kalır, kitaplık yine yazılır. */
export async function playerOf(steamid, key, ask) {
  const quiet = (path, params) => ask(call(path, { key, ...params })).then((r) => r.response, () => null);
  const [who, badge] = await Promise.all([quiet('ISteamUser/GetPlayerSummaries/v2/', { steamids: steamid }), quiet('IPlayerService/GetSteamLevel/v1/', { steamid })]);
  const p = who?.players?.[0];
  if (!p) return null;
  return {
    name: String(p.personaname ?? '').slice(0, 60),
    avatar: /^https:\/\/avatars\.[\w.]*(steamstatic\.com|akamaihd\.net)\/\w+_full\.jpg$/.test(p.avatarfull ?? '') ? p.avatarfull : '',
    since: p.timecreated ?? 0,
    level: badge?.player_level ?? null,
  };
}
