# Hobi Takip

Mangalarını, video oyunlarını ve müziklerini tek yerde topladığın kişisel bir site. Her kaydın durumunu, puanını ve notunu tutar; bitirdiklerinden istatistik çıkarır.

Site: https://fwkn1806.github.io/hobi-takip/

## Yapı

| Klasör | İçinde ne var | Nerede çalışır |
|---|---|---|
| `frontend/` | Arayüz: raf, istatistik, kayıt formu | GitHub Pages |
| `backend/` | Firestore güvenlik kuralları, Firebase ayarları ve kural testleri | Firebase (giriş ve veritabanı) |

Frontend, Firebase ile yalnızca `frontend/src/store.js` üzerinden konuşur. Kayıt alanları iki yerde tanımlıdır: `frontend/src/model.js` ve `backend/firestore.rules`. Yeni bir alan eklerken ikisini birlikte değiştir; backend testleri uyumlarını denetler. Veritabanındaki iç adlar `kitap` (manga), `oyun` (video oyunu) ve `muzik`; ekranda görünen adlar `model.js` içindeki `label` alanındadır.

## Frontend

[Node.js](https://nodejs.org) 22.12 veya üstü gerekir.

```bash
cd frontend
npm install
npm run dev     # bilgisayarında çalıştırır
npm test        # kayıt ve istatistik hesapları
```

Her push'tan sonra GitHub Actions testleri çalıştırır ve siteyi kendiliğinden yayınlar.

## Backend

```bash
cd backend
npm install
npm test        # güvenlik kuralları (Java 25 gerekir)
```

Kurallar kendiliğinden yayınlanmaz. `firestore.rules` değişince içeriğini Firebase konsolunda **Firestore Database > Rules** sekmesine yapıştırıp **Publish**'e bas. Terminalden yapmak istersen `npx firebase-tools login` ile giriş yapıp `npm run deploy` çalıştır.

## Bir kez yapılan ayarlar

1. GitHub: **Settings > Pages > Source** olarak **GitHub Actions** seçili olmalı.
2. Firebase: **Authentication** altında Google ile giriş açık, **Settings > Authorized domains** listesinde `fwkn1806.github.io` ekli olmalı.
3. Firebase: **Firestore Database** oluşturulmuş ve kurallar yayınlanmış olmalı.

Başka bir Firebase projesi kullanmak için `frontend/src/firebase-config.js` ve `backend/.firebaserc` dosyalarını değiştir.
