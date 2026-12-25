import { toRgba } from '../engine/scenes'
import { useStudio, type Source } from './state'

type Capture = { ref: string; video?: HTMLVideoElement; image?: ImageBitmap; page?: CanvasRenderingContext2D; stream?: MediaStream; dead?: boolean }

const problem = (id: string, text?: string) => useStudio.setState((s) => {
  const { [id]: _, ...rest } = s.problems
  return { problems: text ? { ...rest, [id]: text } : rest }
})
const keyOf = (s: Pick<Source, 'kind' | 'ref' | 'page'>) => `${s.kind}|${s.ref}${s.kind === 'web' ? `|${s.page.w}|${s.page.h}|${s.page.css}` : ''}`
const LIVE = new Set<Source['kind']>(['screen', 'window', 'camera', 'image', 'web'])
/** Web sayfalarının kareleri buraya gelir. */
const pages = new Map<string, Capture>()
window.desktop?.onWebFrame((id, w, h, data) => {
  const c = pages.get(id)
  if (!c) return
  if (!c.page || c.page.canvas.width !== w || c.page.canvas.height !== h) {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    c.page = canvas.getContext('2d')!
  }
  const pixels = c.page.createImageData(w, h)
  toRgba(data, pixels.data)
  c.page.putImageData(pixels, 0, 0)
})
const ERROR: Partial<Record<Source['kind'], string>> = {
  screen: 'Ekran alınamadı.', window: 'Pencere bulunamadı. Açık olduğuna bak, sonra yeniden seç.', camera: 'Kamera açılamadı. Başka bir uygulama kullanıyor olabilir.', image: 'Resim dosyası bulunamadı.', web: 'Sayfa açılamadı. Adresi ve internetini kontrol et.',
}

/** Sahnelerdeki ekran, pencere, kamera ve resimler. Aynı kaynak birden çok sahnede olsa da bir kez açılır. */
export class Captures {
  private open = new Map<string, Capture>()

  sync(sources: Source[], fps: number) {
    const want = new Map(sources.filter((s) => LIVE.has(s.kind)).map((s) => [keyOf(s), s]))
    for (const [k, c] of this.open) if (!want.has(k)) {
      this.open.delete(k)
      this.release(c)
      problem(k)
    }
    for (const [k, s] of want) if (!this.open.has(k)) {
      const c: Capture = { ref: s.ref }
      this.open.set(k, c)
      problem(k)
      void this.start(s, c, fps).catch(() => { c.dead = true }).then(() => {
        if (this.open.get(k) !== c) this.release(c)
        else if (c.dead) problem(k, ERROR[s.kind])
      })
    }
  }

  private async start(s: Source, c: Capture, fps: number) {
    if (s.kind === 'image') {
      const f = await window.desktop!.register(s.ref)
      if (!f) throw new Error('yok')
      c.image = await createImageBitmap(await (await fetch(f.url)).blob())
      return
    }
    if (s.kind === 'web') {
      pages.set(keyOf(s), c)
      return window.desktop!.webOpen(keyOf(s), s.ref, s.page.w, s.page.h, s.page.css)
    }
    let id = s.ref
    if (s.kind === 'window') {
      // Pencerelerin kimliği her açılışta değişir; adı aynı olan bulunur.
      const list = (await window.desktop!.captureList()).filter((x) => x.kind === 'window')
      id = (list.find((x) => x.id === s.ref) ?? list.find((x) => x.name === s.name))?.id ?? ''
      if (!id) throw new Error('yok')
    }
    c.stream = await navigator.mediaDevices.getUserMedia(s.kind === 'camera'
      ? { video: { ...(id ? { deviceId: { exact: id } } : {}), width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: fps } } }
      : { audio: false, video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: id, maxFrameRate: fps, maxWidth: 3840, maxHeight: 2160 } } } as unknown as MediaStreamConstraints)
    c.stream.getVideoTracks()[0].onended = () => {
      c.dead = true
      if (this.open.get(keyOf(s)) === c) problem(keyOf(s), ERROR[s.kind])
    }
    const v = document.createElement('video')
    v.muted = true
    v.playsInline = true
    v.srcObject = c.stream
    c.video = v
    await v.play()
  }

  private release(c: Capture) {
    c.stream?.getTracks().forEach((t) => t.stop())
    c.image?.close()
    for (const [k, p] of pages) if (p === c) {
      pages.delete(k)
      void window.desktop!.webClose(k)
    }
    if (c.video) c.video.srcObject = null
  }

  /** Çizilecek görüntü ve boyutu; henüz hazır değilse null. */
  get(s: Source): { source: HTMLVideoElement | ImageBitmap | HTMLCanvasElement; width: number; height: number } | null {
    const c = this.open.get(keyOf(s))
    if (!c || c.dead) return null
    if (c.image) return { source: c.image, width: c.image.width, height: c.image.height }
    if (c.page) return { source: c.page.canvas, width: c.page.canvas.width, height: c.page.canvas.height }
    const v = c.video
    return v && v.readyState >= 2 && v.videoWidth ? { source: v, width: v.videoWidth, height: v.videoHeight } : null
  }

  /** Bozulan kaynağı yeniden açmayı dener. */
  retry(s: Source) {
    const c = this.open.get(keyOf(s))
    if (!c) return
    this.open.delete(keyOf(s))
    this.release(c)
  }

  close() {
    for (const c of this.open.values()) this.release(c)
    this.open.clear()
  }
}
export const problemOf = (problems: Record<string, string>, s: Source) => problems[keyOf(s)]
