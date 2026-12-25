# Geliştirme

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
- `src/engine/frames.ts`: çerçeveler
- `src/engine/player.ts`, `src/engine/exportVideo.ts`: canlı oynatma ve kayıt
- `src/ai/`: konuşma tanıma ve arka plan silme
- `src/templates.ts`: hazır video şablonları
- `src/scene/`: sahne çalışma ortamı ve şablonlar
- `src/agent.ts`, `src/agentTools.ts`: yapay zekâ araçları
- `src/timeline.ts`, `src/keys.ts`, `src/store.ts`: zaman çizgisi, anahtar kareler, belge ve geri alma

`main` dalına giden her güncelleme Windows'ta denenir ve yeni sürüm olarak yayınlanır.

## Şablon ekleme

`src/templates.ts` içindeki listeye bir satır eklemek yeter. `slots` görüntülerin süresini, geçişini ve kamera hareketini, `texts` yazıları ve videonun neresinde duracaklarını (0 baş, 1 son) belirler. `npm test`, kullanılan bütün kimliklerin gerçekten var olduğunu denetler.

## Çerçeve ekleme

`src/engine/frames.ts` içindeki listeye bir çizim işlevi ekle. `S` karenin kısa kenarıdır; bütün ölçüleri ona oranla verirsen her kare oranında düzgün durur.

## Komut satırı

Aynı araçlar komut satırından da çalışır (kaynak koddan):

```sh
npm run build:desktop
node dist-electron/makara.cjs araçlar
MAKARA_APP=node_modules/electron/dist/electron MAKARA_APP_ARGS=. node dist-electron/makara.cjs new_project '{"name":"Tanıtım","aspect":"9:16"}'
```
