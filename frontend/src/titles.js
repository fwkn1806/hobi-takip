// Aynı serinin farklı yazılışlarını ve adlarını eşler. Hem site hem yeni bölüm toplayıcısı kullanır.

/** Aramada büyük-küçük harf ve Türkçe ı/İ farkını yok sayar: "infinite" yazınca "Infinite" de bulunur. */
export const foldText = (s) => s.normalize('NFKD').toLowerCase().replace(/ı/g, 'i').replace(/\p{M}+/gu, '');

/** "Nano Machine!" ile "nano  machine", "The Hero Returns" ile "Hero Returns" aynı anahtarı verir. */
export function titleKey(title) {
  const words = title.normalize('NFKD').toLowerCase().replace(/ı/g, 'i').replace(/[\p{M}'’]+/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const rest = words.filter((w) => !['the', 'a', 'an'].includes(w));
  return (rest.length ? rest : words).join('');
}

// Kısa takma adlar başka seriyle karışabilir; Çince adlar ise az harfle de ayırt edicidir.
const distinct = (key) => key.length >= 7 || (key.length >= 4 && /^\p{Script=Han}+$/u.test(key));

/** Serinin bütün adları, önce ana adlar. */
export function nameKeys(s) {
  const main = [s.title, s.alt, s.romanized_title, s.native_title].filter(Boolean).map(titleKey);
  const other = [...Object.values(s.secondary_titles ?? {}).flat(), ...(s.titles ?? [])].map((t) => titleKey(t?.title ?? '')).filter(distinct);
  return [...new Set([...main, ...other])].filter(Boolean);
}

/** Türkçe listeyi ada göre dizinler: anahtar → slug. Asıl adlar öncedir; aynı adda iki seri varsa bölümü çok olan kalır. */
export function indexTitles(list) {
  const main = new Map();
  const other = new Map();
  const chapters = (slug) => list[slug][2] || list[slug][1];
  const add = (map, key, slug) => {
    if (key && (!map.has(key) || chapters(map.get(key)) < chapters(slug))) map.set(key, slug);
  };
  for (const [slug, [title, , , , names]] of Object.entries(list)) {
    for (const name of [title, slug.replace(/-/g, ' ')]) add(main, titleKey(name), slug);
    for (const key of (names ?? []).map(titleKey).filter(distinct)) add(other, key, slug);
  }
  return new Map([...other, ...main]);
}
