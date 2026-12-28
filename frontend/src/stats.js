import { TYPES } from './model.js';

const TYPE_KEYS = Object.keys(TYPES);
const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const emptyCounts = () => Object.fromEntries(TYPE_KEYS.map((t) => [t, 0]));

/** Bitiş tarihi olan yıllar, yeniden eskiye. */
export function finishedYears(items) {
  return [...new Set(items.filter((i) => i.finishedAt).map((i) => i.finishedAt.slice(0, 4)))].sort().reverse();
}

/** period: 'all' veya 'YYYY'. Bütün sayılar o dönemde biten kayıtlardan hesaplanır. */
export function computeStats(items, period = 'all') {
  const done = items.filter((i) =>
    i.status === 'done' && (period === 'all' || i.finishedAt?.startsWith(period)));

  const counts = emptyCounts();
  let chapters = 0;
  let hours = 0;
  const ratings = [];
  const genres = new Map();
  for (const i of done) {
    counts[i.type]++;
    if (i.type === 'kitap') chapters += i.total ?? i.progress ?? 0;
    if (i.type === 'oyun') hours += i.progress ?? 0;
    if (i.rating) ratings.push(i.rating);
    if (i.genre) {
      const key = i.genre.toLocaleLowerCase('tr');
      const g = genres.get(key) ?? { name: i.genre, count: 0 };
      g.count++;
      genres.set(key, g);
    }
  }

  let buckets;
  if (period === 'all') {
    const years = finishedYears(done).map(Number);
    buckets = [];
    if (years.length) {
      for (let y = years.at(-1); y <= years[0]; y++) buckets.push({ key: String(y), label: String(y) });
    }
  } else {
    buckets = MONTHS.map((label, m) => ({ key: `${period}-${String(m + 1).padStart(2, '0')}`, label }));
  }
  const timeline = buckets.map((b) => {
    const c = emptyCounts();
    for (const i of done) if (i.finishedAt?.startsWith(b.key)) c[i.type]++;
    return { ...b, counts: c, sum: TYPE_KEYS.reduce((s, t) => s + c[t], 0) };
  });

  return {
    total: done.length,
    counts,
    chapters,
    hours,
    avgRating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null,
    undated: done.filter((i) => !i.finishedAt).length,
    genres: [...genres.values()]
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'tr')).slice(0, 8),
    timeline,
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
