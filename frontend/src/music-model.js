// Müzik sayfasının kuralları: bağlantıdan şarkı bulma, adları sadeleştirme, şarkıları aylara dağıtma.
// Hem site hem çalma listesi toplayıcısı (backend/music) kullanır.
import { foldText } from './titles.js';

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
/** Galaksideki en çok yörünge ve gezegen. Fazlası hem okunmaz hem telefonu yorar; Ara'da hepsi bulunur. */
export const MAX_RINGS = 12;
export const MAX_PLANETS = 300;

const VIDEO = /^[A-Za-z0-9_-]{11}$/;

function asUrl(text) {
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    return /(^|\.)(youtube\.com|youtu\.be)$/i.test(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

/** YouTube ya da YouTube Music şarkı bağlantısındaki video numarası; yoksa null. */
export function videoIdOf(text) {
  const url = asUrl(text.trim());
  if (!url) return null;
  const path = url.pathname.split('/').filter(Boolean);
  const id = /youtu\.be$/i.test(url.hostname) ? path[0] : url.searchParams.get('v') ?? (['shorts', 'embed', 'live', 'v'].includes(path[0]) ? path[1] : null);
  return id && VIDEO.test(id) ? id : null;
}

/** Çalma listesi bağlantısındaki ya da tek başına yazılmış liste numarası; yoksa null. */
export function playlistIdOf(text) {
  const clean = text.trim();
  const id = asUrl(clean)?.searchParams.get('list') ?? clean;
  // Tarayıcıda listenin sayfası açıkken adres "VL" ile başlar, numara ondan sonrasıdır.
  const bare = id.startsWith('VL') ? id.slice(2) : id;
  return /^[A-Za-z0-9_-]{12,80}$/.test(bare) ? bare : null;
}

/** Alt alta (ya da boşlukla, virgülle ayrılmış) yazılan listelerin numaraları, yazıldığı sırayla. Tanınmayan bağlantının yeri null kalır. */
export function playlistIdsOf(text) {
  const parts = text.replace(/https?:/g, ' $&').split(/[\s,;]+/).filter((p) => p.includes('/') || playlistIdOf(p));
  const ids = parts.map(playlistIdOf);
  return ids.filter((id, n) => id === null || ids.indexOf(id) === n);
}

/** Yazılan puan: "7.4" ya da "7,4". Boş yazı 0 (puansız), 0-10 dışında kalan ya da sayı olmayan yazı null verir. */
export function readScore(text) {
  const clean = text.trim().replace(',', '.');
  if (!clean) return 0;
  const n = /^\d{1,2}(\.\d*)?$/.test(clean) ? Math.round(Number(clean) * 10) / 10 : 11;
  return n <= 10 ? n : null;
}

/** Aynı şarkı elle de eklense listeden de gelse aynı kayıt numarasını alır, iki kez görünmez. */
export const songId = (video) => `yt-${[...video].map((c) => c.charCodeAt(0).toString(16)).join('')}`;
export const coverUrl = (video) => `https://i.ytimg.com/vi/${video}/hqdefault.jpg`;
export const videoOf = (item) => item.cover.match(/^https:\/\/i\.ytimg\.com\/vi\/([A-Za-z0-9_-]{11})\//)?.[1] ?? null;

const NOISE = /official|video|audio|lyrics?|visuali[sz]er|remaster(ed)?|resm[iî]|klip|sözleri|\bm\/?v\b|\b(hd|hq|4k)\b/iu;

/** Video adından şarkıyı ve sanatçıyı çıkarır: "Sanatçı - Şarkı (Official Video)" + "SanatçıVEVO" → Şarkı, Sanatçı. */
export function songFrom(title, channel) {
  const topic = / - Topic$/i.test(channel);
  let artist = channel.replace(/ - Topic$/i, '').replace(/\s*(VEVO|Official( Channel)?|Resmi Kanal[ıi]?)$/i, '').trim();
  let song = title.trim();
  if (!topic) {
    song = song.replace(/\s*[([]([^()[\]]*)[)\]]/g, (all, inner) => (NOISE.test(inner) ? '' : all)).replace(/\s*[|｜].*$/u, '').trim();
    const [, left, right] = song.match(/^(.+?)\s+[-–—]\s+(.+)$/u) ?? [];
    if (left) {
      const tight = (s) => foldText(s).replace(/[^\p{L}\p{N}]/gu, '');
      // Bazı kanallar "Şarkı - Sanatçı" yazar; kanalın adı hangisine uyuyorsa sanatçı odur.
      if (tight(right) === tight(artist)) { song = left; artist = right; } else { artist = left; song = right; }
    }
  }
  return { title: (song || title.trim()).slice(0, 200), artist: artist.slice(0, 200) };
}

const two = (n) => String(n).padStart(2, '0');
export const dayOf = (time) => { const d = new Date(time); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
export const monthOf = (time) => dayOf(time).slice(0, 7);

/** "2026-12" → "Aralık"; içinde bulunulan yıl değilse yılı da yazar. short: "Aralık ’25". */
export function monthName(key, { now = Date.now(), short = false } = {}) {
  const [year, month] = key.split('-');
  const name = MONTHS[Number(month) - 1];
  if (Number(year) === new Date(now).getFullYear()) return name;
  return short ? `${name} ’${year.slice(2)}` : `${name} ${year}`;
}

/** Çalma listesinin satırını sitenin kaydına çevirir. */
export const songItem = ([video, title, artist, seconds]) => ({
  id: songId(video), type: 'muzik', title, creator: artist, status: 'done', cover: coverUrl(video),
  createdAt: seconds * 1000, updatedAt: seconds * 1000, finishedAt: dayOf(seconds * 1000),
});

/** Kendi kayıtların ile çalma listesi. Not ya da puan verdiğin şarkının kendi kaydı listeninkinin yerine geçer. */
export function withPlaylist(items, songs) {
  if (!songs?.length) return items;
  const own = new Set(items.map((i) => i.id));
  return [...items, ...songs.filter((s) => !own.has(s.id))];
}

const newest = (a, b) => b.createdAt - a.createdAt || a.title.localeCompare(b.title, 'tr');
export const artistKey = (song) => foldText(song.creator).trim();

/** Şarkı eklenen yıllar, yeniden eskiye. */
export const yearsOf = (songs) => [...new Set(songs.map((s) => new Date(s.createdAt).getFullYear()))].sort((a, b) => b - a);

/**
 * Galakside görünecek şarkılar. period 'son' (şarkı eklenen son 12 ay) ya da yıl; must her durumda görünecek şarkı.
 * months[0] en yeni ay, yani en içteki yörüngedir. left, sığmadığı için görünmeyen şarkı sayısıdır.
 */
/** En sevdiklerim: 7 ve üstü puan alanların en yüksek 10 tanesi, yüksekten düşüğe. */
export const LOVED = 7;
export const bestSongs = (songs) => songs.filter((s) => s.rating >= LOVED).sort((a, b) => b.rating - a.rating || newest(a, b)).slice(0, 10);

export function buildGalaxy(songs, { period = 'son', must = null, planets = MAX_PLANETS } = {}) {
  const sorted = songs.filter((s) => period === 'son' || new Date(s.createdAt).getFullYear() === Number(period)).sort(newest);
  const months = [...new Set(sorted.map((s) => monthOf(s.createdAt)))].slice(0, MAX_RINGS);
  const inside = sorted.filter((s) => months.includes(monthOf(s.createdAt)));
  let shown = inside;
  if (inside.length > planets) {
    // Kalabalık aylar kırpılır, az şarkılı ayların hepsi kalır.
    const count = months.map((m) => inside.filter((s) => monthOf(s.createdAt) === m).length);
    let limit = Math.max(...count);
    while (count.reduce((sum, n) => sum + Math.min(n, limit), 0) > planets) limit--;
    const used = {};
    const keep = new Set([must, ...bestSongs(inside).map((s) => s.id)]);
    shown = inside.filter((s) => { const m = monthOf(s.createdAt); used[m] = (used[m] ?? 0) + 1; return used[m] <= limit || keep.has(s.id); });
  }
  return { months, songs: shown.map((song) => ({ song, ring: months.indexOf(monthOf(song.createdAt)) })), all: inside, left: inside.length - shown.length };
}

/** En çok eklenen sanatçılar: [{ key, name, count }]. Adı yazılmamış şarkılar sayılmaz. */
export function topArtists(songs) {
  const map = new Map();
  for (const s of songs) {
    const key = artistKey(s);
    if (!key) continue;
    const a = map.get(key) ?? { key, name: s.creator, count: 0 };
    a.count++;
    map.set(key, a);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'tr'));
}
