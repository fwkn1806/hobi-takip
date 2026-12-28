/** Okunan toplam bölüm ve en az bir bölümü okunmuş seri sayısı. */
export function mangaStats(list) {
  let chapters = 0;
  let series = 0;
  for (const i of list) {
    const read = i.status === 'done' ? i.total ?? i.progress ?? 0 : i.status === 'planned' ? 0 : i.progress ?? 0;
    chapters += Math.floor(read);
    if (read > 0 || i.status === 'done') series++;
  }
  return { chapters, series };
}

/** Murim rütbeleri ve ulaşmak için okunması gereken bölüm sayısı. */
export const RANKS = [
  [0, 'Acemi'],
  [50, 'Üçüncü sınıf savaşçı'],
  [300, 'İkinci sınıf savaşçı'],
  [1000, 'Birinci sınıf savaşçı'],
  [2500, 'Zirve ustası'],
  [5000, 'Aşkın usta'],
  [10000, 'Göksel İblis'],
];

export function rankOf(chapters) {
  const n = RANKS.findLastIndex(([need]) => chapters >= need);
  const [from, name] = RANKS[n];
  const next = RANKS[n + 1];
  return {
    name,
    next: next?.[1] ?? null,
    left: next ? next[0] - chapters : 0,
    percent: next ? ((chapters - from) / (next[0] - from)) * 100 : 100,
  };
}

/** Son okunan başta. */
export const byRecent = (a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt;

/** Aynı serinin değişik yazılışlarını eşler: "Nano Machine!" ile "nano  machine" aynıdır. */
export function titleKey(title) {
  const words = title.normalize('NFKD').toLowerCase().replace(/ı/g, 'i').replace(/[\p{M}'’]+/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // "The Hero Returns" ile "Hero Returns" aynı seridir.
  const rest = words.filter((w) => !['the', 'a', 'an'].includes(w));
  return (rest.length ? rest : words).join('');
}

/** "az önce", "5 saat önce", "2 gün önce" */
export function timeAgo(at, now = Date.now()) {
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 5) return 'az önce';
  if (minutes < 60) return `${minutes} dakika önce`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} saat önce`;
  return `${Math.floor(minutes / 1440)} gün önce`;
}

/** Olayları yerel güne göre toplar: [['Bugün', [...]], ['Dün', [...]], ['26 Aralık', [...]]] */
export function byDay(events, now = new Date()) {
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = start(now);
  const yesterday = start(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const groups = new Map();
  for (const e of events) {
    const day = start(new Date(e.at));
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(e);
  }
  const label = (day) => (day >= today ? 'Bugün' : day === yesterday ? 'Dün' : new Date(day).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }));
  return [...groups].map(([day, list]) => [label(day), list]);
}
