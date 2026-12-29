// Kartların arkasındaki başarımlar ve oyuncu sayfasının bilgileri. Kitaplıkla birlikte şifrelenir.
import { Refused } from './ask.js';

const API = 'https://api.steampowered.com/';
const call = (path, params) => `${API}${path}?${new URLSearchParams(params)}`;
const WEEK = 7 * 864e5;
const RAREST = 6;
const LATEST = 2;
const ICON = /^[\w-]{1,60}\.(jpg|png)$/i;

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
    throw e;
  }
  const opened = new Map(mine.filter((a) => a.achieved).map((a) => [a.apiname, a.unlocktime ?? 0]));
  if (!opened.size) return [0, mine.length, []];
  const { response } = await ask(call('IPlayerService/GetGameAchievements/v1/', { appid, language: 'turkish' }));
  const rows = (response?.achievements ?? []).filter((a) => opened.has(a.internal_name))
    .map((a) => [String(a.localized_name ?? '').trim().slice(0, 80), ICON.test(a.icon) ? a.icon : '', Number(a.player_percent_unlocked) || 0, opened.get(a.internal_name)])
    .filter(([name]) => name);
  const rare = [...rows].sort((a, b) => a[2] - b[2]).slice(0, RAREST);
  const fresh = [...rows].sort((a, b) => b[3] - a[3]).slice(0, LATEST);
  return [opened.size, mine.length, [...new Set([...rare, ...fresh])]];
}

/**
 * Oynadığın bütün oyunların başarımları: { list: [[no, saat, bakıldığı an, açtığın, toplam, liste], …], state }.
 * Yalnızca saati ilerleyen ya da bir haftadır bakılmayan oyunlara yeniden bakılır. late() doğru dönünce durulur, yetişmeyenin eskisi kalır.
 * state: 'ok', 'private' (Steam oyun ayrıntıların gizli) ya da 'error'.
 */
export async function collectFeats(games, before = [], { steamid, key, ask, now, late = () => false }) {
  const known = new Map(before.map((row) => [row[0], row]));
  const played = games.filter((g) => g[2] > 0).sort((a, b) => b[3] - a[3]);
  const queue = played.filter(([id, , hours]) => { const old = known.get(id); return !old || old[1] !== hours || now - old[2] > WEEK; });
  let state = 'ok';
  async function worker() {
    while (queue.length && state !== 'private' && !late()) {
      const [id, , hours] = queue.shift();
      try {
        known.set(id, [id, hours, now, ...await featsOf(id, steamid, key, ask)]);
      } catch (e) {
        state = e instanceof Refused ? 'private' : 'error';
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  return { list: played.map(([id]) => known.get(id)).filter(Boolean), state };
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
