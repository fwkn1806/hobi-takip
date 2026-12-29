// Oyun kartlarının kuralları. Oyunun nerede oynandığı ve sonunun olup olmadığı kaydın etiketlerinde durur.
import { foldText } from './titles.js';

// 'telefon' yalnızca eskiden yapılmış kartlarda bulunur, yeni kartta seçilmez.
export const PLATFORMS = { steam: 'Steam', telefon: 'Telefon', diger: 'Başka yer' };
const ENDLESS = 'sonsuz';
/** Seviye başına saat: sonu olmayan oyunların kartı renklenmek yerine seviye atlar. */
export const LEVEL = 100;

export const hoursOf = (item) => item.progress ?? 0;
export const isEndless = (item) => item.tags.includes(ENDLESS);
export const platformOf = (item) => Object.keys(PLATFORMS).find((p) => item.tags.includes(p)) ?? (item.source.startsWith('steam:') ? 'steam' : '');
export const steamId = (item) => (item.source.startsWith('steam:') ? Number(item.source.slice(6)) : null);

/** Kaydın etiketlerini yeni yer ve son bilgisiyle yazar. */
export const gameTags = ({ platform, endless }) => [platform, endless && ENDLESS].filter(Boolean);

export const levelOf = (item) => 1 + Math.floor(hoursOf(item) / LEVEL);
export const metalOf = (level) => (level > 6 ? 'gold' : level > 3 ? 'silver' : level > 1 ? 'bronze' : '');

/**
 * Kartın yüzde kaçı renkli. Bitmeyen kart tam dolmaz; süresi bilinmeyen oyun da
 * oynadıkça renklenir ama yüzde yazmaz (label null döner).
 */
export function fillOf(item) {
  const hours = hoursOf(item);
  if (item.status === 'done') return { percent: 100, label: null };
  if (isEndless(item)) return { percent: 100, label: `Seviye ${levelOf(item)}` };
  if (!item.total) return { percent: Math.round((hours / (hours + 20)) * 100), label: null };
  const percent = Math.min(99, Math.round((hours / item.total) * 100));
  return { percent, label: `%${percent}` };
}

/** Steam'deki saat kayıttakinden ilerideyse kaydı ona çeker. library: Map(steam no → saat). Değişen kayıtlar döner. */
export function syncHours(items, library) {
  return items.filter((i) => i.type === 'oyun' && (library.get(steamId(i)) ?? 0) > hoursOf(i))
    .map((i) => ({ ...i, progress: library.get(steamId(i)) }));
}

/** Steam mağaza bağlantısından ya da düz numaradan oyunun numarası. */
export const steamLink = (text) => Number(text.trim().match(/^(?:.*steampowered\.com\/app\/|.*steamcommunity\.com\/app\/)?(\d{1,9})(?:\D.*)?$/)?.[1] ?? 0) || null;

/** Adında aranan geçen oyunlar; adı aranan sözle başlayanlar önce. */
export function searchGames(games, query, max = 40) {
  const q = foldText(query.trim());
  if (!q) return [];
  const [first, rest] = [[], []];
  for (const g of games) {
    const name = foldText(g.title);
    if (name.startsWith(q)) first.push(g);
    else if (name.includes(q) || g.names?.some((n) => foldText(n).includes(q))) rest.push(g);
    if (first.length === max) break;
  }
  return [...first, ...rest].slice(0, max);
}

const words = (text) => foldText(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const NUMBER = /^(\d+|[ivx]+)$/;
/** Haber başlığında oyunun adı geçiyor mu? "Hades" kartı "Hades II" haberini almaz; kısa adlar başka sözle karışır. */
export function mentions(headline, title) {
  const name = words(title);
  if (name.join('').length < 4) return false;
  const text = words(headline);
  return text.some((_, i) => name.every((w, k) => text[i + k] === w) && !NUMBER.test(text[i + name.length] ?? ''));
}
