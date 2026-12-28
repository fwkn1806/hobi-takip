// IGDB: telefon oyunlarının kapakları ve oyunların kaç saat sürdüğü. Anahtarı Twitch verir.
const API = 'https://api.igdb.com/v4/';
const [STEAM, ANDROID] = [1, 15]; // Dış kaynak numaraları
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const GENRES = {
  2: 'Macera', 4: 'Dövüş', 5: 'Nişancı', 7: 'Müzik', 8: 'Platform', 9: 'Bulmaca', 10: 'Yarış', 11: 'Strateji', 12: 'RYO', 13: 'Simülasyon', 14: 'Spor',
  15: 'Strateji', 16: 'Sıra tabanlı', 24: 'Taktik', 25: 'Aksiyon', 26: 'Bilgi yarışması', 30: 'Langırt', 31: 'Macera', 33: 'Arcade', 34: 'Görsel roman', 35: 'Kart oyunu', 36: 'MOBA',
};

/** Twitch anahtarıyla oturum açar, sorgu soran işlevi döndürür. */
export async function openIgdb(id, secret, ask) {
  const { access_token: token } = await ask(`https://id.twitch.tv/oauth2/token?${new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'client_credentials' })}`, { method: 'POST' });
  return async (path, body) => {
    await wait(260); // Saniyede en çok dört istek.
    return ask(API + path, { method: 'POST', body, headers: { 'Client-ID': id, Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  };
}

/** Bir telefon oyununu kısa satıra çevirir: [no, ad, yapımcı, tür, kapak, geniş görsel, Play Store adı, diğer adlar]. */
export function phoneRow(g) {
  const genre = [...new Set((g.genres ?? []).map((n) => GENRES[n]).filter(Boolean))].slice(0, 2).join(', ');
  const developer = (g.involved_companies ?? []).find((c) => c.developer)?.company?.name ?? '';
  const pack = (g.external_games ?? []).find((e) => e.external_game_source === ANDROID)?.uid ?? '';
  return [g.id, g.name, developer, genre, g.cover.image_id, (g.artworks ?? g.screenshots ?? [])[0]?.image_id ?? '', /^[\w.]{3,150}$/.test(pack) ? pack : '',
    (g.alternative_names ?? []).map((a) => a.name).filter((n) => n && n.length <= 60).slice(0, 4)];
}

/** En çok oylanan telefon oyunları. */
export async function phoneGames(query, pages = 6) {
  const rows = [];
  for (let n = 0; n < pages; n++) {
    const list = await query('games', `fields name,genres,cover.image_id,artworks.image_id,screenshots.image_id,alternative_names.name,involved_companies.developer,involved_companies.company.name,external_games.uid,external_games.external_game_source;
      where platforms = (34,39) & cover != null & version_parent = null & (themes = null | themes != (42)); sort total_rating_count desc; limit 500; offset ${n * 500};`);
    rows.push(...list.filter((g) => g.name && g.cover?.image_id).map(phoneRow));
    if (list.length < 500) break;
  }
  return rows;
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
