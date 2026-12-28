// Türkçe çevirilerin bölüm sayıları. Dosyaları backend/new-chapters üretir, her kaynağın kendi dosyası vardır.
import { indexTitles, nameKeys, titleKey } from './titles.js';

const fmt = new Intl.NumberFormat('tr-TR');
const STALE = 10 * 60e3;
// data: { list: { slug: [ad, adet, son bölüm (bilinmiyorsa null ya da 0), zaman, diğer adlar, yapay zekâ çevirisi mi] }, links: { katalog no: slug } }
const sources = [
  { name: 'Okutoon', file: 'turkish.json', data: null, byKey: new Map() },
  { name: 'Webtoon Hattı', file: 'turkish-webtoonhatti.json', data: null, byKey: new Map() },
];
export const TURKISH_SOURCES = sources.map((s) => s.name).join(' ve ');
let loadedAt = 0;

export function setTurkish(name, data) {
  const source = sources.find((s) => s.name === name);
  source.data = data;
  source.byKey = indexTitles(data.list);
}

async function load({ name, file }) {
  try {
    const res = await fetch(`./data/${file}`, { cache: 'no-cache' });
    if (!res.ok || res.headers.get('content-type')?.includes('html')) return false;
    setTurkish(name, await res.json());
    return true;
  } catch (e) {
    console.warn(`${name} bölümleri yüklenemedi.`, e);
    return false;
  }
}

/** Yeni veri geldiyse true döner. Okunamayan kaynak atlanır. */
export async function loadTurkish() {
  if (Date.now() - loadedAt < STALE) return false;
  loadedAt = Date.now();
  return (await Promise.all(sources.map(load))).some(Boolean);
}

export const turkishReady = () => sources.some((s) => Object.keys(s.data?.list ?? {}).length > 0);

/**
 * Katalog serisi ya da kendi kaydın için: { chapter, exact, ai, human, found }. exact değilse sayı son bölüm değil, bölüm adedidir.
 * chapter en ileride olan kaynağındır, found her kaynağı ayrı verir: [{ name, chapter, exact, ai }]
 * ai: en ilerideki çeviri yapay zekâ işi mi. Öyleyse human, varsa insan çevirisinin geldiği yerdir.
 */
export function turkishOf(s) {
  const id = s.source?.startsWith?.('mangabaka:') ? s.source.slice(10) : s.id;
  const keys = nameKeys(s);
  const found = sources.flatMap(({ name, data, byKey }) => {
    const [, count, last, , , ai] = data?.list[data.links[id] ?? byKey.get(keys.find((k) => byKey.has(k)))] ?? [];
    return last || count ? [{ name, chapter: last || count, exact: last > 0, ai: Boolean(ai) }] : [];
  });
  if (!found.length) return null;
  found.sort((a, b) => b.chapter - a.chapter || a.ai - b.ai || b.exact - a.exact);
  const [{ chapter, exact, ai }] = found;
  return { chapter, exact, ai, human: (ai && found.find((f) => !f.ai)) || null, found };
}

/** Türkçe adla yazılmış seri: izlenen serilerden birinin çevirisiyse katalog numarası, değilse null. */
export function catalogIdOf(title) {
  const key = titleKey(title);
  for (const { data, byKey } of sources) {
    const slug = byKey.get(key);
    const id = slug && Object.keys(data.links).find((k) => data.links[k] === slug);
    if (id) return id;
  }
  return null;
}

export const turkishShort = (t) => (t.exact ? `Türkçe ${fmt.format(t.chapter)}.\u00a0bölümde` : `Türkçe ${fmt.format(t.chapter)}\u00a0bölüm`);

/** Tek kaynağın satırı: "Okutoon: 342. bölüm" */
export const turkishSource = (f) => `${f.name}: ${fmt.format(f.chapter)}${f.exact ? '.' : ''}\u00a0bölüm${f.ai ? ', yapay zekâ çevirisi' : ''}`;

/** Yapay zekâ çevirisi öndeyse insan çevirisinin geldiği yer. */
export const turkishHuman = ({ human }) => `İnsan çevirisi ${fmt.format(human.chapter)}${human.exact ? '. bölümde' : ' bölüm'}`;

/** Okuduğun seri için: kaldığın yere göre kaç Türkçe bölüm seni bekliyor. */
export function turkishFor(t, progress) {
  const by = t.ai ? ' (yapay zekâ çevirisi)' : '';
  if (!t.exact) return `Türkçesi ${fmt.format(t.chapter)} bölüm${by}`;
  const left = Math.floor(t.chapter - (progress ?? 0));
  const rest = left > 0 ? `${fmt.format(left)}\u00a0bölüm seni bekliyor` : left < 0 ? 'sen daha ileridesin' : 'çeviriye yetiştin';
  return `Türkçesi ${fmt.format(t.chapter)}. bölümde${by}, ${rest}`;
}
