<div align="center">

<img src="public/icon.svg" width="112" alt="Makara logosu">

# Makara

Windows için ücretsiz video ve fotoğraf düzenleyici.<br>
Hesap istemez, filigran koymaz, dosyaların bilgisayarından çıkmaz.

[![Windows](https://github.com/elcrezoo/makara/actions/workflows/windows.yml/badge.svg)](https://github.com/elcrezoo/makara/actions/workflows/windows.yml)

**[Son sürümü indir](https://github.com/elcrezoo/makara/releases/latest)** · [Neler yapıyor](#neler-yapıyor) · [Geliştirme](docs/gelistirme.md) · [Gizlilik](GIZLILIK.md)

<img src="docs/gorsel/kurgu.jpg" alt="Makara kurgu ekranı: solda geçişler, ortada önizleme, sağda klip ayarları, altta zaman çizgisi">

</div>

## Şablonla başla ya da sıfırdan kur

Bir şablon seç, yazılarını değiştir, fotoğraf ve videolarını ver. Makara süreleri, geçişleri, çerçeveyi ve sesleri yerleştirir; sonrasında her şeyi zaman çizgisinde değiştirebilirsin.

<img src="docs/gorsel/ana.jpg" alt="Ana ekran: hazır video şablonları">

## Neler yapıyor

| | |
| --- | --- |
| **Kurgu** | Bölme, kırpma, sıralama, hız, 5 hız eğrisi, ayar katmanı, tersten oynatma, sessiz yerleri tek dokunuşla kesme, kareyi dondurma, üst katmanlar, karışım modları, kesmeleri müziğin vuruşuna uydurma |
| **Şablon ve çerçeve** | 20 video ve 8 fotoğraf şablonu, 14 hareketli sahne, her ölçüye uyan 17 çerçeve |
| **Geçiş ve efekt** | 89 geçiş, 30 görüntü efekti, filtreler |
| **Renk** | Eğriler, renk tekerlekleri (gölge, orta, açık ton), renk renk ayar, `.cube` LUT dosyası açma |
| **Animasyon** | Giriş, çıkış ve döngü hareketleri; konum, boyut, dönüş ve saydamlık için anahtar kareler, hareket takibi, After Effects animasyonu (Lottie) açma |
| **Yazı** | 22 stil, 18 yazı tipi, harf harf ve kelime kelime canlanan yazılar, kemer yazı, 41 hareketli çıkartma, QR kod |
| **Altyazı** | Konuşmadan otomatik altyazı, Türkçe dahil 8 dil, söylenen kelimeyi vurgulama, SRT dosyası açma |
| **Kesme** | Fotoğrafta arka plan silme, yeşil ve mavi perde, 6 maske, yüz ve plaka gizleme |
| **Ses** | Çok kanallı müzik, 20 ses efekti, dengeleyici, ses kaydı, konuşurken müziği kısma, ses değiştirme |
| **Fotoğraf** | Filtre, renk, efekt, kırpma, ufuk düzeltme, katmanlar ve karışım modları, leke silme, klonlama, arka plan değiştirme, üzerine çizme, yazı, çerçeve, 9 fotoğrafa kadar kolaj |
| **Ekran kaydı ve yayın** | Ekran, pencere, kamera, resim ve yazıdan sahneler; mikrofon ve bilgisayar sesi; YouTube, Twitch ve Kick'e aynı anda canlı yayın, o sırada kayıt; stüdyo modu, sohbet, ekran bildirimleri, web sayfası kaynağı, 4K'ya kadar görüntü |
| **Kayıt** | 4K'ya kadar MP4, GIF, yalnız ses (WAV), JPG, PNG, WebP |

<img src="docs/gorsel/acik.jpg" alt="Açık görünümde çerçeve seçimi">

## Kurulum

1. [Son sürüm](https://github.com/elcrezoo/makara/releases/latest) sayfasından `Makara-Kurulum` dosyasını indir ve çalıştır.
2. Dosya henüz dijital olarak imzalı değil. Windows uyarırsa **Ek bilgi**, sonra **Yine de çalıştır** seç.

Sonraki sürümler uygulamanın içinden iner. Projeler `Belgeler/Makara` klasöründe durur. Kullandığın dosyalar kopyalanmaz; yerlerini değiştirirsen proje onları bulamaz.

Otomatik altyazı ve arka plan silme de bilgisayarında çalışır. Gereken model ilk kullanımda bir kez indirilir.

## Yapay zekâ ile kullanma

Sağ üstteki robot simgesine bas, çıkan ayarı MCP destekleyen bir yapay zekâ uygulamasına ekle. Araç; proje açar, dosya, yazı, efekt, çerçeve, altyazı ve sahne ekler, kareleri görüp düzeltir, videoyu kaydeder. Her adım açık olan uygulamada görünür ve geri alınabilir.

## Kısayollar

| Tuş | İş |
| --- | --- |
| Boşluk | Oynat, duraklat |
| S | Böl |
| K | Anahtar kare ekle, kaldır |
| Delete | Seçileni sil |
| Ctrl+D | Çoğalt |
| Ctrl+Shift+C, Ctrl+Shift+V | Stili kopyala, yapıştır |
| Sol, sağ ok | Bir kare geri, ileri (Shift ile bir saniye) |
| Home, End | Başa, sona git |
| Ctrl+Z, Ctrl+Shift+Z | Geri al, yinele |
| Ctrl+S | Kaydet |

## Belgeler

- [Geliştirme](docs/gelistirme.md): kurulum, testler, kodun düzeni, şablon ve çerçeve ekleme
- [Kendi sahneni yazma](docs/sahne-yazma.md): HTML ile hareketli sahne
- [Microsoft Store hazırlığı](docs/microsoft-store.md)
- [Kayıt ve canlı yayın](docs/yayin.md)
- [Güncelleme ve bildirimler](docs/bildirim.md)
- [Reklam alanı](docs/reklam.md)
- [Gizlilik politikası](GIZLILIK.md)

## Sırada ne var

- Microsoft Store sürümü
- İsteğe bağlı hesap ve projeleri cihazlar arasında eşitleme
- Videoda arka plan silme

## Bilinen sınırlar

- iPhone'un HEVC videoları ve HEIC fotoğrafları, bilgisayar desteklemiyorsa açılmaz.
- Arka plan silme yalnız fotoğraflarda çalışır; videoda yeşil perde kullanılır.
- Kayıt bellekte hazırlanır; çok uzun videolarda bellek yetmeyebilir.

## Katkı ve teşekkür

Hata ve önerilerini [Issues](https://github.com/elcrezoo/makara/issues) sayfasına yazabilirsin.

Geliştirici: [elcrezoo](https://github.com/elcrezoo). Şablon örneklerindeki fotoğraflar kamu malı ya da CC0: kedi (Stefan van der Walt), kahve (Rachel Michetti), roket (SpaceX). Yazı tipleri açık lisanslıdır ([Fontsource](https://fontsource.org)). Hazır geçişlerin 58'i [gl-transitions](https://gl-transitions.com) projesinden (MIT), hareketli çıkartmalar [Noto Animated Emoji](https://googlefonts.github.io/noto-emoji-animation/) koleksiyonundan (Google, CC BY 4.0) gelir; yazarların tam listesi [lisanslar.txt](public/lisanslar.txt) dosyasında. Çerçeve, çizim çıkartma ve ses efektleri bu proje için üretildi.
