import { h, showDialog } from './dom.js';

const REPO = 'https://github.com/fwkn1806/hobi-takip';
export const SECRETS = `${REPO}/settings/secrets/actions/new`;
export const RUN = `${REPO}/actions/workflows/deploy.yml`;
const day = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
export const time = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export const out = (href, label) => h('a', { href, target: '_blank', rel: 'noopener' }, label);

/** Kopyalanacak kısa metin; basınca panoya gider. */
export function copy(text) {
  const label = h('span', {}, 'Kopyala');
  return h('button', {
    type: 'button', class: 'g-copy', 'aria-label': `${text} metnini kopyala`,
    onclick: async () => {
      try { await navigator.clipboard.writeText(text); label.textContent = 'Kopyalandı'; } catch { label.textContent = 'Seçip kopyala'; }
      setTimeout(() => { label.textContent = 'Kopyala'; }, 1800);
    },
  }, h('code', {}, text), label);
}

const STEAM_TROUBLE = {
  key: 'Steam anahtarını kabul etmedi. STEAM_API_KEY alanına anahtarı yeniden yapıştır.',
  profile: 'Profilin bulunamadı. STEAM_PROFIL alanına profil sayfanın adresini yapıştır.',
  code: 'HOBI_KODU eksik, o yüzden kitaplığın alınmadı. Aşağıdaki kodu ekle.',
  lock: 'Kitaplık geldi ama kod uymuyor. HOBI_KODU alanına aşağıdaki kodu yeniden yapıştır.',
  empty: 'Anahtar doğru ama Steam oyunlarını göstermedi. Büyük olasılıkla Steam’de oyun ayrıntıların gizli. Herkese açık yaparsan gelir, ama o zaman profiline giren herkes de oyunlarını görür.',
  error: 'Steam’e şu an ulaşılamadı. Bir sonraki yenilemede tekrar denenecek.',
};

/** Steam ve oyun veritabanı bağlantılarının anlatımı ve durumu. update() yeni durumu gösterir. */
export function openGameLinks({ library, code, add, onclose }) {
  const steam = h('section', { class: 'g-tie' });
  const igdb = h('section', { class: 'g-tie' });

  const field = (name, value) => h('li', {}, copy(name), h('span', {}, value));
  const status = (text, kind) => h('p', { class: `g-state ${kind}` }, text);

  function drawSteam() {
    const lib = library();
    const ok = lib?.status === 'ok' && lib.games;
    const steps = h('ol', {},
      h('li', {}, out('https://steamcommunity.com/dev/apikey', 'Steam’in anahtar sayfasını'), ' aç, alan adı kutusuna ', copy('fwkn1806.github.io'), ' yaz ve anahtarı al. Steam anahtarı, mağazada en az 5 dolar harcamış hesaplara veriyor.'),
      h('li', {}, out(SECRETS, 'GitHub’daki gizli alanlar sayfasında'), ' üç kayıt oluştur. Her birinde “Name” kutusuna ilkini, “Secret” kutusuna ikincisini yaz:',
        h('ul', { class: 'g-secrets' },
          field('STEAM_API_KEY', 'Steam’in verdiği anahtar'),
          field('STEAM_PROFIL', 'Steam profil sayfanın adresi'),
          h('li', {}, copy('HOBI_KODU'), code() ? copy(code()) : h('span', {}, 'Kod hazırlanıyor')))),
      h('li', {}, out(RUN, 'Yenileme sayfasında'), ' “Run workflow” düğmesine bas. Altı yedi dakika sonra bu sayfayı yenile.'));
    steam.replaceChildren(...[h('h3', {}, 'Steam'),
      !lib ? status('Bakılıyor…', '') : ok ? status(`Bağlı. Kitaplığında ${lib.games.length} oyun var, son yenileme ${time.format(lib.checkedAt)}.`, 'ok')
        : lib.status === 'none' ? status('Henüz bağlı değil.', '') : status(STEAM_TROUBLE[lib.status] ?? STEAM_TROUBLE.error, 'bad'),
      ok && lib.countedFrom > 0 && h('p', {}, `Hangi gün kaç saat oynadığın ${day.format(lib.countedFrom)} gününden beri sayılıyor. Oyun yılın bu günlükten çıkacak.`),
      ok && lib.featsState && h('p', {}, lib.featsState === 'private' ? 'Steam başarımlarını göstermedi. Steam gizlilik ayarlarında “Oyun ayrıntıları”nı herkese açık yap.' : lib.featsState === 'ok' ? 'Başarımların kartların arkasında ve profilinde görünür.' : 'Başarımların şu an alınamadı, sonraki yenilemede tekrar denenecek.'),
      ok ? h('p', {}, 'Kartını yaptığın Steam oyunlarının saatleri her yenilemede kendiliğinden ilerler.') : h('p', {}, 'Oyunların, kapakları ve saatleri kendiliğinden gelir. GitHub gizli alanlara yazdıklarını siteyi ziyaret edenlere göstermez. Anahtarını başka hiçbir yere yazma.'),
      ok ? h('div', { class: 'acts' }, h('button', { type: 'button', class: 'g-btn main', onclick: () => { dialog.close(); add(); } }, 'Oyunlarımı seç'), h('details', {}, h('summary', {}, 'Bağlantı adımları'), steps)) : steps].filter(Boolean));
  }

  function drawIgdb() {
    const state = library()?.catalog;
    igdb.replaceChildren(h('h3', {}, 'Oyun süreleri'),
      state === 'ok' ? status('Bağlı.', 'ok') : state === 'key' ? status('Twitch anahtarını kabul etmedi. İki alanı yeniden yapıştır.', 'bad') : state === 'error' ? status('Oyun veritabanına şu an ulaşılamadı, tekrar denenecek.', 'bad') : status('İsteğe bağlı, henüz bağlı değil.', ''),
      h('p', {}, 'Ücretsiz oyun veritabanı IGDB, bir oyunun ortalama kaç saatte bittiğini verir. Kartta hikâyenin yüzde kaçında olduğun buna göre yazar. Bağlamazsan süreyi kartı düzenlerken kendin yazarsın.'),
      h('details', { open: state === 'key' }, h('summary', {}, 'Bağlantı adımları'), h('ol', {},
        h('li', {}, 'Twitch hesabında ', out('https://www.twitch.tv/settings/security', 'iki adımlı doğrulamayı'), ' aç.'),
        h('li', {}, out('https://dev.twitch.tv/console/apps/create', 'Uygulama kaydı sayfasında'), ' bir ad yaz, yönlendirme adresine ', copy('http://localhost'), ' yaz, istemci türünü “Confidential” seç.'),
        h('li', {}, 'Uygulamayı açıp numarasını ve yeni gizli anahtarını al, ', out(SECRETS, 'GitHub’daki gizli alanlara'), ' ekle:',
          h('ul', { class: 'g-secrets' }, field('TWITCH_CLIENT_ID', 'Client ID'), field('TWITCH_CLIENT_SECRET', 'Client Secret'))),
        h('li', {}, out(RUN, 'Yenileme sayfasında'), ' “Run workflow” düğmesine bas.'))));
  }

  const update = () => { drawSteam(); drawIgdb(); };
  const dialog = h('dialog', { class: 'g-dialog', 'aria-labelledby': 'links-title', onclose: () => { dialog.remove(); onclose(); }, onclick: (e) => { if (e.target === dialog) dialog.close(); } },
    h('div', { class: 'g-sheet' },
      h('div', { class: 'g-head' }, h('h2', { id: 'links-title' }, 'Bağlantılar'), h('button', { type: 'button', class: 'g-close', 'aria-label': 'Kapat', onclick: () => dialog.close() }, '×')),
      steam, igdb));
  update();
  document.body.append(dialog);
  showDialog(dialog);
  return { update };
}
