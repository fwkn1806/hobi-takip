// Video oyunu sayfasının verileri. Kullanım: node collect.js <çıktı klasörü>
//
// Anahtarlar GitHub'daki gizli alanlardan gelir ve hiçbiri zorunlu değildir; eksik olanın işi atlanır:
//   STEAM_API_KEY, STEAM_PROFIL, HOBI_KODU      kitaplığın, saatlerin ve başarımların (şifreli yazılır)
//   TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET      oyunların kaç saatte bittiği
// Kayıtlar (log) herkese açık olduğu için buraya kitaplıkla ilgili sayı ya da ad yazılmaz.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ask as realAsk, Refused } from './ask.js';
import { collectNews, ownNews } from './news.js';
import { addPlay } from './play-log.js';
import { collectFeats, playerOf } from './achievements.js';
import { lengthsOf, openIgdb } from './igdb.js';
import { ownedGames, popularGames, steamIdOf, storeItems, storeRow, tagNames } from './steam.js';
import { open, seal } from '../../frontend/src/lock.js';

const DAY = 864e5;
// Kendi oyunlarının duyurularına en çok bu kadar süre ayrılır, yetişmeyenin eskisi kalır.
const NEWS_MS = 60000;
// Başarımlar için de öyle. İlk seferde yetişmeyen oyunlar sonraki yenilemelerde tamamlanır.
const FEATS_MS = 75000;

/** Bir işin sonucunu sitede gösterilecek kısa duruma çevirir. */
const problem = (e) => (e instanceof Refused ? 'key' : 'error');

/**
 * Verileri toplar. old: yayındaki dosyalar { games, steam, log }. Bir kaynak o an yanıt vermezse eski verisi kalır.
 * Dönen status sitedeki "Bağlantılar" penceresinde görünür: none, ok, key, profile, code, empty, error.
 */
export async function collect({ env, old, ask = realAsk, now = Date.now(), pages }) {
  const { at = 0, steam: rows = [], lengths = {}, lengthsAt = 0 } = old.games ?? {};
  const games = { at, steam: rows, lengths, lengthsAt };
  let steam = old.steam ?? null;
  let log = old.log ?? null;
  const status = { steam: 'none', catalog: 'none' };
  const key = env.STEAM_API_KEY?.trim();
  const profile = env.STEAM_PROFIL?.trim();
  const code = env.HOBI_KODU?.trim();
  let owned = [];

  if (key) {
    try {
      const tags = await tagNames(key, ask);
      // Arama listesi günde bir yenilenir, saatler her seferinde.
      if (!games.steam.length || now - games.at > DAY * 0.9) {
        const list = await popularGames(key, ask, pages);
        if (list.length) { games.steam = list.map((i) => storeRow(i, tags)); games.at = now; }
      }
      const id = profile ? await steamIdOf(profile, key, ask) : null;
      const list = id ? await ownedGames(id, key, ask) : null;
      if (!code) status.steam = 'code';
      else if (!id) status.steam = 'profile';
      else if (!list) status.steam = 'empty';
      else {
        owned = list.map(([appid]) => appid);
        const rows = new Map((await storeItems(owned, key, ask)).map((i) => [i.appid, storeRow(i, tags)]));
        const before = steam && await open(steam, code);
        const played = list.filter((g) => g[3]).sort((a, b) => b[3] - a[3]).map(([appid]) => appid);
        const start = Date.now();
        const [news, feats, player] = await Promise.all([
          ownNews(played, before?.news, ask, now, () => Date.now() > start + NEWS_MS),
          collectFeats(list, before?.feats, { steamid: id, key, ask, now, late: () => Date.now() > start + FEATS_MS }),
          playerOf(id, key, ask),
        ]);
        console.log(`Başarımlar: ${feats.state}, ${feats.list.some((f) => f[3]) ? 'kartlarda görünüyor' : 'gösterilecek bir şey yok'}.${feats.trouble.length ? ` Bazı oyunlar okunamadı: ${feats.trouble.join(', ')}.` : ''}`);
        // Günlük bu kodla açılamıyorsa kod yanlıştır; olduğu gibi kalır.
        const diary = log && await open(log, code);
        const counted = !log || diary ? addPlay(diary, list, now) : null;
        if (counted) log = await seal(counted, code);
        else console.log('Oyun günlüğü açılamadı, olduğu gibi kaldı.');
        steam = { at: now, ...await seal({
          games: list, info: owned.map((n) => rows.get(n)).filter(Boolean), news, countedFrom: counted?.from ?? 0,
          feats: feats.list, featsState: feats.state, player: player ?? before?.player ?? null,
        }, code) };
        status.steam = 'ok';
      }
    } catch (e) {
      status.steam = problem(e);
      console.log(`Steam: ${e.message}`);
    }
  }

  if (env.TWITCH_CLIENT_ID?.trim() && env.TWITCH_CLIENT_SECRET?.trim()) {
    try {
      const query = await openIgdb(env.TWITCH_CLIENT_ID.trim(), env.TWITCH_CLIENT_SECRET.trim(), ask);
      if (now - games.lengthsAt > DAY * 0.9) {
        games.lengths = { ...games.lengths, ...await lengthsOf(games.steam.map(([id]) => id), query) };
        games.lengthsAt = now;
      }
      status.catalog = 'ok';
    } catch (e) {
      status.catalog = problem(e);
      console.log(`IGDB: ${e.message}`);
    }
  }
  return { games, steam, log, status: { ...status, counting: !!log, at: now } };
}

/** Yayındaki dosya. Yoksa ya da okunamıyorsa null: anahtarlar varken hepsi yeniden toplanabilir. */
async function previous(name) {
  const site = process.env.SITE_URL ?? 'https://fwkn1806.github.io/hobi-takip/';
  try {
    const res = await fetch(new URL(`data/${name}?t=${Date.now()}`, site), { signal: AbortSignal.timeout(20000) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2];
  if (!out) throw new Error('Çıktı klasörünü yaz: node collect.js <klasör>');
  const [games, steam, oldNews] = await Promise.all(['games.json', 'steam.json', 'game-news.json'].map(previous));
  // Günlüğü keep-log.js getirir. Dosya yoksa henüz başlamamıştır; bozuksa burada durulur ve üstüne yazılmaz.
  const log = await readFile(join(out, 'play-log.json'), 'utf8').then(JSON.parse, (e) => { if (e.code === 'ENOENT') return null; throw e; });
  const [next, news] = await Promise.all([collect({ env: process.env, old: { games, steam, log } }), collectNews({ old: oldNews, ask: realAsk })]);
  await mkdir(out, { recursive: true });
  await writeFile(join(out, 'games.json'), JSON.stringify(next.games));
  if (next.steam) await writeFile(join(out, 'steam.json'), JSON.stringify(next.steam));
  if (next.log) await writeFile(join(out, 'play-log.json'), JSON.stringify(next.log));
  await writeFile(join(out, 'connections.json'), JSON.stringify(next.status));
  await writeFile(join(out, 'game-news.json'), JSON.stringify(news));
  console.log(`Oyun kataloğu: ${next.games.steam.length} oyun. Steam: ${next.status.steam}, IGDB: ${next.status.catalog}.`);
  console.log(`Haberler: ${news.news.length} haber, ${news.free.length} bedava oyun.`);
}
