// Serilerin çıkan son bölümü. Okuduğun bölüm bunun ötesine geçemesin diye formda ve listede kullanılır.
import { chaptersOf, getSeries, searchSeries } from './catalog.js';
import { KINDS } from './model.js';
import { nameKeys, titleKey } from './titles.js';
import { catalogIdOf, turkishOf } from './turkish.js';

const STORE = 'hobi-takip:son-bolumler';
const FRESH = 12 * 36e5;
// Katalog yeni bölümü birkaç gün geç yazabilir; bu kadar fazlası "yeni çıktı" denerek kaydedilebilir.
export const SLACK = 5;
const MAX_LOOKUPS = 40;
const DAY = 864e5;

let counts = {}; // İzlenen serilerin sayıları: { katalog no: bölüm }. Üç saatte bir yenilenen dosyadan gelir.
let countsAt = 0;
// Tek tek sorulan seriler: { anahtar: { id, n, at, free: sınır kapalı mı, no: "bu seri değil" mi dendi, tried: kapağı en son ne zaman arandı,
// up: { from, at } son arttığı an } }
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
    const id = !series && catalogIdOf(item.title);
    if (id) series = await getSeries(id);
  }
  const n = series ? chaptersOf(series) : null;
  const before = known[keyOf(item)]?.n;
  remember(item, { id: series?.id ?? null, n, at: Date.now(), ...(before && n > before && { up: { from: before, at: Date.now() } }) });
  return series;
}

// Katalog dakikada 30 aramaya izin veriyor; arka arkaya sorular sıraya girer.
let turn = Promise.resolve();
function inTurn(ask, pause) {
  const mine = turn.then(ask);
  turn = mine.catch(() => {}).then(() => new Promise((done) => setTimeout(done, pause)));
  return mine;
}

/** Elle eklenmiş, kapağı henüz aranmamış kayıt mı? Bulunamayan seri bir ay boyunca yeniden sorulmaz. */
export function needsMatch(item) {
  const k = known[keyOf(item)];
  return !item.source && !k?.no && !(Date.now() - k?.tried < 30 * DAY);
}

/** Kaydın katalogdaki serisini sırayla arar; bulunamazsa null döner ve bunu hatırlar. */
export async function matchSeries(item) {
  const id = known[keyOf(item)]?.id;
  const series = await inTurn(() => (id ? getSeries(id) : findSeries(item)), id ? 400 : 2100);
  if (!series) remember(item, { tried: Date.now() });
  return series;
}

/** Toplayıcının izlemediği serilerinde bu cihazın gördüğü yeni bölümler, Keşfet'teki olaylarla aynı biçimde. */
export function ownNews(items, now = Date.now()) {
  return items.flatMap((item) => {
    const { n, up } = known[item.source] ?? {};
    const id = idOf(item);
    if (!item.source || !up || counts[id] || now - up.at > 14 * DAY) return [];
    return [{ id: Number(id), title: item.title, kind: item.kind, cover: item.cover, genres: [], tags: item.tags, from: up.from, chapter: n, at: up.at, own: true }];
  });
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
      await inTurn(() => findSeries(item), item.source ? 400 : 2100);
      if (lastChapter(item)) onFresh();
    }
  } catch (e) {
    // Katalog yanıt vermiyorsa zorlanmaz; sekme yeniden açılınca kaldığı yerden sürer.
    console.warn('Serilerin son bölümü alınamadı.', e);
  } finally {
    running = false;
  }
}
