# Hobi Takip

Mangalarını, video oyunlarını ve müziklerini tek yerde topladığın kişisel bir site. Her kaydın durumunu, puanını ve notunu tutar.

Site: https://fwkn1806.github.io/hobi-takip/

## Yapı

| Klasör | İçinde ne var | Nerede çalışır |
|---|---|---|
| `frontend/` | Arayüz: giriş, manga, video oyunu ve müzik sayfaları | GitHub Pages |
| `backend/` | Firestore güvenlik kuralları, Firebase ayarları ve testleri | Firebase (giriş ve veritabanı) |
| `backend/new-chapters/` | Yeni bölümleri bulan toplayıcı | GitHub Actions (üç saatte bir) |
| `backend/games/` | Steam kitaplığını ve oyun kataloğunu alan toplayıcı | GitHub Actions (üç saatte bir) |
| `backend/music/` | YouTube Music çalma listeni alan toplayıcı | GitHub Actions (üç saatte bir) |

Frontend, Firebase ile yalnızca `frontend/src/store.js` üzerinden konuşur. Kayıt alanları iki yerde tanımlıdır: `frontend/src/model.js` ve `backend/firestore.rules`. Yeni bir alan eklerken ikisini birlikte değiştir; backend testleri uyumlarını denetler. Veritabanındaki iç adlar `kitap` (manga), `oyun` (video oyunu) ve `muzik`; ekranda görünen adlar `model.js` içindeki `label` alanındadır.

## Giriş sayfası

Karakter seçme ekranı gibi çalışır (`home.js`, `home.css`): seçili hobi ekranı kaplar, adı karakterin arkasında dev harflerle durur, ötekiler altta küçük resimleriyle bekler. Küçük resimlere basarak, ok tuşlarıyla ya da telefonda parmakla kaydırarak geçilir; ekranı çapraz bir kesik açar. Karaktere ya da **… gir** düğmesine basınca hobinin sayfasına girilir. Son bakılan hobi o cihazda hatırlanır, sayfa onunla açılır.

Karakterler katmanlara ayrılmıştır (`frontend/src/art/kapi-*.webp`; `-k` ile bitenler küçük boydur, `kapi-yuz-*` seçim resimleridir). Seçili olmayanların resimleri sayfa açıldıktan sonra arkada yüklenir.

- **Manga**: kılıcını bileyen usta, taşı tutan kol, kıvılcım ve atkı. El taşı kılıç boyunca iki kez iter, sonra kılıcın üstünden bir parıltı geçer. Altında okumakta olduğun en çok dört serinin kapağı durur; yoksa sıradakiler ya da son bitenler. Kapağa basınca o kayıt açılır.
- **Video oyunu**: kart masasındaki oyuncu, atkı ve üç kart. Kartlardaki oyunlar masanın kenarındaki **Kartları seç** ile seçilir (`games-table.js`), yeri kaydın etiketinde `masa:0`, `masa:1`, `masa:2` diye durur. Seçilmeyen yere kendiliğinden gelir: ortaya oynadığın oyun, yanlara sonrakiler; oyun yoksa kart kapalı durur.
- **Müzik**: avucunu açmış dinleyici ve atkısı. Avucunun üstünde küçük bir galaksi süzülür: ortadaki gezegen son eklenen şarkının kapağıdır, çevresinde ondan önceki dört şarkı döner, notalar yükselir. Son eklenen dört şarkıdan birine basınca galaksi o şarkıyla açılır.
- **Hesap düğmesi**: sağ üstteki baş harf. Yedek indirme, yedek yükleme ve çıkış onun menüsündedir.
- **Atkılar** (`flutter.js`): resim dikey dilimlere bölünüp dalgalandırılır; yalnızca seçili olanınki çizilir. Cihazda "hareketi azalt" açıksa her şey durur.

## Manga sayfası

- **Keşfet** (`manga-discover.js`): üstte kılıç kesiği paneller (telefonda 3, geniş ekranda 5). Panellere önce yeni bölümü çıkan takip ettiğin seriler, sonra bekleyen bölümü olanlar, yer kalırsa listende olmayan yeni bölümler girer (`manga-panels.js`). Altında yeni murim serileri, yeni bölümler ve haftanın yükselenleri durur. Yeni bölümler Türkçe ve orijinal olarak iki listedir. Türkçe liste çeviri sitelerine eklenen bölümleri gösterir (`data/new-chapters-tr.json`, son 7 gün); siteler yalnızca gün verdiği için saat yazmaz. Orijinal liste için toplayıcı, en popüler devam eden 1000 manhwa/manhua ve 400 manganın bölüm sayısına bakar; artanları `data/new-chapters.json` dosyasına yazar. Önceki sayıları yayındaki siteden okur, bu yüzden veritabanı ya da anahtar istemez. Bu liste son 14 günü tutar. Toplayıcının izlemediği ama senin okuduğun serilere tarayıcın bakar (`latest.js`, 12 saatte bir); artan bölüm yalnızca o cihazda, "listenden" notuyla görünür.
- **Serilerim** (`manga-mine.js`): kendi listen; durum, çeşit, etiket ve ada göre süzülür. Elle eklenen seriler "Hepsinin kapağını getir" ile katalogdaki serilerine bağlanır (`cover-fill.js`): adı birebir tutan seri alınır, tutmazsa Türkçe adından denenir. Bulunamayan seri bir ay yeniden sorulmaz. Kayıt penceresi `manga-form.js`, bölüm sayacı `chapter-field.js` içindedir. Okuduğun bölüm serinin çıkan son bölümünü geçemez (`latest.js`): son bölüm, katalog ve Türkçe kaynaklardan ileride olandır. En çok 5 bölüm fazlası "yeni çıktı" denerek kaydedilir; katalog geride kalırsa sınır o seri için kapatılabilir (tercih yalnızca o cihazda saklanır). Kapaklar rafta kendi oranında durur, kırpılmaz. Ustalık bir seride okunan bölüme göredir (`MASTERY`): Çırak 1, Yetkin 30, Usta 100, Büyük usta 250, Efsane 500.
- **Profil** (`manga-profile.js`): okunan her bölüm bir Qi'dir, rütbeler `RANKS` içindedir. Dağ manzarasının (`manga-peak.js`) telefon ve geniş ekran için iki ayrı görseli ve yolu vardır; rütbe yükseldikçe sis çekilir, ay parlar, evlerin ışığı yanar.
- **Okuma takvimi** (`reading-log.js`): her yıl için `okuma-2026` gibi tek bir gizli kayıt tutulur, günlerin bölüm sayıları not alanında virgülle ayrılır. Bu kayıt listelerde görünmez, yedeğe girer. Takvime +1/−1 ve kayıt penceresinde en çok 50 bölümlük değişiklikler yazılır; yeni eklenen serinin eski bölümleri yazılmaz.
- **Arşiv** (`#manga/arsiv`, eski `#manga/seriler` de açılır; `manga-catalog.js`): bütün katalog, tarayıcıdan doğrudan okunur (`catalog.js`), en popülerden başlar. Süzgeçteki etiketler ve Türkçeleri `manga-tags.js` içindedir.
- **Görseller** (`frontend/src/art`): dağ, kütüphane ve fırça izleri sayfanın konsept görselinden hazırlandı. Büyük kapaklar ve başlıklar dışında hat yazısı kullanılmaz.
- **Özetler** (`summaries.json`, katalog numarası → özet): murim etiketli bütün serilerin ve en popüler manhwa/manhuaların kısa Türkçe özetleri. Bu site için yazıldı; MangaBaka tanıtım metinlerinin kopyalanmasına ve toplu saklanmasına izin vermediği için onların çevirisi buraya konmaz. Özeti olmayan seride İngilizce tanıtım ve onu Google Çeviri'de açan bir bağlantı görünür.
- **Kapaklar** (`cover.js`): kayıtta küçük boyun adresi durur; ekranda kaplayacağı yere yeten boy (240-1280 piksel) kataloğun sunucusundan yüklenir.

Türkçe çevirilerin kaçıncı bölümde olduğu iki siteden gelir. Her birinin kendi dosyası vardır, biri okunamazsa eski bilgisi kalır ve diğeri etkilenmez:

- **Okutoon** (`backend/new-chapters/turkish.js`): "son güncellenenler" listesi değişiklik olmayan sayfaya kadar okunur, yeni bölümün numarası ve günü seri sayfasından okunur. Her seferinde yeni güncellenen en çok 130, sıra bekleyen en çok 30 seri sayfası açılır.
- **Webtoon Hattı**, webtoonhatti.com.tr (`backend/new-chapters/webtoonhatti.js`): seri listesi sitenin herkese açık WordPress listesinden, son bölüm ve diğer adlar seri sayfasından okunur. Her seferinde en çok 150 sayfa açılır; önce yeni güncellenenler, sonra izlenen seriler, murim ve diğerleri. Aynı gün toptan yüklenen eski bölümler yeni sayılmaz. webtoonhatti.club botlara kapalı olduğu için okunmaz.

Yeni Türkçe bölümü çıkan ama izlenmeyen seriler katalogda adlarıyla aranır (her seferinde en çok 120 arama); adı tam tutmayan listeye girmez.

Sitelerden yalnızca ad, bölüm sayısı, bölümün eklendiği gün ve çevirinin yapay zekâyla yapılıp yapılmadığı alınır. Seriler adlarına göre eşleşir (`frontend/src/titles.js`), ekranda ileride olan kaynağın sayısı görünür. O sayı yapay zekâ çevirisininse yanında yazar; Serilerim'de insan çevirisinin geldiği bölüm de ayrıca görünür. Yeni bir kaynak eklemeden önce robots.txt dosyasına ve kullanım koşullarına bak; Gölge Bahçesi örneğin otomatik taramayı yasaklıyor.

Seri bilgileri, kapaklar ve bölüm sayıları [MangaBaka](https://mangabaka.org) ve kaynaklarından (AniList, MyAnimeList, MangaUpdates) gelir. MangaBaka verisi [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) lisanslıdır: ticari olmayan kullanım, kaynak belirtilerek. Dakikada en fazla 30 arama yapılabilir.

GitHub, 60 gün hiç değişiklik yapılmayan açık repolarda zamanlanmış işleri durdurur. Keşfet yenilenmez olursa **Actions** sekmesinden "Siteyi yayınla" işini yeniden aç.

## Video oyunu sayfası

Her oyun bir koleksiyon kartı (`games-card.js`, görünümü `games-card.css`). Sayfanın iskeleti `games.js`, kurallar `games-model.js` içindedir. Üç sekmesi var:

- **Albüm** (`#video-oyunu`): üstte vitrin (`games-shelf.js`), altında halkalı albüm (`games-binder.js`). Geniş ekranda iki yaprak, dar ekranda tek yaprak görünür. Kartın numarası albüme girdiği sıradır. Karta basınca eldeki kart açılır (`games-hand.js`), çevrilince arkasında başarımlar, puan, not ve bitirme tarihi durur.
- **Oyun ekle** (`games-add.js`): Steam kitaplığı Oynadıklarım, Hiç oynamadıklarım ve Hepsi diye bölünür. Albümün üstündeki düğme ve Profil doğrudan oynanmayanları açar.
- **Profil** (`#video-oyunu/profil`, `games-player.js`): Steam bağlıysa bütün kitaplık, değilse yalnızca kartlar sayılır.
- **Haberler** (`#video-oyunu/haberler`, `games-news.js`).

Kartın seviyesi yalnızca oynama süresine bağlıdır (`TIERS`): Mat, Bronz 5, Gümüş 20, Altın 50, Holografik 100, Prizma 250, Efsane 500 saat.

- Oyunun nerede oynandığı ve sonunun olmadığı kaydın etiketlerinde durur (`steam`, `diger`, `sonsuz`; `telefon` yalnızca eski kartlarda). Saat `progress`, süre `total` alanındadır.
- Vitrindeki kartların etiketi `vitrin:sıra;ışık;sahne;ad` biçimindedir; ışık, sahne ve ad her kartta aynıdır. Hiç kart seçilmediyse vitrinde en çok oynananlar durur.
- Puan 10 üzerindendir, bkz. Müzik sayfası altındaki puan notları.

Bağlantıların adımları sitede **Bağlantılar** penceresinde yazar (`games-links.js`). Hiçbiri zorunlu değildir; anahtarlar GitHub'da **Settings > Secrets and variables > Actions** altında durur:

| Ad | Ne işe yarar |
|---|---|
| `STEAM_API_KEY`, `STEAM_PROFIL`, `HOBI_KODU` | Steam kitaplığın, saatlerin, başarımların ve oyun araması |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | IGDB: oyunların ortalama kaç saatte bittiği |

- **Steam** (`backend/games/steam.js`): saatler her yayında yenilenir, kartı olan oyunlarda yalnızca ileri gider. Repo ve site herkese açık olduğu için kitaplık `data/steam.json` içinde şifreli durur (`frontend/src/lock.js`). Kilidi `HOBI_KODU` açar; site onu giriş yapan hesabın numarasından üretir ve yalnızca hesabın sahibine gösterir. Toplayıcının kayıtlarına oyun adı ya da sayısı yazma, Actions kayıtları da herkese açıktır.
- **Başarımlar** (`backend/games/achievements.js`): saati değişen ya da bir haftadır bakılmayan oyunların başarımları ve profilin seviyesi yenilenir, diğerleri önceki yayından alınır. `data/steam.json` içinde kitaplıkla birlikte şifreli durur. Steam'in 500 hatası verdiği oyunlarda `GetTopAchievementsForGames` yolu kullanılır. Steam'de "Oyun ayrıntıları" gizliyse gelmez, site bunu söyler.
- **Oyun günlüğü** (`backend/games/play-log.js`): Steam yalnızca toplam saati verir, bu yüzden hangi gün kaç saat oynandığı iki yenileme arasındaki farktan çıkarılıp `data/play-log.json` içinde şifreli biriktirilir. İleride yapılacak "Oyun yılım" sekmesi bunu kullanacak. Günlük yeniden üretilemez: `keep-log.js` onu yayından önce canlı siteden alır, alamazsa yayını durdurur; `HOBI_KODU` uymuyorsa dosyaya dokunulmaz. Her yayının Actions sayfasında 90 gün duran `oyun-gunlugu` adlı bir yedeği vardır.
- **IGDB** (`backend/games/igdb.js`): süreler günde bir yenilenir.
- **Haberler** (`backend/games/news.js`, sekme `games-news.js`): Merlin’in Kazanı, Atarita ve Oyun Günlüğü'nün RSS akışından başlık, özet ve görsel alınır, haber kendi sitesinde açılır. Bedava oyunlar GamerPower'dan gelir; sayfada GamerPower bağlantısının durması kullanım şartıdır. Son oynanan 40 oyunun Steam duyuruları kitaplığı ele vereceği için `data/steam.json` içinde şifreli durur. Bunların hiçbiri anahtar istemez.

Oyun adları, kapakları ve etiketleri Steam'den, oyun süreleri [IGDB](https://www.igdb.com)'den gelir. Steam verisi [Steam Web API koşullarına](https://steamcommunity.com/dev/apiterms) bağlıdır: anahtar gizli kalır, kimseyle paylaşılmaz. Bu site Valve ile bağlantılı değildir.

## Müzik sayfası

Üç boyutlu bir galaksi: her şarkı bir gezegen, her ay bir yörünge, en içteki son ay (`music.js`). Sahne `galaxy.js`, yüzeyleri `galaxy-shaders.js`, gezegenlerin yüzü `galaxy-cover.js` içindedir; three.js yalnızca bu sayfa açılınca iner. Üç boyutlu çizim yoksa şarkılar liste olarak görünür.

- **Şarkı ekleme** (`music-form.js`): yapıştırılan YouTube ya da YouTube Music bağlantısının adı YouTube'un oEmbed adresinden gelir, anahtar istemez.
- **Çalma listesi** (`backend/music/youtube.js`): "Liste dışı" bir listenin şarkıları ve eklendikleri gün her yayında yenilenir. Bu şarkılar veritabanına yazılmaz; `data/music.json` içinde Steam kitaplığı gibi şifreli durur, kilidini `HOBI_KODU` açar. Puan ya da not verilen şarkı kendi kaydını alır ve listeden çıkarılsa da kalır (`withPlaylist`, `music-model.js`).
- Birden fazla liste bağlıysa hepsi aynı galakside birleşir; iki listede de olan şarkı ilk eklendiği günde durur. Okunamayan liste ötekileri durdurmaz, sırası bağlantı penceresinde yazar.
- Bütün puanlar 10 üzerinden küsuratlıdır (`score-field.js`). Güvenlik kuralları `rating` alanında 0-5 arası tam sayı beklediği için şarkı puanı veritabanında `progress` alanında durur; çevirme `toDoc` ve `fromDoc` içindedir (`model.js`).
- **Manganın puanı** (`manga-score.js`): genel puan ile hikâye, çizim, karakterler, dövüşler ve evren puanları, hepsi 10 üzerinden küsuratlı. Genel puan ayrıntıların ortalamasıdır, elle yazılırsa öyle kalır. Veritabanında `puan:genel;hikâye;çizim;karakterler;dövüşler;evren` biçiminde son etikette durur (`toDoc`, `model.js`); eski 5 üzerinden puanlar okunurken iki katına çevrilir.
- Bütün sayfaların stilleri aynı anda yüklüdür. Bir sınıf adını iki sayfanın stilinde birden kullanma; `tests/styles.test.js` bunu denetler.
- **En sevdiklerim**: 7 ve üstü puan alan en yüksek 10 şarkı (`bestSongs`, `music-model.js`) altın renkli bir takımyıldız olur. Dizilişi `galaxy.js` içindeki `crown` yapar: geniş ekranda birinci ortada, dik ekranda en üstte durur.
- Şarkının YouTube numarası kaydın kapak adresinde durur, kayıt numarası da ondan üretilir. Aynı şarkı bu yüzden iki kez eklenemez.
- Bir dönemde en çok 300 (telefonda 160) gezegen çizilir; kalabalık aylar en yenilerle kırpılır, hepsi **Ara** listesindedir. Halkalı gezegenler, en çok eklediğin beş sanatçıdan en az üç şarkısı olanlarındır.

| Ad | Ne işe yarar |
|---|---|
| `YOUTUBE_API_KEY` | Yalnızca YouTube Data API v3'e izinli Google anahtarı |
| `YOUTUBE_LISTE` | Çalma listelerinin bağlantıları, alt alta |

Adımları sitede **Çalma listemi bağla** penceresinde yazar (`music-links.js`). YouTube, API'den alınan bilginin yenilenmeden 30 günden uzun saklanmasına izin vermez; toplayıcı o yüzden 29 günü geçen dosyayı atar. Anahtar açık kaynak kodun içine konmaz.

## Frontend

[Node.js](https://nodejs.org) 22.12 veya üstü gerekir.

```bash
cd frontend
npm install
npm run dev     # bilgisayarında çalıştırır
npm test        # kayıt, puan ve sayfa hesapları
```

Her push'tan sonra ve üç saatte bir GitHub Actions testleri çalıştırır, yeni bölümleri, oyunları ve müziği toplar, siteyi yayınlar.

## Backend

```bash
cd backend
npm install
npm run test:chapters   # yeni bölüm hesapları
npm run test:games      # Steam ve IGDB toplayıcısı
npm run test:music      # çalma listesi toplayıcısı
npm run test:rules      # güvenlik kuralları (Java 25 gerekir)
```

Kurallar kendiliğinden yayınlanmaz. `firestore.rules` değişince içeriğini Firebase konsolunda **Firestore Database > Rules** sekmesine yapıştırıp **Publish**'e bas. Terminalden yapmak istersen `npx firebase-tools login` ile giriş yapıp `npm run deploy` çalıştır.

## Bir kez yapılan ayarlar

1. GitHub: **Settings > Pages > Source** olarak **GitHub Actions** seçili olmalı.
2. Firebase: **Authentication** altında Google ile giriş açık, **Settings > Authorized domains** listesinde `fwkn1806.github.io` ekli olmalı.
3. Firebase: **Firestore Database** oluşturulmuş ve kurallar yayınlanmış olmalı.

Başka bir Firebase projesi kullanmak için `frontend/src/firebase-config.js` ve `backend/.firebaserc` dosyalarını değiştir.
