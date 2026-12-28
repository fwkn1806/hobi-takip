// Türkçe çevirilerin bölüm sayıları. Dosyayı backend/new-chapters/turkish.js üretir.
import { indexTitles, nameKeys } from './titles.js';

const fmt = new Intl.NumberFormat('tr-TR');
const STALE = 10 * 60e3;
let data = null; // { list: { slug: [ad, adet, son bölüm (bilinmiyorsa null ya da 0)] }, links: { katalog no: slug } }
let byKey = new Map();
let loadedAt = 0;

export function setTurkish(next) {
  data = next;
  byKey = indexTitles(next.list);
}

/** Yeni veri geldiyse true döner. Okunamazsa site Türkçe bilgisi olmadan çalışır. */
export async function loadTurkish() {
  if (Date.now() - loadedAt < STALE) return false;
  loadedAt = Date.now();
  try {
    const res = await fetch('./data/turkish.json', { cache: 'no-cache' });
    if (!res.ok || res.headers.get('content-type')?.includes('html')) return false;
    setTurkish(await res.json());
    return true;
  } catch (e) {
    console.warn('Türkçe bölümler yüklenemedi.', e);
    return false;
  }
}

export const turkishReady = () => Object.keys(data?.list ?? {}).length > 0;

/** Katalog serisi ya da kendi kaydın için: { chapter, exact }. exact değilse sayı son bölüm değil, bölüm adedidir. */
export function turkishOf(s) {
  if (!data) return null;
  const id = s.source?.startsWith?.('mangabaka:') ? s.source.slice(10) : s.id;
  const slug = data.links[id] ?? byKey.get(nameKeys(s).find((k) => byKey.has(k)));
  const found = data.list[slug];
  return found ? { chapter: found[2] || found[1], exact: found[2] > 0 } : null;
}

export const turkishShort = (t) => (t.exact ? `Türkçe ${fmt.format(t.chapter)}.\u00a0bölümde` : `Türkçe ${fmt.format(t.chapter)}\u00a0bölüm`);

/** Okuduğun seri için: kaldığın yere göre kaç Türkçe bölüm seni bekliyor. */
export function turkishFor(t, progress) {
  if (!t.exact) return `Türkçesi ${fmt.format(t.chapter)} bölüm`;
  const left = Math.floor(t.chapter - (progress ?? 0));
  return left > 0 ? `Türkçesi ${fmt.format(t.chapter)}. bölümde, ${fmt.format(left)}\u00a0bölüm seni bekliyor` : `Türkçesi ${fmt.format(t.chapter)}. bölümde, çeviriye yetiştin`;
}
