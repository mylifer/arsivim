# Devir notu: Arşivim

> Bu ilk not 27 Aralık 2026'da README'den ve commit geçmişinden çıkarıldı; sohbetlerde kalan
> kararları içermez. Yanlış ya da eksik görürsen düzelt.

## Şu an (27 Aralık 2026)

- Yayındaki sürüm **2.28.0** (`main`, Mozilla imzalı): Google Drive eşitlemesi açıldı
  (`eklenti/cloud.js`, `CLOUD_APP`).
- Hemen öncekiler: resimlerde ne olduğunu tanıma (2.26.0), tweet bağlantılarının başlıkları
  (2.25.0), Videolar sayfası ve günün seçkisi (2.24.0), yedeğe resim ve video.

## Yarım kalan

- **Google Drive ile eşitleme** açıldı ama gerçek bir hesapla hiç denenmedi. Denenen: arayüz derleniyor;
  Google, istemci kimliğini ve yönlendirme adresini kabul edip giriş sayfasını açıyor.
- **Google kaydı** (27 Aralık 2026): proje ve uygulama adı "Arsivim", Drive API açık, kitle "Harici",
  istemci türü "Web uygulaması", yönlendirme adresi
  `http://127.0.0.1/mozoauth2/be9a09cc57e202cc1c3382e78f6c4f031cc9ee1b` (eklenti kimliğinden çıkar).
  - Uygulama **test modunda**, yayınlanmadı: yalnızca test kullanıcısı girebilir ve izin 7 günde bir
    dolar, "Yeniden bağlan" demek gerekir. Kalıcı çözüm Google'da Kitle sayfasından yayınlamak;
    Google bunun için ana sayfa ve gizlilik politikası adresi istiyor, ikisi de henüz yok.
  - Giriş yöntemi gizli anahtar kullanmaz. Anahtar hiçbir yere yazılmaz.
- Google Console işleri bulut oturumunda yapılamaz: kullanıcı oradaki tarayıcıda giriş yapamıyor.
  Kendi bilgisayarındaki oturumda yapılmalı.

## Kullanıcının kararları

- Hiçbir zaman para ödemek istemiyor: Google'da kart, faturalandırma ya da ücretli deneme kabul edilmez.
- Google'a girişi ve şartların onayını kendisi yapar.

## Sıradaki adım

- Kullanıcının 2.28.0'da Ayarlar'dan "Bağlan" deyip eşitlemeyi denemesi.
- Çalışırsa ve kullanıcı isterse: kısa bir gizlilik sayfası yazıp ana sayfa olarak GitHub sayfasını
  göstermek, sonra Google'daki uygulamayı yayınlamak. Google'ın GitHub adresini kabul edeceği
  denenmedi. Başka planlı iş bilinmiyor.
