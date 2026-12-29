import { dayOf } from './music-model.js';
import { bestOf } from './model.js';

/** Biten kayıtların sayıldığı hobiler. Şarkı bitmez, eklenir; o yüzden müzik ayrı sayılır. */
export const FINISHED = ['kitap', 'oyun'];
const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const countsOf = (types) => Object.fromEntries(types.map((t) => [t, 0]));
/** Kaydın istatistikte sayıldığı gün: şarkıda eklendiği, ötekilerde bittiği gün. */
const dayOfItem = (i) => (i.type === 'muzik' ? dayOf(i.createdAt) : i.finishedAt);

/** period 'all' ise yıllar, bir yılsa ayları. */
function timelineOf(items, types, period) {
  let buckets = [];
  if (period === 'all') {
    const years = finishedYears(items).map(Number);
    if (years.length) for (let y = years.at(-1); y <= years[0]; y++) buckets.push({ key: String(y), label: String(y) });
  } else {
    buckets = MONTHS.map((label, m) => ({ key: `${period}-${String(m + 1).padStart(2, '0')}`, label }));
  }
  return buckets.map((b) => {
    const counts = countsOf(types);
    for (const i of items) if (dayOfItem(i)?.startsWith(b.key)) counts[i.type]++;
    return { ...b, counts, sum: types.reduce((s, t) => s + counts[t], 0) };
  });
}

/** İstatistiği olan yıllar, yeniden eskiye. */
export function finishedYears(items) {
  return [...new Set(items.map((i) => dayOfItem(i)?.slice(0, 4)).filter(Boolean))].sort().reverse();
}

/** period: 'all' veya 'YYYY'. Manga ve oyun sayıları o dönemde biten kayıtlardan, müzik o dönemde eklenen şarkılardan hesaplanır. */
export function computeStats(items, period = 'all') {
  const done = items.filter((i) =>
    i.type !== 'muzik' && i.status === 'done' && (period === 'all' || i.finishedAt?.startsWith(period)));
  const songs = items.filter((i) => i.type === 'muzik' && (period === 'all' || dayOfItem(i).startsWith(period)));

  const counts = { ...countsOf(FINISHED), muzik: songs.length };
  let chapters = 0;
  let hours = 0;
  const ratings = [];
  const genres = new Map();
  for (const i of done) {
    counts[i.type]++;
    if (i.type === 'kitap') chapters += i.total ?? i.progress ?? 0;
    if (i.type === 'oyun') hours += i.progress ?? 0;
    if (i.rating) ratings.push((i.rating / bestOf(i.type)) * 10);
    if (i.genre) {
      const key = i.genre.toLocaleLowerCase('tr');
      const g = genres.get(key) ?? { name: i.genre, count: 0 };
      g.count++;
      genres.set(key, g);
    }
  }

  return {
    total: done.length,
    counts,
    chapters,
    hours,
    avgRating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null,
    undated: done.filter((i) => !i.finishedAt).length,
    genres: [...genres.values()]
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'tr')).slice(0, 8),
    timeline: timelineOf(done, FINISHED, period),
    songs: timelineOf(songs, ['muzik'], period),
  };
}

/** 0'dan başlayan, tam sayı adımlı eksen değerleri. */
export function ticks(max) {
  const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
  const step = steps.find((s) => max / s <= 4) ?? Math.ceil(max / 4);
  const out = [];
  for (let v = 0; ; v += step) {
    out.push(v);
    if (v >= Math.max(max, 1)) return out;
  }
}
