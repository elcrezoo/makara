<p><img src="public/icon.svg" width="96" alt="Makara logosu"></p>

# Makara

Windows için ücretsiz video ve fotoğraf düzenleyici. Zaman çizgisinde keser, birleştirir, geçiş, efekt, yazı ve ses eklersin; hazır hareketli sahnelerle başlık ve tanıtım yaparsın. Dosyaların bilgisayarından çıkmaz.

## Kurulum

[Son sürüm](../../releases/latest) sayfasından `Makara-Kurulum` dosyasını indirip çalıştır. Sonraki sürümler uygulamanın içinden iner. Dosya henüz dijital olarak imzalı değil, bu yüzden Windows ilk kurulumda uyarabilir: **Ek bilgi**, sonra **Yine de çalıştır**.

Projeler `Belgeler/Makara` klasöründe durur. Video ve fotoğraflar kopyalanmaz; yerlerini değiştirirsen proje onları bulamaz.

## Neler yapıyor

- **Kurgu:** bölme, kırpma, sıralama, hız, yatay çevirme, kareyi dondurma, üst katmanlar, karışım modları, müziğin vuruşuna göre kesme
- **Geçiş ve efekt:** 31 geçiş, 30 görüntü efekti, hazır filtreler ve renk ayarları
- **Animasyon:** giriş, çıkış ve döngü animasyonları, konum, boyut, dönüş ve saydamlık için anahtar kareler
- **Yazı:** 22 hazır stil, 18 yazı tipi, harf harf ve kelime kelime canlanan yazılar, çıkartmalar
- **Altyazı:** konuşmadan otomatik altyazı, SRT dosyası açma
- **Kesme:** fotoğrafta arka planı silme, yeşil ve mavi perde, 6 maske
- **Ses:** müzik kanalları, 20 ses efekti, ses kaydı, ses değiştirme
- **Sahneler:** 14 hareketli şablon; formdan ya da HTML ile değiştirilir
- **Fotoğraf:** filtre, renk, efekt, kırpma, ufuk düzeltme, yazı
- **Kayıt:** MP4, GIF, yalnız ses (WAV), JPG, PNG, WebP

Otomatik altyazı ve arka plan silme bilgisayarında çalışır. Gereken model ilk kullanımda bir kez indirilir.

## Yapay zekâ ile kullanma

Sağ üstteki robot simgesine bas, çıkan ayarı MCP destekleyen bir yapay zekâ uygulamasına ekle. Araç; proje açar, dosya, yazı, efekt, altyazı ve sahne ekler, kareleri görüp düzeltir, videoyu kaydeder. Her adım açık olan uygulamada görünür ve geri alınabilir.

Aynı araçlar komut satırından da çalışır (kaynak koddan):

```sh
npm run build:desktop
node dist-electron/makara.cjs araçlar
MAKARA_APP=node_modules/electron/dist/electron MAKARA_APP_ARGS=. node dist-electron/makara.cjs new_project '{"name":"Tanıtım","aspect":"9:16"}'
```

## Kendi sahneni yazma

Sahne, tek bir HTML sayfasıdır. Saati uygulama yürütür ve sayfayı kare kare çizer, bu yüzden sonuç her bilgisayarda aynıdır.

```html
<html data-composition-variables='[{"id":"yazi","type":"text","label":"Yazı","default":"Merhaba"}]'>
<body>
  <h1 data-var="yazi"></h1>
  <script>
    const h = document.querySelector('h1')
    makara.onFrame(({ frame, time, progress }) => {
      h.style.opacity = makara.interpolate(frame, [0, 15], [0, 1])
      h.style.transform = `scale(${makara.spring(time)})`
    })
  </script>
</body>
</html>
```

- CSS animasyonları ve `data-start`, `data-duration` ile zamanlanan öğeler de çalışır.
- Değişken türleri: `text`, `lines`, `number`, `color`, `image`.
- Zemin vermezsen sahne saydam olur ve videonun üstüne konabilir.
- Boyutları `vmin` ile ver ki her kare oranında düzgün dursun.

## Kısayollar

| Tuş | İş |
| --- | --- |
| Boşluk | Oynat, duraklat |
| S | Böl |
| K | Anahtar kare ekle, kaldır |
| Delete | Seçileni sil |
| Ctrl+D | Çoğalt |
| Sol, sağ ok | Bir kare geri, ileri (Shift ile bir saniye) |
| Home, End | Başa, sona git |
| Ctrl+Z, Ctrl+Shift+Z | Geri al, yinele |
| Ctrl+S | Kaydet |

## Geliştirme

Node.js 22 gerekir.

```sh
npm install
npm run desktop        # masaüstü uygulamasını açar
npm run dev            # tarayıcı sürümü (sahneler ve MCP yok)
npm run dist           # Windows'ta kurulum dosyası üretir
npm run store          # Windows'ta Microsoft Store paketi üretir
npm test               # hesaplamalar
npm run test:desktop   # masaüstü uygulamasını baştan sona dener
npm run build && npm run test:e2e   # tarayıcı sürümü (Chrome ve ffmpeg gerekir)
```

- `electron/`: masaüstü kabuğu, sahne çizimi, güncelleme, komut satırı ve MCP köprüsü
- `src/engine/compose.ts`: bir kareyi çizer; önizleme ve kayıt aynı kodu kullanır
- `src/engine/fx.ts`, `src/engine/glsl.ts`: geçişler, efektler, perde ve maske
- `src/engine/player.ts`, `src/engine/exportVideo.ts`: canlı oynatma ve kayıt
- `src/ai/`: konuşma tanıma ve arka plan silme
- `src/scene/`: sahne çalışma ortamı ve şablonlar
- `src/agent.ts`, `src/agentTools.ts`: yapay zekâ araçları
- `src/timeline.ts`, `src/keys.ts`, `src/store.ts`: zaman çizgisi, anahtar kareler, belge ve geri alma

`main` dalına giden her güncelleme Windows'ta denenir ve yeni sürüm olarak yayınlanır.

## Bilinen sınırlar

- iPhone'un HEVC videoları ve HEIC fotoğrafları, bilgisayar desteklemiyorsa açılmaz.
- Arka plan silme yalnız fotoğraflarda çalışır; videoda yeşil perde kullanılır.
- Kayıt bellekte hazırlanır; çok uzun videolarda bellek yetmeyebilir.

[Gizlilik](GIZLILIK.md) · [Microsoft Store hazırlığı](docs/microsoft-store.md)
