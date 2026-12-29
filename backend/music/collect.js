// Müzik galaksisinin verisi. Kullanım: node collect.js <çıktı klasörü>
//
// GitHub'daki gizli alanlar (hiçbiri zorunlu değildir, eksikse iş atlanır):
//   YOUTUBE_API_KEY, YOUTUBE_LISTE     çalma listelerin (alt alta bağlantılar); HOBI_KODU ile şifreli yazılır
// Kayıtlar (log) herkese açık olduğu için buraya şarkı adı ya da sayısı yazılmaz.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ask as realAsk } from '../games/ask.js';
import { playlistIdsOf } from '../../frontend/src/music-model.js';
import { seal } from '../../frontend/src/lock.js';
import { mergeSongs, playlistSongs, problemOf } from './youtube.js';

// YouTube, API'den alınan bilginin yenilenmeden 30 günden uzun saklanmasına izin vermez.
const KEEP = 29 * 864e5;

/**
 * old: yayındaki şifreli dosya. YouTube o an yanıt vermezse eskisi kalır.
 * status sitedeki bağlantı penceresinde görünür: none, ok, code, list, api, key, empty, error.
 */
export async function collect({ env, old, ask = realAsk, now = Date.now() }) {
  const kept = old && now - old.at < KEEP ? old : null;
  const key = env.YOUTUBE_API_KEY?.trim();
  const link = env.YOUTUBE_LISTE?.trim();
  const code = env.HOBI_KODU?.trim();
  if (!key && !link) return { music: null, status: 'none' };
  if (!key) return { music: kept, status: 'key' };
  const lists = playlistIdsOf(link ?? '');
  if (!lists.some(Boolean)) return { music: kept, status: 'list' };
  if (!code) return { music: null, status: 'code' };
  try {
    const rows = [];
    const missing = []; // Okunamayan listelerin sırası; ötekiler yine gelir.
    for (const [n, list] of lists.entries()) {
      try {
        if (list) rows.push(...await playlistSongs(list, key, ask));
        else missing.push(n + 1);
      } catch (e) {
        if (problemOf(e) !== 'list') throw e;
        missing.push(n + 1);
      }
    }
    if (missing.length === lists.length) return { music: kept, status: 'list' };
    const songs = mergeSongs(rows);
    return { music: { at: now, ...await seal({ songs, lists: lists.length, missing }, code) }, status: songs.length ? 'ok' : 'empty' };
  } catch (e) {
    console.log(`YouTube: ${e.message}`);
    return { music: kept, status: problemOf(e) };
  }
}

const json = (path) => readFile(path, 'utf8').then(JSON.parse).catch(() => null);

async function previous() {
  const site = process.env.SITE_URL ?? 'https://fwkn1806.github.io/hobi-takip/';
  try {
    const res = await fetch(new URL(`data/music.json?t=${Date.now()}`, site), { signal: AbortSignal.timeout(20000) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2];
  if (!out) throw new Error('Çıktı klasörünü yaz: node collect.js <klasör>');
  const { music, status } = await collect({ env: process.env, old: await previous() });
  await mkdir(out, { recursive: true });
  if (music) await writeFile(join(out, 'music.json'), JSON.stringify(music));
  // Bağlantı durumları tek dosyadadır; oyun toplayıcısının yazdıkları korunur.
  const links = join(out, 'connections.json');
  await writeFile(links, JSON.stringify({ ...await json(links), music: status }));
  console.log(`Müzik: ${status}.`);
}
