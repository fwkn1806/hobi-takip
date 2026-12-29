// Hangi gün kaç saat oynadığının günlüğü. Steam yalnızca toplam saati verdiği için iki bakış arasındaki fark yazılır.
// Bu veri yeniden üretilemez: açılamayan ya da okunamayan günlüğün üstüne asla yazılmaz.
const dayOf = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' });
const tenth = (n) => Math.round(n * 10) / 10;

/** Boş günlük: { from, at, last: {no: toplam saat}, names: {no: ad}, days: {'2027-01-05': {no: saat}} } */
const fresh = (now) => ({ from: now, at: now, last: {}, names: {}, days: {} });

/**
 * Günlüğe son bakıştan bu yana oynanan saatleri ekler. games: [no, ad, toplam saat, son oynama (sn), son iki hafta].
 * Saat, oyunun son oynandığı güne yazılır; ilk bakış yalnızca başlangıç noktasıdır.
 */
export function addPlay(log, games, now) {
  const first = !log;
  const next = structuredClone(log ?? fresh(now));
  for (const [id, name, total, playedAt, recent] of games) {
    // Kitaplığa yeni gelen oyunun eski saatleri bu günlere yazılmaz.
    const before = next.last[id] ?? (first ? total : Math.max(0, total - recent));
    const played = tenth(total - before);
    if (played > 0) {
      const day = dayOf.format(Math.min(now, Math.max(next.at, (playedAt || 0) * 1000)));
      next.days[day] ??= {};
      next.days[day][id] = tenth((next.days[day][id] ?? 0) + played);
      next.names[id] = name;
    }
    // Steam bir an eksik saat verirse aradaki fark sonra iki kez sayılmasın.
    next.last[id] = Math.max(total, next.last[id] ?? 0);
  }
  next.at = now;
  return next;
}
