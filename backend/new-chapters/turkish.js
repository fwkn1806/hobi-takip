// Türkçe çevirilerin kaçıncı bölümde olduğu. Kaynak: Okutoon'un herkese açık liste ve seri sayfaları.
// Yalnızca seri adı ve bölüm sayısı alınır; resim, metin ya da bölüm sayfası alınmaz.
import { titleKey } from '../../frontend/src/manga-stats.js';

const SITE = 'https://okutoon.net';
const MAX_PAGES = 150;
// Her seferinde en çok bu kadar seri sayfası açılır; site yorulmasın, kalanlar sonraki sefere kalsın.
const MAX_DETAILS = 30;

const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const decode = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&(\w+);/g, (m, n) => entities[n] ?? m).trim();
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
  const link = html.match(new RegExp(`<a href="/${slug}/bolum-(\\d+)(?:-(\\d+))?"[^>]*title="Son bölüm"`));
  return link ? Number(link[2] ? `${link[1]}.${link[2]}` : link[1]) : null;
}

/** Listeyi duruma işler, kaç serinin değiştiğini döner. Kayıt: slug → [ad, adet, son bölüm ya da null, görülme zamanı] */
export function applyCards(list, cards, now) {
  let changed = 0;
  for (const { slug, title, count } of cards) {
    const old = list[slug];
    if (old && old[1] === count) continue;
    list[slug] = [title, count, null, now];
    changed++;
  }
  return changed;
}

/** Katalogdaki serilerin Okutoon karşılığı: { katalog numarası: slug }. Kısa takma adlar yanlış eşleşmesin diye sayılmaz. */
export function linkSeries(list, seriesList) {
  const byKey = new Map();
  for (const [slug, [title, count]] of Object.entries(list)) {
    for (const key of [titleKey(title), titleKey(slug.replace(/-/g, ' '))]) {
      if (key && (list[byKey.get(key)]?.[1] ?? 0) < count) byKey.set(key, slug);
    }
  }
  const links = {};
  for (const s of seriesList) {
    const main = [s.title, s.romanized_title, s.native_title].filter(Boolean).map(titleKey);
    const other = [...Object.values(s.secondary_titles ?? {}).flat(), ...(s.titles ?? [])].map((t) => titleKey(t?.title ?? '')).filter((k) => k.length >= 7);
    const key = [...main, ...other].find((k) => byKey.has(k));
    if (key) links[s.id] = byKey.get(key);
  }
  return links;
}

/**
 * Okutoon'un güncellenenler listesini baştan okur, değişiklik olmayan sayfada durur.
 * getText(url) sayfanın metnini verir. Sonuç: { checkedAt, full, list, links }
 */
export async function collectTurkish(previous, seriesList, getText, wait, now) {
  const list = structuredClone(previous?.list ?? {});
  let full = previous?.full === true;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const cards = parseListing(await getText(`${SITE}/tur?sira=updated&sayfa=${page}`));
    if (page === 1 && !cards.length) throw new Error('Okutoon listesi okunamadı, sayfanın yapısı değişmiş olabilir');
    if (!cards.length) { full = true; break; }
    const changed = applyCards(list, cards, now);
    await wait(700);
    if (full && !changed) break;
  }
  const links = linkSeries(list, seriesList);
  // Adet her zaman son bölümün numarası değildir (eksik bölümler olabilir); izlenen serilerde numarası da alınır.
  const waiting = [...new Set(seriesList.map((s) => links[s.id]))].filter((slug) => slug && list[slug][2] === null);
  for (const slug of waiting.slice(0, MAX_DETAILS)) {
    const last = parseLastChapter(await getText(`${SITE}/${slug}`), slug);
    if (last !== null) list[slug][2] = last;
    await wait(700);
  }
  return { checkedAt: now, full, list, links, left: Math.max(0, waiting.length - MAX_DETAILS) };
}
