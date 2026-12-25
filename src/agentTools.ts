/** Komut satırı ve MCP üzerinden sunulan araçlar. Yalnızca veri: hem köprü hem uygulama okur. */
type Schema = Record<string, unknown>
export type Tool = { name: string; description: string; input: Schema }

const str = (description: string, extra: Schema = {}) => ({ type: 'string', description, ...extra })
const num = (description: string, extra: Schema = {}) => ({ type: 'number', description, ...extra })
const obj = (properties: Schema, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false })
const list = (items: Schema, description: string) => ({ type: 'array', items, description })
const free = (description: string) => ({ type: 'object', description, additionalProperties: true })

const LOOK = 'look: {filter: none|canli|sicak|soguk|film|soluk|gunbatimi|gece|sinema|pastel|nane|sepya|siyahbeyaz|noir, amount: 0-100, adjust: {exposure, contrast, highlights, shadows, saturation, warmth, tint, fade, sharpen, vignette, grain: -100..100}}'
const FIELDS = `Alanlar öğe türüne göre:
- klip: in, out (kaynaktaki saniye), speed (0.1-8), volume (0-1), fit (blur|contain|cover), zoom (1-3), focusX, focusY (0-1), motion (none|in|out|left|right), transition {kind: none|dissolve|black|white|slide|push|wipe|zoom, duration} (önceki klipten bu klibe geçiş), quarter (0-3 çeyrek dönüş), flipH, ${LOOK}
- katman: klipteki in, out, speed, volume, quarter, flipH, look; ayrıca start, x, y (merkez, 0-1), scale (1 = kareye tam sığar), rotation (derece), opacity (0-1), enter, exit (none|fade|rise|pop|slide)
- ses: start, in, out, volume (0-1), fadeIn, fadeOut (saniye)
- yazı: text, font (Archivo Black|Bebas Neue|Archivo Variable|DM Serif Display|Caveat), size (kısa kenara oran, 0.02-0.5), color (#rrggbb), style (plain|shadow|box|outline), x, y (merkez, 0-1), start, end, enter (none|fade|rise|pop|slide|type|words), exit (none|fade|rise|pop|slide)`

export const TOOLS: Tool[] = [
  { name: 'get_project', description: 'Açık projeyi özetler: kare oranı, süre, tüm klip, katman, yazı, ses ve sahneler; kimlikleri ve zaman çizgisindeki yerleriyle. İşe bununla başla.', input: obj({}) },
  { name: 'list_projects', description: 'Bilgisayardaki projeleri listeler.', input: obj({}) },
  { name: 'new_project', description: 'Yeni bir video projesi oluşturur ve açar.', input: obj({ name: str('Proje adı'), aspect: str('Kare oranı', { enum: ['9:16', '4:5', '1:1', '16:9'] }) }, ['name']) },
  { name: 'open_project', description: 'Adı verilen projeyi açar.', input: obj({ name: str('list_projects çıktısındaki ad') }, ['name']) },
  { name: 'set_aspect', description: 'Videonun kare oranını değiştirir.', input: obj({ aspect: str('Kare oranı', { enum: ['9:16', '4:5', '1:1', '16:9'] }) }, ['aspect']) },
  { name: 'add_media', description: 'Bilgisayardaki video, fotoğraf veya ses dosyalarını projeye ekler. main: art arda klip. overlay: görüntünün üstüne katman. library: yalnızca projeye alır (sahne değişkenlerinde fotoğraf olarak kullanmak için). Ses dosyaları her zaman ses kanalına girer.', input: obj({ paths: list(str('Tam dosya yolu'), 'Dosyalar'), to: str('Nereye', { enum: ['main', 'overlay', 'library'], default: 'main' }), start: num('Katman veya ses için başlangıç, saniye') }, ['paths']) },
  { name: 'add_text', description: `Yazı ekler. ${FIELDS.split('\n').at(-1)}`, input: obj({ text: str('Yazı'), start: num('Başlangıç, saniye'), end: num('Bitiş, saniye'), options: free('Diğer yazı alanları') }, ['text', 'start', 'end']) },
  { name: 'add_captions', description: 'SRT veya VTT metnini zamanlı altyazı olarak ekler.', input: obj({ srt: str('SRT veya VTT içeriği') }, ['srt']) },
  { name: 'update_item', description: `Klip, katman, ses veya yazının alanlarını değiştirir. ${FIELDS}`, input: obj({ id: str('Öğe kimliği'), changes: free('Değişecek alanlar') }, ['id', 'changes']) },
  { name: 'move_clip', description: 'Ana sıradaki klibi başka bir sıraya taşır.', input: obj({ id: str('Klip kimliği'), index: num('Yeni sıra, 0 en baş') }, ['id', 'index']) },
  { name: 'split_item', description: 'Klip, katman veya sesi verilen zamanda ikiye böler.', input: obj({ id: str('Öğe kimliği'), time: num('Zaman çizgisinde saniye') }, ['id', 'time']) },
  { name: 'remove_item', description: 'Klip, katman, ses veya yazıyı siler.', input: obj({ id: str('Öğe kimliği') }, ['id']) },
  { name: 'list_templates', description: 'Hazır hareketli sahne şablonlarını ve doldurulacak değişkenlerini listeler.', input: obj({}) },
  {
    name: 'add_scene',
    description: `Hareketli sahne ekler: ya hazır şablon (template) ya da kendi yazdığın HTML (html).
Kendi HTML'in kare kare çizilir; saat uygulamadan gelir, sonuç her seferinde aynıdır. Kurallar:
- Boyutlarda vmin kullan ki her kare oranında çalışsın. Zemin verilmezse saydam kalır (overlay için).
- CSS animasyonları ve Web Animations olduğu gibi çalışır.
- Kareye bağlı hareket: makara.onFrame(({frame, time, progress}) => {...}); yardımcılar makara.interpolate(x, [a,b], [c,d], 'linear'|'in'|'out'|'inOut'), makara.spring(saniye, {stiffness, damping}); makara.fps, duration, width, height.
- data-start ve data-duration taşıyan öğeler yalnızca o aralıkta görünür. window.__timelines içine konan duraklatılmış GSAP çizelgeleri de yürütülür.
- Değişken tanımı: <html data-composition-variables='[{"id":"baslik","type":"text|lines|number|color|image","label":"Başlık","default":"..."}]'>; içerikte data-var="baslik", CSS'te var(--baslik), betikte makara.vars.baslik.
- Yazı tipleri: Archivo Variable, Archivo Black, Bebas Neue, DM Serif Display, Caveat.
Ekledikten sonra preview_frames ile birkaç kareye bak.`,
    input: obj({ name: str('Sahnenin adı'), template: str('list_templates içindeki kimlik'), html: str('Kendi sahnen'), vars: free('Değişken değerleri; image türünde bir fotoğrafın media kimliği'), duration: num('Süre, saniye (en çok 60)'), to: str('main: sıradaki klip, overlay: görüntünün üstünde', { enum: ['main', 'overlay'] }), start: num('overlay için başlangıç, saniye') }),
  },
  { name: 'update_scene', description: 'Var olan sahnenin adını, HTML içeriğini, değişkenlerini veya süresini değiştirir. vars verilen anahtarları birleştirir.', input: obj({ id: str('Sahne kimliği'), name: str('Yeni ad'), html: str('Yeni içerik'), vars: free('Değişen değişkenler'), duration: num('Süre, saniye') }, ['id']) },
  { name: 'get_scene', description: 'Bir sahnenin HTML içeriğini ve değişkenlerini verir.', input: obj({ id: str('Sahne kimliği') }, ['id']) },
  { name: 'preview_frames', description: 'Videonun verilen anlardaki karelerini görüntü olarak döndürür. Her değişiklikten sonra sonucu bununla gözden geçir.', input: obj({ times: list({ type: 'number' }, 'Saniyeler, en çok 12') }, ['times']) },
  { name: 'export_video', description: 'Videoyu MP4 olarak kaydeder. Bitene kadar bekler.', input: obj({ path: str('Kaydedilecek tam yol, .mp4'), resolution: num('Kısa kenar', { enum: [720, 1080], default: 1080 }), fps: num('Kare hızı', { enum: [30, 60], default: 30 }) }, ['path']) },
  { name: 'undo', description: 'Son değişikliği geri alır.', input: obj({}) },
  { name: 'show_app', description: 'Uygulama penceresini kullanıcıya gösterir.', input: obj({}) },
]
