# Hobi Takip

Kitaplarını, oyunlarını ve müziklerini tek yerde topladığın kişisel bir site. Her kaydın durumunu, puanını ve notunu tutar; bitirdiklerinden istatistik çıkarır.

## Bilgisayarında çalıştırma

[Node.js](https://nodejs.org) 22.12 veya üstü gerekir.

```bash
npm install
npm run dev
```

Google hesabınla giriş yap; kayıtların Firebase'de tutulur ve her cihazında aynıdır.

## Yayınlama

```bash
npx firebase-tools login   # yalnızca ilk seferde
npm run deploy
```

Site https://hobi-takip.web.app adresinde açılır. Komut, siteyle birlikte `firestore.rules` dosyasını da yayınlar; bu kurallar her kullanıcının yalnızca kendi kayıtlarına erişmesini sağlar.

Firebase projesinde (`hobi-takip`) **Authentication** altında Google ile girişin açık ve **Firestore Database**'in oluşturulmuş olması gerekir. Başka bir proje kullanmak için `src/firebase-config.js` ve `.firebaserc` dosyalarını değiştir.

## Testler

```bash
npm test            # kayıt ve istatistik hesapları
npm run test:rules  # Firestore güvenlik kuralları (Java 25 gerekir)
```
