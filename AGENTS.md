# Arşivim

Instagram, YouTube, X ve Reddit beğenilerini tek yerde toplayan kişisel Firefox eklentisi. Veriler
yalnızca kullanıcının bilgisayarında durur. Özelliklerin tamamı: `README.md`.

## Kullanıcıyla çalışma biçimi

- Kullanıcının kodlama eğitimi yok. Sade Türkçe ve kısa yaz: ne oldu, neden oldu, ne değişti.

## Yapı

- `arayuz/`: arayüzün kaynağı (React, Tailwind CSS, shadcn/ui). `cd arayuz && npm ci && npm run
  build` çıktıyı `eklenti/ui/` klasörüne yazar; `eklenti/ui/` elle düzenlenmez.
- `eklenti/`: eklentinin kendisi. `yayinla.mjs`: imzalatma ve yayın.

## Kurallar

- Kullanıcının yazıları, resimleri ve aramaları dışarı gönderilmez. Dış siteye istek atan her
  özellik kapalı gelir ve ne gönderdiği arayüzde yazar.
- Arayüz metinleri Türkçe ve "sen" dilindedir.

## Yayın

- `eklenti/manifest.json` içindeki sürüm artırılıp `main`'e gönderilince GitHub derler, Mozilla'ya
  imzalatır ve yayınlar; kurulu eklentiler güncellemeyi görür. İmza gecikirse her günkü iş tamamlar.

## Devir teslim (bütün yapay zekâ araçları için)

Bu projede farklı zamanlarda farklı araçlar çalışır (Claude, Codex, Antigravity).
Ortak hafıza sohbetler değil, bu depodur.

- **Başlarken:** depoyu güncelle, `DURUM.md`'yi ve son commit'leri oku. Not kodla
  çelişirse koda güven ve notu düzelt.
- **İş bitince ya da yarım kalınca**, son yanıttan önce `DURUM.md`'yi güncelle: şu anki
  durum, yarım kalanlar, denenip işe yaramayanlar, kullanıcının kararları ve nedenleri,
  sıradaki adım. Kullanıcıdan hatırlatma ya da onay bekleme.
- `DURUM.md` değişiklik listesi değildir, onu git tutar. En üstte güncel durum durur;
  eskiyen ayrıntı kısaltılır ya da silinir (git geçmişinde kalır).
- Kalıcı kurallar `DURUM.md`'ye değil bu dosyaya yazılır.
- Not, kodla aynı commit'te gider. Yalnızca not değiştiyse başlığa `[skip ci]` yazılır.
- Depo **herkese açık**: şifre, anahtar, gerçek kişisel veri (ad, e-posta, konum, tutar) yazılmaz.
- `.devir/denetle.sh` bunu kendiliğinden denetler: kod değişip not güncellenmediyse
  işi bitirmeden seni bir kez geri gönderir. Kaldırma, devre dışı bırakma.
