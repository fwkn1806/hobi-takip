// Çalma listelerinden gelen şarkılar. Dosyayı backend/music üretir; şifrelidir, kilidini hesabının kodu açar.
import { open } from './lock.js';
import { readData } from './games-data.js';
import { normalizeItem } from './model.js';
import { songFrom, songItem } from './music-model.js';

/**
 * { status, at, songs, lists, missing, steam }. songs yalnızca kilit açılınca dolar; status 'lock' kodun uymadığını söyler.
 * lists: bağlı liste sayısı. missing: okunamayan listelerin sırası (1'den başlar).
 */
export async function loadMusic(code) {
  const [links, box] = await Promise.all([readData('connections.json'), readData('music.json')]);
  const music = { status: links?.music ?? 'none', at: box?.at ?? 0, songs: null, lists: 0, missing: [], steam: links?.steam ?? 'none' };
  if (!box) return music;
  const mine = await open(box, code);
  if (!mine) return { ...music, status: 'lock' };
  return { ...music, lists: mine.lists ?? 1, missing: mine.missing ?? [], songs: mine.songs.map((row) => normalizeItem(songItem(row))).filter(Boolean) };
}

/** Bağlantısı yapıştırılan şarkının adı ve sanatçısı. YouTube vermezse null. */
export async function askSong(video) {
  try {
    const page = encodeURIComponent(`https://www.youtube.com/watch?v=${video}`);
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${page}`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    const { title, author_name: channel } = await res.json();
    return title ? songFrom(title, channel ?? '') : null;
  } catch {
    return null;
  }
}
