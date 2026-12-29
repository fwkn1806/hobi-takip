import { foldText } from './titles.js';

// Anahtarlar (kitap, oyun, muzik) veritabanında ve güvenlik kurallarında kayıtlı iç adlardır;
// ekranda görünen ad label, adres çubuğundaki ad slug alanındadır. "kitap" bugün mangayı tutar.
export const TYPES = {
  kitap: {
    slug: 'manga', label: 'Manga', plural: 'Mangalar', creator: 'Yazar veya çizer',
    status: { planned: 'Okunacak', active: 'Okuyorum', done: 'Okudum', dropped: 'Yarım bıraktım' },
    progress: 'Kaldığım bölüm', total: 'Toplam bölüm', best: 10,
  },
  oyun: {
    slug: 'video-oyunu', label: 'Video oyunu', plural: 'Video oyunları', creator: 'Yapımcı veya platform',
    status: { planned: 'Oynanacak', active: 'Oynuyorum', done: 'Bitirdim' },
    progress: 'Oynama süresi (saat)', total: 'Oyunun süresi (saat)',
  },
  muzik: {
    slug: 'muzik', label: 'Müzik', plural: 'Müzikler', creator: 'Sanatçı',
    status: { planned: 'Dinlenecek', active: 'Dinliyorum', done: 'Dinledim' },
    progress: null, total: null, best: 10,
  },
};

/** Verilebilecek en yüksek puan. Manga ve şarkılar 10 üzerinden küsuratlı, oyunlar 5 üzerinden tam puan alır. */
export const bestOf = (type) => TYPES[type].best ?? 5;

/** Manganın ayrıntı puanları. Kayıtta bu sırayla durur; sırası değiştirilmez. */
export const ASPECTS = ['Hikâye', 'Çizim', 'Karakterler', 'Dövüşler', 'Evren'];

export const STATUSES = { active: 'Devam eden', planned: 'Sırada', dropped: 'Yarım kalan', done: 'Biten' };

/** Çizgi roman çeşitleri: Kore, Çin ve Japon. */
export const KINDS = { manhwa: 'Manhwa', manhua: 'Manhua', manga: 'Manga' };

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function amount(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 100000 ? n : null;
}

export function isDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function today(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Formdan veya yedek dosyasından gelen veriyi geçerli bir kayda çevirir; geçersizse null. */
export function normalizeItem(raw) {
  if (!raw || typeof raw !== 'object' || !Object.hasOwn(TYPES, raw.type)) return null;
  const title = text(raw.title, 200);
  if (!title) return null;
  const type = TYPES[raw.type];
  const status = Object.hasOwn(type.status, raw.status) ? raw.status : 'planned';
  const createdAt = Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
  const steps = type.best ? 10 : 1;
  const score = (v) => {
    const n = Math.round(Number(v) * steps) / steps;
    return n >= 0 && n <= bestOf(raw.type) ? n : 0;
  };
  // Ayrıntı puanı olmayan manga kaydı eskidir, puanı 5 üzerindendir.
  const detailed = Array.isArray(raw.scores);
  return {
    id: typeof raw.id === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(raw.id) ? raw.id : crypto.randomUUID(),
    type: raw.type,
    title,
    creator: text(raw.creator, 200),
    genre: text(raw.genre, 60),
    status,
    rating: score(raw.type === 'kitap' && !detailed ? raw.rating * 2 : raw.rating),
    ...(raw.type === 'kitap' && { scores: ASPECTS.map((_, i) => score(detailed ? raw.scores[i] : 0)) }),
    progress: type.progress ? amount(raw.progress) : null,
    total: type.total ? amount(raw.total) : null,
    note: text(raw.note, 2000),
    finishedAt: status === 'done' && isDate(raw.finishedAt) ? raw.finishedAt : null,
    createdAt,
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt,
    // Katalogdan eklenen serilerde dolu olur; elle eklenende boş kalır.
    source: typeof raw.source === 'string' && /^[a-z]{1,20}:[0-9]{1,12}$/.test(raw.source) ? raw.source : '',
    kind: Object.hasOwn(KINDS, raw.kind) ? raw.kind : '',
    cover: typeof raw.cover === 'string' && raw.cover.length <= 300 && /^https:\/\/[^\s"'()\\]+$/.test(raw.cover) ? raw.cover : '',
    tags: Array.isArray(raw.tags) ? [...new Set(raw.tags.map((t) => text(t, 40)).filter(Boolean))].slice(0, 20) : [],
  };
}

const SCORED = 'puan:';

/**
 * Veritabanındaki biçim. Güvenlik kuralları rating alanında yalnızca 0-5 arası tam sayı kabul eder ve yeni alan almaz.
 * Şarkının küsuratlı puanı bu yüzden müzikte boş duran progress alanında, manganın puanları da
 * "puan:genel;hikâye;çizim;karakterler;dövüşler;evren" biçiminde son etikette saklanır.
 */
export function toDoc({ id, scores, ...item }) {
  if (item.type === 'muzik') return { ...item, rating: 0, progress: item.rating || null };
  if (item.type !== 'kitap') return item;
  const rated = item.rating > 0 || scores.some(Boolean);
  return { ...item, rating: Math.round(item.rating / 2), tags: rated ? [...item.tags.slice(0, 19), SCORED + [item.rating, ...scores].join(';')] : item.tags };
}
/** Eski kayıtlarda puan 5 üzerindendi, 10 üzerine çevrilir. */
export function fromDoc(data, id) {
  if (data.type === 'muzik') return normalizeItem({ ...data, id, rating: data.progress ?? data.rating * 2 });
  const own = Array.isArray(data.tags) && data.tags.find((t) => typeof t === 'string' && t.startsWith(SCORED));
  if (data.type !== 'kitap' || !own) return normalizeItem({ ...data, id });
  const [rating, ...scores] = own.slice(SCORED.length).split(';');
  return normalizeItem({ ...data, id, rating, scores, tags: data.tags.filter((t) => t !== own) });
}

export function filterItems(items, { type = 'all', status = 'all', query = '', sort = 'new' } = {}) {
  const q = foldText(query.trim());
  const out = items.filter((i) =>
    (type === 'all' || i.type === type) &&
    (status === 'all' || i.status === status) &&
    (!q || foldText(`${i.title} ${i.creator} ${i.genre}`).includes(q)));
  const byTitle = (a, b) => a.title.localeCompare(b.title, 'tr');
  const sorts = {
    new: (a, b) => b.createdAt - a.createdAt || byTitle(a, b),
    title: byTitle,
    rating: (a, b) => b.rating / bestOf(b.type) - a.rating / bestOf(a.type) || byTitle(a, b),
  };
  return out.sort(sorts[sort] ?? sorts.new);
}
