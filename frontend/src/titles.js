// Aynı serinin farklı yazılışlarını ve adlarını eşler. Hem site hem yeni bölüm toplayıcısı kullanır.

/** "Nano Machine!" ile "nano  machine", "The Hero Returns" ile "Hero Returns" aynı anahtarı verir. */
export function titleKey(title) {
  const words = title.normalize('NFKD').toLowerCase().replace(/ı/g, 'i').replace(/[\p{M}'’]+/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const rest = words.filter((w) => !['the', 'a', 'an'].includes(w));
  return (rest.length ? rest : words).join('');
}

/** Serinin bütün adları, önce ana adlar. Kısa takma adlar başka seriyle karışmasın diye alınmaz. */
export function nameKeys(s) {
  const main = [s.title, s.alt, s.romanized_title, s.native_title].filter(Boolean).map(titleKey);
  const other = [...Object.values(s.secondary_titles ?? {}).flat(), ...(s.titles ?? [])].map((t) => titleKey(t?.title ?? '')).filter((k) => k.length >= 7);
  return [...new Set([...main, ...other])].filter(Boolean);
}

/** Türkçe listeyi ada göre dizinler: anahtar → slug. Aynı adda iki seri varsa bölümü çok olan kalır. */
export function indexTitles(list) {
  const byKey = new Map();
  for (const [slug, [title, count]] of Object.entries(list)) {
    for (const key of [titleKey(title), titleKey(slug.replace(/-/g, ' '))]) {
      if (key && (list[byKey.get(key)]?.[1] ?? 0) < count) byKey.set(key, slug);
    }
  }
  return byKey;
}
