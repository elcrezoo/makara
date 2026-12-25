import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny'

export type Media = {
  id: string
  name: string
  kind: 'video' | 'image' | 'audio'
  file: Blob
  url: string
  width: number
  height: number
  duration: number
  hasAudio: boolean
  /** Fotoğrafın tam çözünürlüğü ve arayüzde kullanılan küçük kopyası. */
  bitmap?: ImageBitmap
  preview?: ImageBitmap
  /** Zaman çizgisi için eşit aralıklı kareler. */
  strip: string[]
}

export const openInput = (file: Blob) => new Input({ source: new BlobSource(file), formats: ALL_FORMATS })

const PREVIEW = 2048

async function loadImage(id: string, name: string, file: Blob): Promise<Media> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error(`${name} açılamadı. Tarayıcı bu fotoğraf biçimini okuyamıyor; JPG, PNG veya WebP olarak kaydedip yeniden dene.`)
  }
  const scaled = (max: number) => {
    const s = max / Math.max(bitmap.width, bitmap.height)
    return s >= 1 ? bitmap : createImageBitmap(bitmap, {
      resizeWidth: Math.max(1, Math.round(bitmap.width * s)), resizeHeight: Math.max(1, Math.round(bitmap.height * s)), resizeQuality: 'high',
    })
  }
  const preview = await scaled(PREVIEW)
  const small = await scaled(120)
  const c = document.createElement('canvas')
  c.width = small.width
  c.height = small.height
  c.getContext('2d')!.drawImage(small, 0, 0)
  return {
    id, name, kind: 'image', file, url: '', width: bitmap.width, height: bitmap.height, duration: 0, hasAudio: false,
    bitmap, preview, strip: [c.toDataURL('image/jpeg', 0.7)],
  }
}

export async function loadMedia(id: string, name: string, file: Blob): Promise<Media> {
  if (file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i.test(name)) return loadImage(id, name, file)
  const input = openInput(file)
  try {
    let video, audio, duration
    try {
      video = await input.getPrimaryVideoTrack()
      audio = await input.getPrimaryAudioTrack()
      duration = await input.computeDuration()
    } catch {
      throw new Error(`${name} açılamadı. Dosya bozuk veya desteklenmeyen bir biçimde; MP4, MOV, WebM, MP3 ya da WAV dene.`)
    }
    if (!video && !audio) throw new Error(`${name} içinde video veya ses yok.`)
    const base = { id, name, file, url: '', duration, hasAudio: !!audio, strip: [] as string[] }
    if (!video) {
      if (!(await audio!.canDecode())) throw new Error(`${name} açılamadı. Tarayıcı bu ses biçimini çözemiyor; MP3 olarak kaydedip yeniden dene.`)
      return { ...base, url: URL.createObjectURL(file), kind: 'audio', width: 0, height: 0 }
    }
    if (!(await video.canDecode())) {
      const codec = ((await video.getCodec()) ?? 'bilinmeyen').toUpperCase()
      throw new Error(`${name} açılamadı. Tarayıcı ${codec} videoyu çözemiyor; H.264 MP4 olarak kaydedip yeniden dene.`)
    }
    const width = await video.getDisplayWidth()
    const height = await video.getDisplayHeight()
    const n = Math.min(24, Math.max(3, Math.ceil(duration)))
    const sink = new CanvasSink(video, { height: 96, poolSize: 1 })
    const first = await video.getFirstTimestamp()
    const times = Array.from({ length: n }, (_, i) => first + ((i + 0.5) * (duration - first)) / n)
    for await (const f of sink.canvasesAtTimestamps(times)) {
      if (f) base.strip.push((f.canvas as HTMLCanvasElement).toDataURL('image/jpeg', 0.6))
    }
    return { ...base, url: URL.createObjectURL(file), kind: 'video', width, height }
  } finally {
    input.dispose()
  }
}
