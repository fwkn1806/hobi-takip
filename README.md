# Hobi Takip

Kitaplarını, oyunlarını ve müziklerini tek yerde topladığın kişisel bir site. Her kaydın durumunu, puanını ve notunu tutar; bitirdiklerinden istatistik çıkarır.

## Bilgisayarında çalıştırma

[Node.js](https://nodejs.org) 22.12 veya üstü gerekir.

```bash
npm install
npm run dev
```

Site ilk hâliyle **deneme modunda** açılır: kayıtlar yalnızca o tarayıcıda durur.

## Her cihazdan kullanma (Firebase)

1. [Firebase konsolunda](https://console.firebase.google.com) yeni bir proje oluştur.
2. **Authentication** bölümünde giriş yöntemi olarak **Google**'ı aç.
3. **Firestore Database** bölümünde üretim modunda bir veritabanı oluştur.
4. Proje ayarlarından bir **web uygulaması** ekle. Gösterilen `firebaseConfig` değerlerini `src/firebase-config.js` dosyasına yapıştır. Bu değerler gizli değildir.
5. Siteyi yayınla (`PROJE_ID` yerine kendi proje kimliğini yaz):

   ```bash
   npx firebase-tools login
   npx firebase-tools use PROJE_ID
   npm run deploy
   ```

Site `https://PROJE_ID.web.app` adresinde açılır. Google hesabınla giriş yaptığın her cihazda aynı kayıtları görürsün. `firestore.rules`, her kullanıcının yalnızca kendi kayıtlarına erişmesini sağlar.

Deneme modunda eklediğin kayıtları taşımak için Firebase'i ayarlamadan önce **Yedek indir**'e, giriş yaptıktan sonra **Yedek yükle**'ye bas.

## Testler

```bash
npm test            # kayıt ve istatistik hesapları
npm run test:rules  # Firestore güvenlik kuralları (Java 25 gerekir)
```
