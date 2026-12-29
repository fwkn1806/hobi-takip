// Okuma günlüğü: hangi gün kaç bölüm okunduğu. Her yıl için tek bir gizli kayıtta durur; güvenlik kuralları
// yeni alan kabul etmediğinden sayılar o kaydın not alanına yazılır: "3,,12" 1 Ocak'ta 3, 3 Ocak'ta 12 bölüm demektir.
import { normalizeItem, today } from './model.js';

const DAY = 864e5;
const MOST = 999; // Bir güne yazılabilecek en çok bölüm; üç haneyle bir yıl nota rahat sığar.

export const isLog = (item) => /^okuma-\d{4}$/.test(item.id);

const place = (day) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${day.slice(0, 4)}-01-01T00:00:00Z`)) / DAY);
const counts = (log) => (log?.note ? log.note.split(',') : []);

/** "2026-12-29" biçimindeki günden `by` gün sonrası. */
export const shiftDay = (day, by) => new Date(Date.parse(`${day}T00:00:00Z`) + by * DAY).toISOString().slice(0, 10);

/** Günlük kayıtlarından gün → bölüm eşlemesi. Boş günler yer almaz. */
export function readLogs(logs) {
  const days = new Map();
  for (const log of logs) {
    counts(log).forEach((n, i) => { if (Number(n) > 0) days.set(shiftDay(`${log.id.slice(6)}-01-01`, i), Math.min(MOST, Math.floor(Number(n)))); });
  }
  return days;
}

/** O günün sayısını değiştirir; kaydedilecek günlük kaydını, değişen bir şey yoksa null döner. */
export function setDay(logs, day, n) {
  const id = `okuma-${day.slice(0, 4)}`;
  const old = logs.find((l) => l.id === id);
  const list = counts(old);
  const at = place(day);
  const next = Math.min(MOST, Math.max(0, Math.floor(n)));
  if ((Number(list[at]) || 0) === next) return null;
  while (list.length <= at) list.push('');
  list[at] = next ? String(next) : '';
  while (list.length && !list.at(-1)) list.pop();
  return normalizeItem({ ...old, id, type: 'kitap', title: `Okuma günlüğü ${day.slice(0, 4)}`, status: 'planned', note: list.join(','), updatedAt: Date.now() });
}

/** Bugün okunan bölümlere ekler ya da çıkarır. */
export const addReading = (logs, by, day = today()) => setDay(logs, day, (readLogs(logs).get(day) ?? 0) + by);

/** Yedekten gelen günlük eldekini silmez: her günün büyük sayısı kalır. */
export function mergeLog(logs, incoming) {
  const now = readLogs(logs);
  let merged = logs;
  for (const [day, n] of readLogs([incoming])) {
    const next = n > (now.get(day) ?? 0) && setDay(merged, day, n);
    if (next) merged = [...merged.filter((l) => l.id !== next.id), next];
  }
  return merged.find((l) => l.id === incoming.id) ?? null;
}

// Formda bölümü elle değiştirmek bundan büyük bir sıçramaysa okuma değil düzeltmedir, takvime yazılmaz.
const JUMP = 50;

/** Form kaydedilince takvime yazılacak bölüm sayısı. */
export function readBetween(before, after) {
  if (!before?.progress || after.progress === null || after.status === 'planned') return 0;
  const by = Math.floor(after.progress) - Math.floor(before.progress);
  return Math.abs(by) <= JUMP ? by : 0;
}

/** Takvimin sütunları: son `weeks` haftanın pazartesiden başlayan günleri. Henüz gelmemiş günler null olur. */
export function calendar(days, weeks, now = today()) {
  const weekday = (new Date(`${now}T00:00:00Z`).getUTCDay() + 6) % 7;
  const first = shiftDay(now, -weekday - (weeks - 1) * 7);
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const day = shiftDay(first, w * 7 + d);
    return day > now ? null : { day, n: days.get(day) ?? 0 };
  }));
}

/** Okuma alışkanlığı: bugün, son yedi gün, süren seri ve en uzun seri (üst üste gün). */
export function habits(days, now = today()) {
  let week = 0;
  for (let i = 0; i < 7; i++) week += days.get(shiftDay(now, -i)) ?? 0;
  let streak = 0;
  // Bugün daha okunmadıysa seri bozulmuş sayılmaz.
  for (let d = days.has(now) ? now : shiftDay(now, -1); days.has(d); d = shiftDay(d, -1)) streak++;
  let best = 0;
  let run = 0;
  let last = null;
  for (const d of [...days.keys()].sort()) {
    run = last && shiftDay(last, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    last = d;
  }
  return { today: days.get(now) ?? 0, week, streak, best };
}

/** Karenin koyuluğu: 0 boş, 4 en yoğun gün. */
export const levelOf = (n) => (n <= 0 ? 0 : n <= 2 ? 1 : n <= 5 ? 2 : n <= 10 ? 3 : 4);
