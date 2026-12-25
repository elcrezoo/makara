# Güncelleme ve bildirimler

## Otomatik güncelleme

`main` dalına giden her kod değişikliği yeni sürüm olur. Kurulu uygulamalar açılışta, 15 dakikada bir ve pencereye dönülünce yeni sürüme bakar, arka planda indirir, bildirim gösterir ve uygulama kapanınca kurar. Repo herkese açık olmalı; gizliyken uygulamalar sürümleri göremez. Microsoft Store sürümünü Store günceller.

## Kullanıcılara bildirim gönderme

1. [Bildirim gönder](https://github.com/elcrezoo/makara/actions/workflows/bildirim.yml) sayfasını aç.
2. **Run workflow** düğmesine bas, başlığı ve metni yaz. Tıklanınca bir site açılsın istiyorsan adresini de yaz, yoksa o kutuyu boş bırak.
3. Yeşil **Run workflow** düğmesine bas.

Açık olan uygulamalar yaklaşık 15 dakika içinde Windows bildirimi gösterir. Kapalı olanlar bir sonraki açılışta gösterir. Bütün duyurular uygulamadaki zil simgesinde durur. Bir duyuruyu geri çekmek için `bildirim/bildirimler.json` dosyasından sil; gösterilmiş bildirim geri alınamaz.

Kullanıcı bildirimleri **Ayarlar, Genel** bölümünden kapatabilir.
