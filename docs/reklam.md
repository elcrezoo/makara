# Reklam alanı

Reklam iki yerde, küçük bir kart olarak durur:

- **Ana ekranın altında** (`ana`)
- **Video kaydedilirken ve kayıt bitince** (`kayit`): kullanıcının zaten beklediği an

Açılış ekranında, düzenleme sırasında ve kaydın önünde reklam yoktur. Reklam ses çalmaz, bekletmez, hep "Reklam" yazar. Kapatılınca bir hafta görünmez.

## Reklam ekleme

`reklam/reklamlar.json` dosyasını düzenle. Yeni sürüm yayınlamak gerekmez; uygulama listeyi açılışta okur (repo herkese açık olmalı).

```json
[
  {
    "id": "ornek-2027",
    "yer": ["ana", "kayit"],
    "baslik": "Sponsorun adı",
    "metin": "Tek cümlelik tanıtım.",
    "dugme": "Siteye git",
    "baglanti": "https://ornek.com/?kaynak=makara",
    "gorsel": "ornek.png",
    "baslangic": "2027-01-01",
    "bitis": "2027-01-31"
  }
]
```

- Görsel kare olmalı (en az 104 piksel) ve `reklam/` klasörüne konmalı.
- `gorsel`, `baslangic` ve `bitis` isteğe bağlıdır. Bir yere birden çok reklam düşerse her açılışta biri seçilir.
- Bağlantı `https://` ile başlamalı. Tıklamaları, bağlantıya eklenen `?kaynak=makara` gibi bir etiketle reklam veren sayar; uygulama kimseyi izlemez.

## Reklam nereden bulunur

| Kaynak | Durum |
| --- | --- |
| Doğrudan sponsor | Bu alana uygun. Yazılım, ekipman ve müzik firmalarıyla aylık sabit ücret konuşulabilir. |
| Satış ortaklığı (affiliate) | Bu alana uygun. Program bağlantıyı masaüstü uygulamasında kullanmaya izin vermeli; koşulları oku. |
| Google AdSense | Kullanılamaz. [Kuralları](https://support.google.com/adsense/answer/48182) reklam kodunun yazılım içine konmasını yasaklar. |
| Google AdMob | Android ve iOS uygulamaları içindir. |
| Microsoft'un kendi reklam ağı | [Kapatıldı](https://winaero.com/microsoft-discontinues-ad-monetization-platform-for-uwp-store-apps/amp/). |

Reklam yayına girince Store başvurusunda uygulamanın reklam içerdiğini belirt.
