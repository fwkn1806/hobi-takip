// IGDB: oyunların ortalama kaç saatte bittiği. Anahtarı Twitch verir.
const API = 'https://api.igdb.com/v4/';
const STEAM = 1; // Dış kaynak numarası
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Twitch anahtarıyla oturum açar, sorgu soran işlevi döndürür. */
export async function openIgdb(id, secret, ask) {
  const { access_token: token } = await ask(`https://id.twitch.tv/oauth2/token?${new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'client_credentials' })}`, { method: 'POST' });
  return async (path, body) => {
    await wait(260); // Saniyede en çok dört istek.
    return ask(API + path, { method: 'POST', body, headers: { 'Client-ID': id, Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  };
}

/** Steam oyunlarının ortalama kaç saatte bittiği: { steam no: saat }. */
export async function lengthsOf(steamIds, query) {
  const lengths = {};
  for (let n = 0; n < steamIds.length; n += 400) {
    const ids = steamIds.slice(n, n + 400);
    const links = await query('external_games', `fields uid,game; where external_game_source = ${STEAM} & uid = (${ids.map((i) => `"${Number(i)}"`).join(',')}); limit 500;`);
    const steamOf = new Map(links.filter((l) => l.game).map((l) => [l.game, l.uid]));
    if (!steamOf.size) continue;
    const times = await query('game_time_to_beats', `fields game_id,normally,hastily; where game_id = (${[...steamOf.keys()].join(',')}); limit 500;`);
    for (const t of times) {
      const seconds = t.normally || t.hastily;
      if (seconds > 0) lengths[steamOf.get(t.game_id)] = Math.max(1, Math.round(seconds / 3600));
    }
  }
  return lengths;
}
