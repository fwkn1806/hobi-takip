// Kısa Türkçe özetler (summaries.json: katalog numarası → özet). Bu site için yazıldı; kataloğun tanıtım metni değildir.
let loading = null;

export function loadSummaries() {
  loading ??= import('./summaries.json').then((m) => m.default).catch((e) => {
    console.warn('Özetler yüklenemedi.', e);
    loading = null;
    return {};
  });
  return loading;
}

/** İngilizce tanıtımı Google Çeviri'de Türkçe açan bağlantı. */
export const translateLink = (text) => `https://translate.google.com/?${new URLSearchParams({ sl: 'en', tl: 'tr', op: 'translate', text: text.slice(0, 3000) })}`;
