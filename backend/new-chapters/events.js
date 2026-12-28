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
  return { counts: nextCounts, events: merge(fresh, events, now, KEEP_DAYS) };
}

/** Yeni olayları eskilere ekler. Aynı gün art arda gelen bölümler tek satırda toplanır, günü geçenler silinir. */
function merge(fresh, events, now, keepDays) {
  const day = (t) => Math.floor(t / DAY);
  const older = events.filter((e) => {
    const again = fresh.find((f) => f.id === e.id && f.site === e.site && day(f.at) === day(e.at));
    if (again) again.from = Math.min(again.from, e.from);
    return !again && now - e.at < keepDays * DAY;
  });
  return [...fresh, ...older].sort((a, b) => b.at - a.at).slice(0, MAX_EVENTS);
}

// Türkçe bölümler. Türkiye yıl boyu UTC+3'tedir; siteler yalnızca günü yazar.
export const KEEP_DAYS_TR = 7;
const dayInTurkey = (t) => new Date(t + 3 * 36e5).toISOString().slice(0, 10);

/**
 * Seri sayfasındaki bölümlerden yeni geleni bulur: { from, chapter, at } ya da null.
 * chapters: [{ n, day: '2026-12-28' }]. before: bilinen son bölüm; yoksa son günden önceki bölüm sayılır.
 * Bütün bölümleri aynı gün yüklenmiş seri, yalnızca newSeries verilirse yeni sayılır.
 */
export function latestChapters(chapters, before, now, newSeries = false) {
  const top = chapters.reduce((a, c) => (c.day && c.n > (a?.n ?? 0) ? c : a), null);
  if (!top) return null;
  const at = top.day >= dayInTurkey(now) ? now : Date.parse(`${top.day}T09:00:00Z`);
  if (now - at >= KEEP_DAYS_TR * DAY) return null;
  const older = chapters.filter((c) => c.day && c.day < top.day).map((c) => c.n);
  if (!before && !older.length && !newSeries) return null;
  const from = before || Math.max(0, ...older);
  return top.n > from && top.n - from <= MAX_JUMP ? { from, chapter: top.n, at } : null;
}

/**
 * Türkçe olayları birleştirir. fresh: { okutoon: [...], hatti: [...] }, okutoonLast(id): Okutoon'daki son bölüm.
 * Diğer sitede zaten okunabilen bölüm yeniden yazılmaz; yapay zekâ çevirisi, insan çevirisinin yerini tutmaz.
 */
export function mergeTurkish(fresh, events, now, okutoonLast) {
  const hatti = fresh.hatti.filter((e) => !(okutoonLast(e.id) >= e.chapter));
  const okutoon = fresh.okutoon.filter((e) => !events.some((o) => o.id === e.id && o.site !== e.site && !o.ai && o.chapter >= e.chapter));
  return merge([...okutoon, ...hatti], events, now, KEEP_DAYS_TR);
}
