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

Site https://fwkn1806.github.io/hobi-takip/ adresindedir. Her push'tan sonra GitHub Actions testleri çalıştırır ve siteyi kendiliğinden yayınlar.

Bir kez yapılması gereken ayarlar:

1. GitHub: **Settings > Pages > Source** olarak **GitHub Actions**'ı seç.
2. Firebase: **Authentication > Settings > Authorized domains** listesine `fwkn1806.github.io` ekle.
3. Firebase: `firestore.rules` dosyasının içeriğini **Firestore Database > Rules** sekmesine yapıştırıp **Publish**'e bas. Dosya değişirse bunu tekrarla. Kurallar her kullanıcının yalnızca kendi kayıtlarına erişmesini sağlar.

## Testler

```bash
npm test            # kayıt ve istatistik hesapları
npm run test:rules  # Firestore güvenlik kuralları (Java 25 gerekir)
```
