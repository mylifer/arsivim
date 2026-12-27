# Devir notu: Arşivim

> Bu ilk not 27 Aralık 2026'da README'den ve commit geçmişinden çıkarıldı; sohbetlerde kalan
> kararları içermez. Yanlış ya da eksik görürsen düzelt.

## Şu an (26 Aralık 2026)

- `main` dalında sürüm **2.27.0**: Ayarlar tam sayfa oldu, durumu ve süren işleri gösteriyor.
- Hemen öncekiler: resimlerde ne olduğunu tanıma (2.26.0), tweet bağlantılarının başlıkları
  (2.25.0), Videolar sayfası ve günün seçkisi (2.24.0), yedeğe resim ve video.

## Yarım kalan

- **Google Drive ile eşitleme** yazıldı ama kapalı: Google tarafındaki uygulama kimliği eklenince
  açılacak. README'de "yakında" diye geçiyor.
  - Google Cloud Console'da henüz hiçbir şey oluşturulmadı (proje, izin ekranı, istemci yok).
  - **İşe yaramadı:** bulut oturumunda iki kez denendi. Kullanıcı buluttaki tarayıcıyı göremediği
    için Google'a giremiyor; bulut oturumu da onun bilgisayarındaki tarayıcıya ulaşamıyor.
    Bu kayıt, kullanıcının bilgisayarında çalışan bir oturumda ya da elle yapılmalı.
  - Kullanıcının kararları: girişi ve şartların onayını kendisi yapar; uygulamayı yayınlamadan
    önce ona sorulur; kart ya da ücretli deneme kabul edilmez; gizli anahtar sohbete yazılmaz.

## Sıradaki adım

- Google kaydını yapıp istemci kimliğini `eklenti/cloud.js` içindeki `CLOUD_APP` değerine yazmak.
- Google uygulama kimliği eklenince Drive eşitlemesini açıp denemek. Başka planlı iş bilinmiyor.
