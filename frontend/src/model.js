// Anahtarlar (kitap, oyun, muzik) veritabanında ve güvenlik kurallarında kayıtlı iç adlardır;
// ekranda görünen ad label, adres çubuğundaki ad slug alanındadır. "kitap" bugün mangayı tutar.
export const TYPES = {
  kitap: {
    slug: 'manga', label: 'Manga', plural: 'Mangalar', creator: 'Yazar veya çizer',
    status: { planned: 'Okunacak', active: 'Okuyorum', done: 'Okudum' },
    progress: 'Kaldığım bölüm', total: 'Toplam bölüm',
  },
  oyun: {
    slug: 'video-oyunu', label: 'Video oyunu', plural: 'Video oyunları', creator: 'Yapımcı veya platform',
    status: { planned: 'Oynanacak', active: 'Oynuyorum', done: 'Bitirdim' },
    progress: 'Oynama süresi (saat)', total: null,
  },
  muzik: {
    slug: 'muzik', label: 'Müzik', plural: 'Müzikler', creator: 'Sanatçı',
    status: { planned: 'Dinlenecek', active: 'Dinliyorum', done: 'Dinledim' },
    progress: null, total: null,
  },
};

export const STATUSES = { active: 'Devam eden', planned: 'Sırada', done: 'Biten' };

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
  const status = Object.hasOwn(STATUSES, raw.status) ? raw.status : 'planned';
  const rating = Math.round(Number(raw.rating));
  return {
    id: typeof raw.id === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(raw.id) ? raw.id : crypto.randomUUID(),
    type: raw.type,
    title,
    creator: text(raw.creator, 200),
    genre: text(raw.genre, 60),
    status,
    rating: rating >= 0 && rating <= 5 ? rating : 0,
    progress: type.progress ? amount(raw.progress) : null,
    total: type.total ? amount(raw.total) : null,
    note: text(raw.note, 2000),
    finishedAt: status === 'done' && isDate(raw.finishedAt) ? raw.finishedAt : null,
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

const fold = (s) => s.toLocaleLowerCase('tr');

export function filterItems(items, { type = 'all', status = 'all', query = '', sort = 'new' } = {}) {
  const q = fold(query.trim());
  const out = items.filter((i) =>
    (type === 'all' || i.type === type) &&
    (status === 'all' || i.status === status) &&
    (!q || fold(`${i.title} ${i.creator} ${i.genre}`).includes(q)));
  const byTitle = (a, b) => a.title.localeCompare(b.title, 'tr');
  const sorts = {
    new: (a, b) => b.createdAt - a.createdAt || byTitle(a, b),
    title: byTitle,
    rating: (a, b) => b.rating - a.rating || byTitle(a, b),
  };
  return out.sort(sorts[sort] ?? sorts.new);
}
