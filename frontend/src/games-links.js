import { h, showDialog } from './dom.js';
import { playApps } from './games-model.js';
import { playList } from './games-data.js';
import { readJsonFiles } from './zip.js';

const REPO = 'https://github.com/fwkn1806/hobi-takip';
const SECRETS = `${REPO}/settings/secrets/actions/new`;
const RUN = `${REPO}/actions/workflows/deploy.yml`;
const time = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

const out = (href, label) => h('a', { href, target: '_blank', rel: 'noopener' }, label);

/** Kopyalanacak kısa metin; basınca panoya gider. */
function copy(text) {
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
  empty: 'Steam oyunlarını göstermedi. Gizlilik ayarlarında profilini ve oyun ayrıntılarını herkese açık yap.',
  error: 'Steam’e şu an ulaşılamadı. Bir sonraki yenilemede tekrar denenecek.',
};

/** Steam, Play Store ve oyun veritabanı bağlantılarının anlatımı ve durumu. update() yeni durumu gösterir. */
export function openGameLinks({ library, code, add, onclose }) {
  const steam = h('section', { class: 'g-tie' });
  const play = h('section', { class: 'g-tie' });
  const igdb = h('section', { class: 'g-tie' });
  let playNote = '';

  const field = (name, value) => h('li', {}, copy(name), h('span', {}, value));
  const status = (text, kind) => h('p', { class: `g-state ${kind}` }, text);

  function drawSteam() {
    const lib = library();
    const ok = lib?.status === 'ok' && lib.games;
    const steps = h('ol', {},
      h('li', {}, out('https://steamcommunity.com/dev/apikey', 'Steam’in anahtar sayfasını'), ' aç, alan adı kutusuna ', copy('fwkn1806.github.io'), ' yaz ve anahtarı al. Steam anahtarı, mağazada en az 5 dolar harcamış hesaplara veriyor.'),
      h('li', {}, out('https://steamcommunity.com/my/edit/settings', 'Steam gizlilik ayarlarında'), ' profilini ve oyun ayrıntılarını herkese açık yap, yoksa Steam oyunlarını göstermeyebilir.'),
      h('li', {}, out(SECRETS, 'GitHub’daki gizli alanlar sayfasında'), ' üç kayıt oluştur. Her birinde “Name” kutusuna ilkini, “Secret” kutusuna ikincisini yaz:',
        h('ul', { class: 'g-secrets' },
          field('STEAM_API_KEY', 'Steam’in verdiği anahtar'),
          field('STEAM_PROFIL', 'Steam profil sayfanın adresi'),
          h('li', {}, copy('HOBI_KODU'), code() ? copy(code()) : h('span', {}, 'Kod hazırlanıyor')))),
      h('li', {}, out(RUN, 'Yenileme sayfasında'), ' “Run workflow” düğmesine bas. Altı yedi dakika sonra bu sayfayı yenile.'));
    steam.replaceChildren(h('h3', {}, 'Steam'),
      !lib ? status('Bakılıyor…', '') : ok ? status(`Bağlı. Kitaplığında ${lib.games.length} oyun var, son yenileme ${time.format(lib.checkedAt)}.`, 'ok')
        : lib.status === 'none' ? status('Henüz bağlı değil.', '') : status(STEAM_TROUBLE[lib.status] ?? STEAM_TROUBLE.error, 'bad'),
      ok ? h('p', {}, 'Kartını yaptığın Steam oyunlarının saatleri her yenilemede kendiliğinden ilerler.') : h('p', {}, 'Oyunların, kapakları ve saatleri kendiliğinden gelir. Anahtarını yalnızca GitHub’a yaz, başka kimseyle paylaşma.'),
      ok ? h('div', { class: 'acts' }, h('button', { type: 'button', class: 'g-btn main', onclick: () => { dialog.close(); add(); } }, 'Oyunlarımı seç'), h('details', {}, h('summary', {}, 'Bağlantı adımları'), steps)) : steps);
  }

  const file = h('input', { type: 'file', accept: '.zip,.json,application/zip,application/json', multiple: true, hidden: true, onchange: async () => {
    const files = [...file.files];
    file.value = '';
    if (!files.length) return;
    let apps = [];
    try { apps = playApps(await readJsonFiles(files)); } catch (e) { console.warn('Play Store dosyası okunamadı.', e); }
    playNote = apps.length ? '' : 'Bu dosyada uygulama listesi bulunamadı. Google’dan inen zip dosyasını açmadan seç.';
    if (apps.length) playList(apps);
    drawPlay();
  } });
  function drawPlay() {
    const apps = playList();
    play.replaceChildren(h('h3', {}, 'Play Store'),
      playNote ? status(playNote, 'bad') : apps.length ? status(`Listen alındı: ${apps.length} uygulama.`, 'ok') : status('Henüz listen yok.', ''),
      h('p', {}, 'Google, Play Store için canlı bağlantı vermiyor ve oynama süresini paylaşmıyor. Uygulama listeni bir dosyayla bir kez alırsın, saatleri kartta sen artırırsın.'),
      h('ol', {},
        h('li', {}, out('https://takeout.google.com/', 'Google Takeout’u'), ' aç, önce bütün seçimleri kaldır, sonra yalnızca “Google Play Store”u işaretle.'),
        h('li', {}, 'Dışa aktarmayı başlat. Google hazır olunca e-postayla indirme bağlantısı yollar.'),
        h('li', {}, 'İnen zip dosyasını açmadan burada seç. Dosya siteye yüklenmez, yalnızca bu cihazda okunur.')),
      h('div', { class: 'acts' }, h('button', { type: 'button', class: apps.length ? 'g-btn' : 'g-btn main', onclick: () => file.click() }, apps.length ? 'Yeni dosya seç' : 'Dosyayı seç'),
        apps.length > 0 && h('button', { type: 'button', class: 'g-btn main', onclick: () => { dialog.close(); add(); } }, 'Oyunlarımı seç')));
  }

  function drawIgdb() {
    const state = library()?.catalog;
    igdb.replaceChildren(h('h3', {}, 'Telefon oyunlarının kapakları'),
      state === 'ok' ? status('Bağlı.', 'ok') : state === 'key' ? status('Twitch anahtarını kabul etmedi. İki alanı yeniden yapıştır.', 'bad') : state === 'error' ? status('Oyun veritabanına şu an ulaşılamadı, tekrar denenecek.', 'bad') : status('İsteğe bağlı, henüz bağlı değil.', ''),
      h('p', {}, 'Ücretsiz oyun veritabanı IGDB, telefon oyunlarının kapaklarını ve oyunların kaç saat sürdüğünü verir. Bağlamazsan bu kartların kapağı çizim olur, süreyi de kendin yazarsın.'),
      h('details', { open: state === 'key' }, h('summary', {}, 'Bağlantı adımları'), h('ol', {},
        h('li', {}, 'Twitch hesabında ', out('https://www.twitch.tv/settings/security', 'iki adımlı doğrulamayı'), ' aç.'),
        h('li', {}, out('https://dev.twitch.tv/console/apps/create', 'Uygulama kaydı sayfasında'), ' bir ad yaz, yönlendirme adresine ', copy('http://localhost'), ' yaz, istemci türünü “Confidential” seç.'),
        h('li', {}, 'Uygulamayı açıp numarasını ve yeni gizli anahtarını al, ', out(SECRETS, 'GitHub’daki gizli alanlara'), ' ekle:',
          h('ul', { class: 'g-secrets' }, field('TWITCH_CLIENT_ID', 'Client ID'), field('TWITCH_CLIENT_SECRET', 'Client Secret'))),
        h('li', {}, out(RUN, 'Yenileme sayfasında'), ' “Run workflow” düğmesine bas.'))));
  }

  const update = () => { drawSteam(); drawPlay(); drawIgdb(); };
  const dialog = h('dialog', { class: 'g-dialog', 'aria-labelledby': 'links-title', onclose: () => { dialog.remove(); onclose(); }, onclick: (e) => { if (e.target === dialog) dialog.close(); } },
    h('div', { class: 'g-sheet' },
      h('div', { class: 'g-head' }, h('h2', { id: 'links-title' }, 'Bağlantılar'), h('button', { type: 'button', class: 'g-close', 'aria-label': 'Kapat', onclick: () => dialog.close() }, '×')),
      steam, play, igdb, file));
  update();
  document.body.append(dialog);
  showDialog(dialog);
  return { update };
}
