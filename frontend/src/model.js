// Anahtarlar (kitap, oyun, muzik) veritabanında ve güvenlik kurallarında kayıtlı iç adlardır;
// ekranda görünen ad label, adres çubuğundaki ad slug alanındadır. "kitap" bugün mangayı tutar.
export const TYPES = {
  kitap: {
    slug: 'manga', label: 'Manga',
    status: { planned: 'Okunacak', active: 'Okuyorum', done: 'Okudum', dropped: 'Yarım bıraktım' },
    progress: true, total: true,
  },
  oyun: {
    slug: 'video-oyunu', label: 'Video oyunu',
    status: { planned: 'Oynanacak', active: 'Oynuyorum', done: 'Bitirdim' },
    progress: true, total: true,
  },
  muzik: {
    slug: 'muzik', label: 'Müzik',
    status: { planned: 'Dinlenecek', active: 'Dinliyorum', done: 'Dinledim' },
    progress: false, total: false,
  },
};

/** Manganın ayrıntı puanları. Kayıtta bu sırayla durur; sırası değiştirilmez. */
export const ASPECTS = ['Hikâye', 'Çizim', 'Karakterler', 'Dövüşler', 'Evren'];
// Puanı scores dizisiyle duran hobiler ve ayrıntı sayıları. Oyunun ayrıntısı yoktur, dizisi boştur.
const DETAILS = { kitap: ASPECTS.length, oyun: 0 };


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
  const score = (v) => {
    const n = Math.round(Number(v) * 10) / 10;
    return n >= 0 && n <= 10 ? n : 0;
  };
  // Dizisi olmayan manga ya da oyun kaydı eskidir, puanı 5 üzerindendir.
  const details = DETAILS[raw.type];
  const detailed = Array.isArray(raw.scores);
  return {
    id: typeof raw.id === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(raw.id) ? raw.id : crypto.randomUUID(),
    type: raw.type,
    title,
    creator: text(raw.creator, 200),
    genre: text(raw.genre, 60),
    status,
    rating: score(details !== undefined && !detailed ? raw.rating * 2 : raw.rating),
    ...(details !== undefined && { scores: Array.from({ length: details }, (_, i) => score(detailed ? raw.scores[i] : 0)) }),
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
 * "puan:genel;hikâye;çizim;karakterler;dövüşler;evren" biçiminde son etikette saklanır. Oyunda yalnızca genel puan yazar.
 */
export function toDoc({ id, scores, ...item }) {
  if (item.type === 'muzik') return { ...item, rating: 0, progress: item.rating || null };
  const rated = item.rating > 0 || scores.some(Boolean);
  return { ...item, rating: Math.round(item.rating / 2), tags: rated ? [...item.tags.slice(0, 19), SCORED + [item.rating, ...scores].join(';')] : item.tags };
}
/** Eski kayıtlarda puan 5 üzerindendi, 10 üzerine çevrilir. */
export function fromDoc(data, id) {
  if (data.type === 'muzik') return normalizeItem({ ...data, id, rating: data.progress ?? data.rating * 2 });
  const own = Array.isArray(data.tags) && data.tags.find((t) => typeof t === 'string' && t.startsWith(SCORED));
  if (!own) return normalizeItem({ ...data, id });
  const [rating, ...scores] = own.slice(SCORED.length).split(';');
  return normalizeItem({ ...data, id, rating, scores, tags: data.tags.filter((t) => t !== own) });
}
