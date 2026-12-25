# Heimer Edit

Tarayıcıda çalışan video ve fotoğraf düzenleme uygulaması. Bütün işlem cihazda yapılır, dosyalar hiçbir sunucuya gönderilmez.

## Neler yapıyor

**Fotoğraf:** 13 filtre, 11 renk ve ışık ayarı, serbest veya sabit oranlı kırpma, ufuk düzeltme, döndürme, çevirme, yazı ekleme. JPG, PNG ve WebP olarak kaydeder.

**Video:** Birden çok video ve fotoğrafı birleştirme, bölme, uçlardan kırpma, sürükleyerek sıralama, 0,25x ile 4x arası hız, klip başına filtre ve renk, zamanlı yazılar, müzik. 9:16, 4:5, 1:1 ve 16:9 karelerde, 720p veya 1080p MP4 olarak kaydeder.

Geri alma ve yineleme iki bölümde de çalışır. Çalışma cihazda otomatik saklanır, sonraki açılışta kaldığı yerden devam edilebilir.

## Çalıştırma

Node.js 22 veya üstü gerekir.

```sh
npm install
npm run dev
```

Terminalde yazan adresi güncel Chrome veya Edge ile aç. Yayına almak için `npm run build` komutunun oluşturduğu `dist` klasörünü herhangi bir statik sunucuya koymak yeterli.

## Kısayollar

| Tuş | İş |
| --- | --- |
| Boşluk | Oynat, duraklat |
| S | Klibi böl |
| Delete | Seçileni sil |
| Sol, sağ ok | Bir kare ileri, geri (Shift ile bir saniye) |
| Ctrl+Z, Ctrl+Shift+Z | Geri al, yinele |

## Kod düzeni

- `src/engine/renderer.ts`: renk, kırpma ve döndürme (WebGL2). Önizleme ile kayıt aynı kodu kullanır.
- `src/engine/player.ts`: zaman çizgisini canlı oynatır.
- `src/engine/exportVideo.ts`: videoyu kare kare çizip MP4 olarak yazar.
- `src/timeline.ts`: bölme, kırpma ve sıralama hesapları.
- `src/store.ts`: belge, geri alma geçmişi ve otomatik kayıt.
- `src/ui`: arayüz.

## Test

```sh
npm test                           # hesaplamalar
npm run build && npm run test:e2e  # gerçek Chrome'da baştan sona (ffmpeg gerekir)
```

## Bilinen sınırlar

- iPhone'un HEVC videoları ve HEIC fotoğrafları, bilgisayar bu biçimleri desteklemiyorsa açılmaz.
- Video kaydı bellekte hazırlanır, bu yüzden çok uzun videolarda bilgisayarın belleği yetmeyebilir.
- Klipler arası geçiş efekti henüz yok.
