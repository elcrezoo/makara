import { ALL_FORMATS, BlobSource, CanvasSink, Input, UrlSource } from 'mediabunny'

export type Media = {
  id: string
  name: string
  kind: 'video' | 'image' | 'audio'
  /** Tarayıcıda dosyanın kendisi, masaüstünde yolu bulunur. */
  file: Blob | null
  path?: string
  url: string
  /** Saydam alanı olan sahne videosu. */
  alpha?: boolean
  /** Sahneden üretildiyse, hangi içerikten üretildiği. */
  sceneKey?: string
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

export const openInput = (m: Pick<Media, 'file' | 'url'>) =>
  new Input({ source: m.file ? new BlobSource(m.file) : new UrlSource(m.url), formats: ALL_FORMATS })

/** Yüklenecek dosya: tarayıcıda Blob, masaüstünde yerel adres. */
export type Origin = { file: Blob } | { url: string; path: string }

const PREVIEW = 2048

async function loadImage(id: string, name: string, file: Blob, path?: string): Promise<Media> {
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
    id, name, kind: 'image', file: path ? null : file, path, url: '', width: bitmap.width, height: bitmap.height, duration: 0, hasAudio: false,
    bitmap, preview, strip: [c.toDataURL('image/jpeg', 0.7)],
  }
}

export async function loadMedia(id: string, name: string, from: Origin): Promise<Media> {
  const file = 'file' in from ? from.file : null
  const path = 'path' in from ? from.path : undefined
  if (file?.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i.test(name)) {
    const m = await loadImage(id, name, file ?? (await (await fetch((from as { url: string }).url)).blob()), path)
    return 'url' in from ? { ...m, url: from.url } : m
  }
  const url = 'url' in from ? from.url : URL.createObjectURL(from.file)
  const input = openInput({ file, url })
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
    const base = { id, name, file, path, url, duration, hasAudio: !!audio, strip: [] as string[] }
    if (!video) {
      if (!(await audio!.canDecode())) throw new Error(`${name} açılamadı. Tarayıcı bu ses biçimini çözemiyor; MP3 olarak kaydedip yeniden dene.`)
      return { ...base, kind: 'audio', width: 0, height: 0 }
    }
    if (!(await video.canDecode())) {
      const codec = ((await video.getCodec()) ?? 'bilinmeyen').toUpperCase()
      throw new Error(`${name} açılamadı. Tarayıcı ${codec} videoyu çözemiyor; H.264 MP4 olarak kaydedip yeniden dene.`)
    }
    const alpha = await video.canBeTransparent()
    const width = await video.getDisplayWidth()
    const height = await video.getDisplayHeight()
    const n = Math.min(24, Math.max(3, Math.ceil(duration)))
    const sink = new CanvasSink(video, { height: 96, poolSize: 1, alpha })
    const first = await video.getFirstTimestamp()
    const times = Array.from({ length: n }, (_, i) => first + ((i + 0.5) * (duration - first)) / n)
    for await (const f of sink.canvasesAtTimestamps(times)) {
      if (f) base.strip.push((f.canvas as HTMLCanvasElement).toDataURL('image/jpeg', 0.6))
    }
    return { ...base, kind: 'video', width, height, alpha }
  } finally {
    input.dispose()
  }
}
