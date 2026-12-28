// Türkçe çevirilerin kaçıncı bölümde olduğu. Kaynak: Okutoon'un herkese açık liste ve seri sayfaları.
// Yalnızca seri adı ve bölüm sayısı alınır; resim, metin ya da bölüm sayfası alınmaz.
import { indexTitles, nameKeys } from '../../frontend/src/titles.js';
import { latestChapters } from './events.js';

const SITE = 'https://okutoon.net';
const MAX_PAGES = 150;
// Her seferinde en çok bu kadar seri sayfası açılır; site yorulmasın, kalanlar sonraki sefere kalsın.
const MAX_FRESH = 130; // az önce güncellenenler
const MAX_DETAILS = 30; // numarası henüz bilinmeyenler
// Türkçe yeni bölüm listesi hiç yoksa son birkaç günü doldurmak için okunan sayfa sayısı.
const BACKFILL_PAGES = 5;

const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
/** HTML'deki &amp;, &#8217; gibi yazımları harfe çevirir. */
export const decode = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&(\w+);/g, (m, n) => entities[n] ?? m).trim();
const number = (s) => Number(s.replace(/\./g, ''));

/** Liste sayfasındaki seriler: [{ slug, title, count }]. count, sitede bulunan bölüm adedidir. */
export function parseListing(html) {
  return [...html.matchAll(/<a href="\/([a-z0-9-]+)" class="series-card">([\s\S]*?)<\/a>/g)].flatMap(([, slug, card]) => {
    const title = card.match(/series-card-title">([^<]+)</)?.[1];
    const count = card.match(/<span>\s*([\d.]+) bölüm/)?.[1];
    return title && count ? [{ slug, title: decode(title), count: number(count) }] : [];
  });
}

/** Seri sayfasındaki "Son bölüm" düğmesinin numarası; ara bölümler "bolum-12-5" biçimindedir. */
export function parseLastChapter(html, slug) {
  const link = html.match(new RegExp(`<a href="[^"]*/${slug}/bolum-(\\d+)(?:-(\\d+))?/?"[^>]*title="Son bölüm"`));
  return link ? Number(link[2] ? `${link[1]}.${link[2]}` : link[1]) : null;
}

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

/** Seri sayfasındaki bölümler ve yüklendikleri gün: [{ n: 86, day: '2026-12-28' }]. Okunamayan tarih null olur. */
export function parseChapters(html) {
  return html.split('data-chapter-number="').slice(1).flatMap((part) => {
    const n = parseFloat(part);
    const [, d, month, y] = part.match(/class="chapter-date">\s*(\d{1,2}) (\p{L}+) (\d{4})/u) ?? [];
    const m = MONTHS.indexOf(month) + 1;
    return n > 0 ? [{ n, day: m ? `${y}-${String(m).padStart(2, '0')}-${d.padStart(2, '0')}` : null }] : [];
  });
}

/** Listeyi duruma işler, değişen serileri döner. Kayıt: slug → [ad, adet, son bölüm (bakılmadıysa null), görülme zamanı] */
export function applyCards(list, cards, now) {
  const changed = [];
  for (const { slug, title, count } of cards) {
    const old = list[slug];
    if (old && old[1] === count) continue;
    list[slug] = [title, count, null, now];
    changed.push(slug);
  }
  return changed;
}

/** Katalogdaki serilerin Okutoon karşılığı: { katalog numarası: slug } */
export function linkSeries(list, seriesList) {
  const byKey = indexTitles(list);
  const links = {};
  for (const s of seriesList) {
    const key = nameKeys(s).find((k) => byKey.has(k));
    if (key) links[s.id] = byKey.get(key);
  }
  return links;
}

/**
 * Okutoon'un güncellenenler listesini baştan okur, değişiklik olmayan sayfada durur.
 * getText(url) sayfanın metnini, sayfa yoksa null verir.
 * Sonuç: { checkedAt, full, list, links, left, news }; news yeni gelen bölümlerdir: [{ slug, from, chapter, at }]
 */
export async function collectTurkish(previous, seriesList, getText, wait, now, backfill = false, late = () => false) {
  const list = structuredClone(previous?.list ?? {});
  let full = previous?.full === true;
  const known = full;
  const fresh = new Set();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const cards = parseListing((await getText(`${SITE}/tur?sira=updated&sayfa=${page}`)) ?? '');
    if (page === 1 && !cards.length) throw new Error('Okutoon listesi okunamadı, sayfanın yapısı değişmiş olabilir');
    if (!cards.length) { full = true; break; }
    const changed = applyCards(list, cards, now);
    const filling = backfill && page <= BACKFILL_PAGES;
    for (const slug of filling ? cards.map((c) => c.slug) : known ? changed : []) fresh.add(slug);
    await wait(700);
    if (full && !changed.length && !filling) break;
  }
  const links = linkSeries(list, seriesList);
  // Adet her zaman son bölümün numarası değildir (eksik bölümler olabilir); izlenen serilerde numarası da alınır.
  const waiting = [...new Set(seriesList.map((s) => links[s.id]))].filter((slug) => slug && list[slug][2] === null && !fresh.has(slug));
  const news = [];
  for (const slug of [...[...fresh].slice(0, MAX_FRESH), ...waiting.slice(0, MAX_DETAILS)]) {
    if (late()) break;
    const html = (await getText(`${SITE}/${slug}`)) ?? '';
    // 0: numara bulunamadı, adet değişene kadar yeniden bakılmaz.
    list[slug][2] = parseLastChapter(html, slug) ?? 0;
    const latest = latestChapters(parseChapters(html), backfill ? null : previous?.list[slug]?.[2], now, true);
    if (latest) news.push({ slug, ...latest });
    await wait(700);
  }
  return { checkedAt: now, full, list, links, left: Math.max(0, waiting.length - MAX_DETAILS), news };
}
