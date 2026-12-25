# Heimer Edit

Windows için video ve fotoğraf düzenleme uygulaması. CapCut gibi zaman çizgisiyle düzenlenir, HyperFrames ve Remotion gibi kodla hareketli sahne üretir, yapay zekâ araçları tarafından da kullanılabilir. Bütün işlem bilgisayarda yapılır, dosyalar hiçbir sunucuya gönderilmez.

## Kurulum

[Releases](../../releases/latest) sayfasından `Heimer-Edit-Kurulum` dosyasını indirip çalıştır. Dosya henüz dijital olarak imzalı değil, bu yüzden Windows ilk açılışta uyarabilir: **Ek bilgi**, sonra **Yine de çalıştır**.

Projeler `Belgeler/Heimer Edit` klasöründe durur. Kullandığın video ve fotoğraflar kopyalanmaz; yerlerini değiştirirsen proje onları bulamaz.

## Neler yapıyor

**Video:** klip birleştirme, bölme, kırpma, sıralama, hız, 7 geçiş, kamera hareketi, görüntü üstüne katman, giriş ve çıkış animasyonları, zamanlı yazılar, SRT altyazı, birden çok ses kanalı, filtre ve renk. 9:16, 4:5, 1:1 ve 16:9 karelerde 1080p'ye kadar MP4.

**Sahneler:** 8 hazır hareketli şablon (başlık, isim bandı, ürün kartı, maddeler, sayaç, grafik, alıntı, kapanış). Metin, renk ve fotoğrafları formdan değişir. İstersen kendi sahneni HTML ile yazarsın.

**Fotoğraf:** filtre, renk, kırpma, ufuk düzeltme, döndürme, yazı. JPG, PNG, WebP.

## Yapay zekâ ile kullanma

Uygulamada sağ üstteki robot simgesine bas, çıkan ayarı MCP destekleyen bir yapay zekâ uygulamasına ekle. Araç; proje açar, dosya, yazı, altyazı ve sahne ekler, kareleri görüp düzeltir, videoyu kaydeder. Yaptığı her adım açık olan uygulamada görünür ve geri alınabilir.

Aynı araçlar komut satırından da çalışır (kaynak koddan):

```sh
npm run build:desktop
node dist-electron/heimer.cjs araçlar
HEIMER_APP=node_modules/electron/dist/electron HEIMER_APP_ARGS=. node dist-electron/heimer.cjs new_project '{"name":"Tanıtım","aspect":"9:16"}'
```

## Kendi sahneni yazma

Sahne, tek bir HTML sayfasıdır. Saati uygulama yürütür ve sayfayı kare kare çizer, bu yüzden sonuç her bilgisayarda aynıdır.

```html
<html data-composition-variables='[{"id":"yazi","type":"text","label":"Yazı","default":"Merhaba"}]'>
<body>
  <h1 data-var="yazi"></h1>
  <script>
    const h = document.querySelector('h1')
    heimer.onFrame(({ frame, time, progress }) => {
      h.style.opacity = heimer.interpolate(frame, [0, 15], [0, 1])
      h.style.transform = `scale(${heimer.spring(time)})`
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
| Delete | Seçileni sil |
| Sol, sağ ok | Bir kare geri, ileri (Shift ile bir saniye) |
| Ctrl+Z, Ctrl+Shift+Z | Geri al, yinele |

## Geliştirme

Node.js 22 gerekir.

```sh
npm install
npm run desktop        # masaüstü uygulamasını açar
npm run dev            # tarayıcı sürümü (sahneler ve MCP yok)
npm run dist           # Windows'ta kurulum dosyası üretir
npm test               # hesaplamalar
npm run test:desktop   # masaüstü uygulamasını baştan sona dener
npm run build && npm run test:e2e   # tarayıcı sürümü (Chrome ve ffmpeg gerekir)
```

- `electron/`: masaüstü kabuğu, sahne çizimi, komut satırı ve MCP köprüsü
- `src/engine/compose.ts`: bir kareyi çizer; önizleme ve kayıt aynı kodu kullanır
- `src/engine/player.ts`, `src/engine/exportVideo.ts`: canlı oynatma ve MP4 kaydı
- `src/scene/`: sahne çalışma ortamı ve şablonlar
- `src/agent.ts`, `src/agentTools.ts`: yapay zekâ araçları
- `src/timeline.ts`, `src/store.ts`: zaman çizgisi hesapları, belge ve geri alma

## Bilinen sınırlar

- iPhone'un HEVC videoları ve HEIC fotoğrafları, bilgisayar desteklemiyorsa açılmaz.
- Kayıt bellekte hazırlanır; çok uzun videolarda bellek yetmeyebilir.
- Yazı ve katmanlarda serbest anahtar kare (keyframe) henüz yok.
