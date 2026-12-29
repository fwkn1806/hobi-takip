// YouTube Data API: çalma listesindeki şarkılar. Anahtar yalnızca okuma için kullanılır.
import { songFrom } from '../../frontend/src/music-model.js';

const API = 'https://www.googleapis.com/youtube/v3/playlistItems';
const PAGES = 40; // Sayfada 50 şarkı var, en çok 2000 şarkı okunur.

/** Hatayı sitede gösterilecek kısa duruma çevirir. */
export function problemOf(e) {
  if (e.status === 404 || ['playlistNotFound', 'playlistItemsNotAccessible'].includes(e.reason)) return 'list';
  if (['accessNotConfigured', 'SERVICE_DISABLED', 'API_KEY_SERVICE_BLOCKED', 'ACCESS_DENIED'].includes(e.reason)) return 'api';
  if (/quota|rateLimit/i.test(e.reason ?? '')) return 'error';
  return [400, 401, 403].includes(e.status) ? 'key' : 'error';
}

/** Listedeki şarkılar: [[video, ad, sanatçı, eklendiği an (saniye)]], yeniden eskiye. Silinmiş ya da gizlenmiş videolar atlanır. */
export async function playlistSongs(list, key, ask) {
  const rows = new Map();
  let page = '';
  for (let n = 0; n < PAGES; n++) {
    const query = new URLSearchParams({ part: 'snippet', maxResults: '50', playlistId: list, key, ...(page && { pageToken: page }) });
    const data = await ask(`${API}?${query}`);
    for (const { snippet: s } of data.items ?? []) {
      const video = s?.resourceId?.videoId;
      const at = Math.floor(Date.parse(s?.publishedAt) / 1000);
      // Kanal adı yoksa video silinmiş ya da gizlenmiştir.
      if (!video || !s.videoOwnerChannelTitle || !Number.isFinite(at)) continue;
      const { title, artist } = songFrom(s.title, s.videoOwnerChannelTitle);
      const before = rows.get(video);
      // Aynı şarkı iki kez eklenmişse ilk eklendiği gün kalır.
      if (!before || before[3] > at) rows.set(video, [video, title, artist, at]);
    }
    page = data.nextPageToken;
    if (!page) break;
  }
  return [...rows.values()].sort((a, b) => b[3] - a[3]);
}
