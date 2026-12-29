// Yayından önce oyun günlüğünü canlı siteden alır. Kullanım: node keep-log.js <çıktı klasörü>
// Alınamazsa hata verir ve yayın durur: eski site, içindeki günlükle birlikte yerinde kalır.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Canlı günlük, daha hiç yazılmadıysa null. get(ad) fetch yanıtı döndürür. */
export async function liveLog(get, wait = pause) {
  let why = '';
  for (let n = 0; n < 4; n++) {
    if (n) await wait(n * 5000);
    try {
      const res = await get('play-log.json');
      if (res.ok) {
        const log = await res.json();
        if (typeof log?.data === 'string' && typeof log.iv === 'string') return log;
        why = 'dosya bozuk';
        continue;
      }
      why = `yanıt ${res.status}`;
      if (res.status !== 404) continue;
      // Dosya yok: gerçekten ilk yayın mı, yoksa bir aksaklık mı?
      const links = await get('connections.json');
      if (links.status === 404 || (links.ok && !(await links.json()).counting)) return null;
    } catch (e) {
      why = e.message;
    }
  }
  throw new Error(`Oyun günlüğü canlı siteden alınamadı (${why}). Kaybolmasın diye yayın durduruldu.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2];
  if (!out) throw new Error('Çıktı klasörünü yaz: node keep-log.js <klasör>');
  const site = process.env.SITE_URL ?? 'https://fwkn1806.github.io/hobi-takip/';
  const log = await liveLog((name) => fetch(new URL(`data/${name}?t=${Date.now()}`, site), { signal: AbortSignal.timeout(20000) }));
  if (log) {
    await mkdir(out, { recursive: true });
    await writeFile(join(out, 'play-log.json'), JSON.stringify(log));
  }
  console.log(log ? 'Oyun günlüğü alındı.' : 'Oyun günlüğü henüz yok.');
}
