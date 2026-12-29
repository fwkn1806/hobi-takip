import { h } from './dom.js';
import { copy, out, RUN, SECRETS, time } from './games-links.js';
import { sideDialog } from './music-form.js';

const CLOUD = 'https://console.cloud.google.com/apis';
const PROJECT = '?project=hobi-takip';

export const TROUBLE = {
  key: 'Google anahtarı kabul etmedi. YOUTUBE_API_KEY alanına anahtarı yeniden yapıştır.',
  api: 'Anahtar doğru ama YouTube’a izni yok. 2. ve 3. adımlara yeniden bak.',
  list: 'Liste bulunamadı. Gizliliği “Liste dışı” olmalı ve YOUTUBE_LISTE alanında listenin bağlantısı durmalı.',
  code: 'HOBI_KODU eksik, o yüzden şarkıların alınmadı. 4. adımdaki kodu ekle.',
  lock: 'Şarkıların geldi ama kod uymuyor. HOBI_KODU alanına 4. adımdaki kodu yeniden yapıştır.',
  empty: 'Bağlandı ama listende henüz şarkı yok.',
  error: 'YouTube’a şu an ulaşılamadı. Bir sonraki yenilemede tekrar denenecek.',
};

/** Bağlı listelerin özeti: kaç liste, kaç şarkı, okunamayan var mı. */
const count = ({ lists, songs }) => `${lists > 1 ? `${lists} listende` : 'Listende'} ${songs?.length ?? 0} şarkı var`;
const missingText = ({ missing, lists }) => (missing.length ? `${missing.map((n) => `${n}.`).join(' ve ')} sıradaki liste okunamadı (${lists} listeden). Gizliliği “Liste dışı” olmalı, bağlantısı da tam olmalı.` : '');

/** YouTube Music çalma listesini bağlama adımları ve bağlantının durumu. */
export function openMusicLinks({ music, code }) {
  const ok = music?.status === 'ok';
  const secret = (name, value) => h('li', {}, copy(name), value);
  const steps = h('ol', { class: 'm-steps' },
    h('li', {}, 'YouTube Music’te bir çalma listesi yap ya da birini seç. Listeyi düzenleyip gizliliğini ', h('b', {}, 'Liste dışı'), ' yap, sonra Paylaş’tan bağlantısını kopyala. “Özel” kalırsa buradan görünmez. Birden fazla liste için bunu her birinde yap.'),
    h('li', {}, out(`${CLOUD}/library/youtube.googleapis.com${PROJECT}`, 'YouTube Data API sayfasını'), ' aç ve ', h('b', {}, 'Etkinleştir'), '’e bas. Ücretsiz.'),
    h('li', {}, out(`${CLOUD}/credentials${PROJECT}`, 'Kimlik bilgileri sayfasında'), ' yeni bir API anahtarı oluştur. API kısıtlaması olarak yalnızca “YouTube Data API v3” seç, anahtarı kopyala.'),
    h('li', {}, out(SECRETS, 'GitHub’daki gizli alanlar sayfasında'), ' şu kayıtları oluştur. “Name” kutusuna soldakini, “Secret” kutusuna karşısındakini yaz:',
      h('ul', { class: 'm-secrets' },
        secret('YOUTUBE_API_KEY', h('span', {}, 'Kopyaladığın anahtar')),
        secret('YOUTUBE_LISTE', h('span', {}, 'Listenin bağlantısı. Birden fazlaysa hepsini alt alta yapıştır.')),
        // Steam bağlıysa bu kod zaten eklidir.
        (music?.steam !== 'ok' || ['code', 'lock'].includes(music?.status)) && secret('HOBI_KODU', code ? copy(code) : h('span', {}, 'Kod hazırlanıyor')))),
    h('li', {}, out(RUN, 'Yenileme sayfasında'), ' “Run workflow” düğmesine bas. Birkaç dakika sonra bu sayfayı yenile.'));

  sideDialog(!ok ? 'Çalma listeni bağla' : music.lists > 1 ? 'Çalma listelerin' : 'Çalma listen', h('div', { class: 'm-body' },
    ok ? h('p', { class: 'm-state ok' }, `Bağlı. ${count(music)}, son yenileme ${time.format(music.at)}.`)
      : music && music.status !== 'none' && h('p', { class: 'm-state bad' }, TROUBLE[music.status] ?? TROUBLE.error),
    music?.missing.length > 0 && h('p', { class: 'm-state bad' }, missingText(music)),
    h('p', {}, ok ? 'Listene eklediğin şarkılar birkaç saat içinde burada gezegen olur. Listeden çıkardıkların da kaybolur, ama puan ya da not verdiklerin kalır.'
      : 'Bir kez bağlayınca listene eklediğin her şarkı, eklediğin ayın yörüngesine kendiliğinden yerleşir. Site herkese açık olduğu için listen şifreli durur, yalnızca senin hesabın açar.'),
    ok && h('p', {}, 'Yeni bir liste eklemek için YOUTUBE_LISTE alanına bütün listelerin bağlantısını alt alta yeniden yapıştır. GitHub eski değeri göstermez, yenisi onun yerine geçer.'),
    ok ? h('details', {}, h('summary', {}, 'Bağlantı adımları'), steps) : steps,
    h('p', { class: 'm-soft' }, 'Şarkı adları ve kapaklar ', out('https://www.youtube.com', 'YouTube'), '’dan gelir.')));
}
