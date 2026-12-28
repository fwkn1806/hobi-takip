// Serilerin çıkan son bölümü. Okuduğun bölüm bunun ötesine geçemesin diye formda ve listede kullanılır.
import { chaptersOf, getSeries, searchSeries } from './catalog.js';
import { KINDS } from './model.js';
import { nameKeys, titleKey } from './titles.js';
import { turkishOf } from './turkish.js';

const STORE = 'hobi-takip:son-bolumler';
const FRESH = 12 * 36e5;
// Katalog yeni bölümü birkaç gün geç yazabilir; bu kadar fazlası "yeni çıktı" denerek kaydedilebilir.
export const SLACK = 5;
const MAX_LOOKUPS = 40;

let counts = {}; // İzlenen serilerin sayıları: { katalog no: bölüm }. Üç saatte bir yenilenen dosyadan gelir.
let countsAt = 0;
// Tek tek sorulan seriler: { anahtar: { id, n, at, free: sınır kapalı mı, no: "bu seri değil" mi dendi } }
let known = {};
try {
  known = JSON.parse(localStorage.getItem(STORE)) ?? {};
} catch {
  // Tarayıcı saklamaya izin vermiyorsa her açılışta yeniden sorulur.
}

const keyOf = (item) => item.source || `ad:${titleKey(item.title)}`;
const idOf = (item) => (item.source?.startsWith('mangabaka:') ? item.source.slice(10) : known[keyOf(item)]?.id);

export function setCounts(next) { counts = next; }

function remember(item, patch) {
  known[keyOf(item)] = { ...known[keyOf(item)], ...patch };
  try {
    localStorage.setItem(STORE, JSON.stringify(known));
  } catch {
    // Bkz. yukarısı.
  }
}

/** Katalog bazı serilerde geride kalıyor; sınır seri seri kapatılabilir. Tercih bu cihazda saklanır. */
export const isFree = (item) => !!known[keyOf(item)]?.free;
export const setFree = (item, free) => remember(item, { free });
/** Adından bulunan seri yanlışsa bir daha önerilmez ve sınırı da uygulanmaz. */
export const rejectMatch = (item) => remember(item, { id: null, n: null, at: Date.now(), no: true });

/** Bilinen son bölüm. Katalog ve Türkçe kaynaklardan ileride olanı verir; seri katalogda bilinmiyorsa null. */
export function lastChapter(item) {
  if (isFree(item)) return null;
  const id = idOf(item);
  const n = Math.max(counts[id] ?? 0, known[keyOf(item)]?.n ?? 0);
  if (!n) return null;
  return Math.max(n, ...(turkishOf({ id, source: item.source, title: item.title })?.found ?? []).map((f) => f.chapter));
}

/** 'ok', 'new' (yeni çıkmış olabilir) ya da 'over' (böyle bir bölüm yok). */
export function checkChapter(value, last) {
  if (last === null || !(value > last)) return 'ok';
  return value - last <= SLACK ? 'new' : 'over';
}

/** Kaydın katalogdaki serisi: numarasıyla, yoksa adı birebir tutan en çok okunan seri. Bulunamazsa null. */
export async function findSeries(item, signal) {
  if (known[keyOf(item)]?.no) return null;
  let series = null;
  if (item.source) series = await getSeries(item.source.split(':')[1]);
  else {
    const key = titleKey(item.title);
    const { list } = await searchSeries({ query: item.title, kinds: Object.keys(KINDS), sort: 'popularity_asc', limit: 20 }, signal);
    series = list.find((s) => nameKeys(s).includes(key)) ?? null;
  }
  remember(item, { id: series?.id ?? null, n: series ? chaptersOf(series) : null, at: Date.now() });
  return series;
}

async function loadCounts() {
  if (Date.now() - countsAt < 10 * 60e3) return false;
  countsAt = Date.now();
  try {
    const res = await fetch('./data/chapter-counts.json', { cache: 'no-cache' });
    if (!res.ok || res.headers.get('content-type')?.includes('html')) return false;
    setCounts(await res.json());
    return true;
  } catch (e) {
    console.warn('Bölüm sayıları yüklenemedi.', e);
    return false;
  }
}

let running = false;
/** Verilen kayıtların son bölümünü öğrenir; yeni bilgi geldikçe onFresh çağrılır. */
export async function loadLatest(items, onFresh) {
  if (running) return;
  running = true;
  try {
    if (await loadCounts()) onFresh();
    const missing = items.filter((i) => !isFree(i) && !known[keyOf(i)]?.no && !counts[idOf(i)] && !(Date.now() - known[keyOf(i)]?.at < FRESH));
    for (const item of missing.slice(0, MAX_LOOKUPS)) {
      await findSeries(item);
      if (lastChapter(item)) onFresh();
      await new Promise((done) => setTimeout(done, item.source ? 400 : 2100)); // Katalog dakikada 30 aramaya izin veriyor.
    }
  } catch (e) {
    // Katalog yanıt vermiyorsa zorlanmaz; sekme yeniden açılınca kaldığı yerden sürer.
    console.warn('Serilerin son bölümü alınamadı.', e);
  } finally {
    running = false;
  }
}
