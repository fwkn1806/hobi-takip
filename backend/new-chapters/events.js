// Yeni bölümleri bulan saf hesaplar. Ağ ve dosya işleri collect.js içindedir.

const DAY = 864e5;
export const KEEP_DAYS = 14;
export const MAX_EVENTS = 600;
// Bir seferde bundan büyük sıçrama yeni bölüm değil, katalog düzeltmesidir.
const MAX_JUMP = 20;

/** Katalogdaki seriden listede göstermeye yetecek kadarını alır. */
export function brief(series) {
  return {
    id: series.id,
    title: series.title,
    alt: series.romanized_title && series.romanized_title !== series.title ? series.romanized_title : undefined,
    kind: series.type,
    cover: series.cover?.x250?.x1 ?? '',
    genres: series.genres ?? [],
    tags: series.tags ?? [],
  };
}

/**
 * Önceki bölüm sayılarıyla şimdikileri karşılaştırır.
 * İlk kez görülen seri yalnızca kaydedilir; ne zaman yeni bölüm geldiği bilinemez.
 */
export function compare({ counts = {}, events = [] }, seriesList, now, tagsToKeep = null) {
  const nextCounts = { ...counts };
  const fresh = [];
  for (const series of seriesList) {
    const total = Number(series.total_chapters);
    if (!Number.isFinite(total) || total <= 0) continue;
    const before = counts[series.id];
    nextCounts[series.id] = total;
    if (before === undefined || total <= before || total - before > MAX_JUMP) continue;
    const item = brief(series);
    if (tagsToKeep) item.tags = item.tags.filter((t) => tagsToKeep.has(t));
    fresh.push({ ...item, from: before, chapter: total, at: now });
  }
  // Aynı gün art arda gelen bölümler tek satırda toplanır.
  const day = (t) => Math.floor(t / DAY);
  const older = events.filter((e) => {
    const again = fresh.find((f) => f.id === e.id && day(f.at) === day(e.at));
    if (again) again.from = Math.min(again.from, e.from);
    return !again && now - e.at < KEEP_DAYS * DAY;
  });
  return { counts: nextCounts, events: [...fresh, ...older].sort((a, b) => b.at - a.at).slice(0, MAX_EVENTS) };
}
