// Süzgeçte görünen türler ve temalar. İlk değer katalogdaki (MangaBaka) ad, ikincisi ekranda görünendir.
export const GENRES = [
  ['martial_arts', 'Dövüş sanatları'], ['action', 'Aksiyon'], ['adventure', 'Macera'], ['fantasy', 'Fantastik'],
  ['historical', 'Tarihî'], ['supernatural', 'Doğaüstü'], ['sci-fi', 'Bilim kurgu'], ['comedy', 'Komedi'],
  ['drama', 'Dram'], ['romance', 'Romantik'], ['mystery', 'Gizem'], ['psychological', 'Psikolojik'],
  ['thriller', 'Gerilim'], ['horror', 'Korku'], ['tragedy', 'Trajedi'], ['school_life', 'Okul'],
  ['slice_of_life', 'Günlük yaşam'], ['sports', 'Spor'],
];
export const THEMES = [
  ['Murim', 'Murim'], ['Wuxia', 'Wuxia'], ['Cultivation', 'Gelişim (cultivation)'], ['Swordplay', 'Kılıç dövüşü'],
  ['Weak to Strong', 'Zayıftan güçlüye'], ['Overpowered Protagonist', 'Çok güçlü ana karakter'], ['Revenge', 'İntikam'],
  ['Reincarnation', 'Reenkarnasyon'], ['Time Travel', 'Zaman yolculuğu'], ['Isekai', 'Başka dünya (isekai)'],
  ['System', 'Sistem'], ['Dungeon', 'Zindan'], ['Tower', 'Kule'], ['Academy', 'Akademi'], ['Magic', 'Büyü'],
  ['Necromancy', 'Nekromansi'], ['Demons', 'İblisler'], ['Monsters', 'Canavarlar'], ['Video Games', 'Oyun dünyası'],
  ['Survival', 'Hayatta kalma'], ['Zombies', 'Zombi'], ['Villainess', 'Kötü kadın karakter'],
];

const names = new Map([...GENRES, ...THEMES]);
/** Etiketin Türkçesi; listede yoksa kendisi. */
export const tagName = (tag) => names.get(tag) ?? tag;
