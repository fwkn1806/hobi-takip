// Video oyunu sayfasının verileri. Kullanım: node collect.js <çıktı klasörü>
//
// Anahtarlar GitHub'daki gizli alanlardan gelir ve hiçbiri zorunlu değildir; eksik olanın işi atlanır:
//   STEAM_API_KEY, STEAM_PROFIL, HOBI_KODU      kitaplığın ve saatlerin (şifreli yazılır)
//   TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET      telefon oyunları ve oyun süreleri
// Kayıtlar (log) herkese açık olduğu için buraya kitaplıkla ilgili sayı ya da ad yazılmaz.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ask as realAsk, Refused } from './ask.js';
import { lengthsOf, openIgdb, phoneGames } from './igdb.js';
import { ownedGames, popularGames, steamIdOf, storeItems, storeRow, tagNames } from './steam.js';
import { seal } from '../../frontend/src/lock.js';

const DAY = 864e5;

/** Bir işin sonucunu sitede gösterilecek kısa duruma çevirir. */
const problem = (e) => (e instanceof Refused ? 'key' : 'error');

/**
 * Verileri toplar. old: yayındaki dosyalar { games, steam }. Bir kaynak o an yanıt vermezse eski verisi kalır.
 * Dönen status sitedeki "Bağlantılar" penceresinde görünür: none, ok, key, profile, code, empty, error.
 */
export async function collect({ env, old, ask = realAsk, now = Date.now(), pages }) {
  const games = { at: 0, steam: [], phone: [], lengths: {}, phoneAt: 0, ...old.games };
  let steam = old.steam ?? null;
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
        steam = { at: now, ...await seal({ games: list, info: owned.map((n) => rows.get(n)).filter(Boolean) }, code) };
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
      if (!games.phone.length || now - games.phoneAt > DAY * 0.9) {
        const list = await phoneGames(query, pages);
        if (list.length) { games.phone = list; games.phoneAt = now; }
        games.lengths = { ...games.lengths, ...await lengthsOf(games.steam.map(([id]) => id), query) };
      }
      status.catalog = 'ok';
    } catch (e) {
      status.catalog = problem(e);
      console.log(`IGDB: ${e.message}`);
    }
  }
  return { games, steam, status: { ...status, at: now } };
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
  const [games, steam] = await Promise.all([previous('games.json'), previous('steam.json')]);
  const next = await collect({ env: process.env, old: { games, steam } });
  await mkdir(out, { recursive: true });
  await writeFile(join(out, 'games.json'), JSON.stringify(next.games));
  if (next.steam) await writeFile(join(out, 'steam.json'), JSON.stringify(next.steam));
  await writeFile(join(out, 'connections.json'), JSON.stringify(next.status));
  console.log(`Oyun kataloğu: ${next.games.steam.length} bilgisayar, ${next.games.phone.length} telefon oyunu. Steam: ${next.status.steam}, IGDB: ${next.status.catalog}.`);
}
