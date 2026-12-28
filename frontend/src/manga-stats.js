/** Okunan toplam bölüm ve en az bir bölümü okunmuş seri sayısı. */
export function mangaStats(list) {
  let chapters = 0;
  let series = 0;
  for (const i of list) {
    const read = i.status === 'done' ? i.total ?? i.progress ?? 0 : i.status === 'active' ? i.progress ?? 0 : 0;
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
