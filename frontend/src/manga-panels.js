// Keşfet'in kılıç kesiği panelleri: önce takip ettiğin seriler, yer kalırsa listende olmayan yeni bölümler.
import { findMine } from './catalog.js';
import { byRecent } from './manga-stats.js';

/**
 * items: listen, events: yeni bölüm olayları, lastOf(item): serinin bilinen son bölümü ya da null, fits(event): seçili çeşitlere uyuyor mu.
 * Dönen: [{ item, event, title, cover, chapter, waiting, fresh }]. fresh: yeni bölüm haberi var. item yoksa seri listende değildir.
 */
export function pickPanels(items, events, { count, lastOf, fits = () => true }) {
  const active = items.filter((i) => i.status === 'active');
  const newest = new Map();
  const others = new Map();
  for (const e of [...events].sort((a, b) => b.at - a.at)) {
    const mine = findMine(items, e);
    if (!mine) { if (e.cover && fits(e) && !others.has(e.id)) others.set(e.id, e); continue; }
    if (mine.status === 'active' && e.chapter > (mine.progress ?? 0) && !newest.has(mine.id)) newest.set(mine.id, e);
  }
  const followed = active.map((item) => {
    const event = newest.get(item.id) ?? null;
    const last = Math.max(event?.chapter ?? 0, lastOf(item) ?? 0);
    return { item, event, title: item.title, cover: item.cover || event?.cover || '', chapter: event?.chapter ?? last, waiting: Math.max(0, Math.floor(last - (item.progress ?? 0))), fresh: !!event };
  }).filter((p) => p.fresh || p.waiting > 0)
    .sort((a, b) => (b.event?.at ?? 0) - (a.event?.at ?? 0) || byRecent(a.item, b.item));
  const rest = [...others.values()].map((event) => ({ item: null, event, title: event.title, cover: event.cover, chapter: event.chapter, waiting: 0, fresh: true }));
  return [...followed, ...rest].slice(0, count);
}
