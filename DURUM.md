# Devir notu: Arşivim

> Bu ilk not 27 Aralık 2026'da README'den ve commit geçmişinden çıkarıldı; sohbetlerde kalan
> kararları içermez. Yanlış ya da eksik görürsen düzelt.

## Şu an (27 Aralık 2026)

- `main` dalında sürüm **2.27.0**: Ayarlar tam sayfa oldu, durumu ve süren işleri gösteriyor.
- Hemen öncekiler: resimlerde ne olduğunu tanıma (2.26.0), tweet bağlantılarının başlıkları
  (2.25.0), Videolar sayfası ve günün seçkisi (2.24.0), yedeğe resim ve video.

## Yarım kalan

- **Google Drive ile eşitleme** yazıldı ama kapalı: Google tarafındaki uygulama kimliği eklenince
  açılacak. README'de "yakında" diye geçiyor.
  - Google kaydı henüz yapılmadı (27 Aralık 2026). Bulut oturumunda denendi, işe yaramadı: Google giriş
    sayfası açılıyor ama kullanıcı buluttaki tarayıcıyı göremediği için giriş yapamıyor. Kayıt,
    kullanıcının kendi bilgisayarındaki tarayıcıda yapılmalı.
  - Kayıt bilgileri: proje ve uygulama adı "Arsivim", Google Drive API açık, kitle "Harici" ve
    yayında, istemci türü "Web uygulaması", yönlendirme adresi (eklenti kimliğiyle eşleştiği denetlendi)
    `http://127.0.0.1/mozoauth2/be9a09cc57e202cc1c3382e78f6c4f031cc9ee1b`.
  - Kullanıcının kararları: girişi ve şartların onayını kendisi yapar, yayınlamadan önce ona sorulur,
    kart ya da ücretli deneme kabul edilmez. İstemci gizli anahtarı hiçbir yere yazılmaz.

## Sıradaki adım

- Google kaydını bitirip istemci kimliğini `eklenti/cloud.js` içindeki `CLOUD_APP` değerine yazmak,
  sonra Drive eşitlemesini açıp denemek. Başka planlı iş bilinmiyor.
