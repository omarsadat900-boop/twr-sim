# TWR SİM

LTAC Esenboğa kule simülatörü (ATC + pilot/instructor), çok oyunculu sunucu.

## Çalıştırma
```
npm install
npm start          # http://localhost:8080
```
Ortam değişkenleri: `PORT` (varsayılan 8080), `ADMIN_KEY` (verilirse yönetici olmak için linke `?key=...` eklenir; verilmezse ilk giren yönetici olur).

## Hesaplar, sahip onayı ve yetkiler
Giriş her zaman açıktır. Hesabı olmayan ve onay almayan kimse oyuna giremez.
- **Kayıt:** Ad, soyad, e-posta, şifre ve "Ben robot değilim" (Google reCAPTCHA v2) isteniyor. Kayıt, bir sahip **Hesabı aç** diyene kadar beklemede kalır; o zamana kadar giriş yapılamaz.
- **Sahipler** (`OWNER_EMAILS`): Kendi hesaplarını aynı formla bir kez açarlar. Bu sırada `OWNER_SETUP_CODE` kodunu yazmaları gerekir; böylece başkası sahip e-postasıyla kayıt olamaz. Sahipler onaysız girer.
- **Sahip seviyeleri:** `OWNER_EMAILS`'te ilk yazılan **baş sahip**, ikincisi **sahip**.
  - Sahip, baş sahibin konuşma ya da kontrol yetkisini değiştiremez ve onu oyundan çıkaramaz. Baş sahip bunları sahip için yapabilir.
  - Sahibin hesap işlemleri (hesap açma, kayıt reddetme, hesap silme) baş sahibe istek olarak düşer; baş sahip onaylarsa uygulanır.
  - Oyun içi işlemler (girişe onay, konuşma, kontrol, çıkarma) iki sahipte de anında çalışır.
- **Konuşma:** Yeni katılan biri varsayılan olarak konuşamaz. Sahip, onay kartında ya da panelde istediği kişilere konuşma izni verir.
- **Her giriş:** Sahip olmayanlar her girişte çevrimiçi bir sahibin onayını bekler. Çevrimiçi sahip yoksa giriş yapılamaz.
- **Yetkiler:** Onay kartında ve "👥 Yetkiler" panelinde ayarlanır: konuşma açık/kapalı; pilotta değiştirme ya da sadece izleme; Çıkar.
- **Hesaplar:** Aynı panelde bekleyen kayıtlar onaylanır ya da reddedilir. Açık bir hesap silinebilir.
- Şifreler scrypt ile özetlenir; düz metin saklanmaz. Giriş denemeleri IP ve e-posta başına sınırlıdır.

| Değişken | Açıklama |
|---|---|
| `DATABASE_URL` | Postgres bağlantısı (ör. Neon ücretsiz). Render'ın ücretsiz diski her yeniden başlatmada silindiği için hesaplar burada tutulur. Verilmezse `data/accounts.json` kullanılır (sadece yerel). |
| `OWNER_EMAILS` | Sahiplerin e-postaları, virgülle ayrılmış. Depoya yazılmaz. |
| `OWNER_SETUP_CODE` | Sahiplerin ilk kayıtta yazdığı gizli kod. |
| `RECAPTCHA_SITE_KEY`, `RECAPTCHA_SECRET` | Google reCAPTCHA v2 ("Ben robot değilim" kutusu). Render'da bunlar olmadan yeni kayıt kapalıdır. |
| `SESSION_SECRET` | Uzun rastgele bir metin. Verilmezse sunucu her yeniden başladığında herkes tekrar giriş yapar. |
| `NO_SIGNIN=1` | Sadece yerel deneme içindir: girişi kapatır. Render'da etkisi yoktur. |

## Render
New → Web Service → bu depo → Build: `npm install`, Start: `npm start`.

## Kaynak
`kaynak/` klasörü: meydan verisi (`data/ltac.json`, `data/geo_tr.json`), sayfa şablonları (`public/*.template.html`, `wx.js`, `net.js`) ve derleme betiği (`tools/build_all.py`). Derlenen sayfalar `public/` klasörüne kopyalanır (tower.html → atc.html).

## 3D uçak modelleri
Kule görünümünde 11 tipin hepsi gerçek uçak modelleriyle çizilir: FlightGear açık kaynak uçakları (GPL) ve A350 için
amvlab (CC BY 4.0). Ayrıntılar ve boyalar `public/models3d/CREDITS.md`, yeniden üretmek için `kaynak/tools/fg/build_models.sh`.
