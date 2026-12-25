import {
  AudioBufferSink, AudioBufferSource, BufferTarget, CanvasSink, CanvasSource, Mp4OutputFormat, Output,
  canEncodeAudio, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, type Input,
} from 'mediabunny'
import { ASPECT_SIZE, type Clip, type Overlay, type VideoDoc } from '../model'
import { DUCK_RATE, clipsAt, duckCurve, itemLength, localTime, place, sounds, videoLength } from '../timeline'
import { drawFrame, overlaysAt, type Frame } from './compose'
import { PEAKS, peaksOf } from './listen'
import { openInput, type Media } from './media'
import { Renderer, renderer } from './renderer'
import { wav } from './sounds'
import { loadFonts } from './text'
import { voice } from './voices'

export type VideoExportOptions = {
  /** Kısa kenar, piksel. */
  short: number
  fps: number
  /** Dosya boyutuna karşı görüntü kalitesi: 1 normal. */
  quality: number
  signal: AbortSignal
  onProgress: (ratio: number) => void
}

const RATE = 48000

export function videoExportSize(doc: Pick<VideoDoc, 'aspect'>, short: number): [number, number] {
  const [w, h] = ASPECT_SIZE[doc.aspect]
  const s = short / Math.min(w, h)
  return [Math.round((w * s) / 2) * 2, Math.round((h * s) / 2) * 2]
}

/** Bir dosyanın verilen bölümünü çözüp tek parça ses olarak döndürür. */
async function decodeRange(ctx: OfflineAudioContext, m: Media, from: number, to: number, signal: AbortSignal) {
  const input = openInput(m)
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track || !(await track.canDecode())) return null
    let out: AudioBuffer | null = null
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(from, to)) {
      signal.throwIfAborted()
      out ??= ctx.createBuffer(Math.min(2, buffer.numberOfChannels), Math.ceil((to - from) * buffer.sampleRate) + 1, buffer.sampleRate)
      const at = Math.round((timestamp - from) * buffer.sampleRate)
      const skip = Math.max(0, -at)
      const offset = Math.max(0, at)
      const n = Math.min(buffer.length - skip, out.length - offset)
      if (n <= 0) continue
      for (let ch = 0; ch < out.numberOfChannels; ch++) {
        out.copyToChannel(buffer.getChannelData(ch).subarray(skip, skip + n), ch, offset)
      }
    }
    return out
  } finally {
    input.dispose()
  }
}

export async function mixAudio(doc: VideoDoc, media: Record<string, Media>, total: number, signal: AbortSignal): Promise<AudioBuffer | null> {
  const list = sounds(doc).filter((s) => s.volume > 0 && media[s.mediaId]?.hasAudio)
  if (!list.length) return null
  const ctx = new OfflineAudioContext(2, Math.ceil(total * RATE), RATE)
  let others: Float32Array | null = null
  if (list.some((s) => s.duck)) {
    const peaks = new Map<string, Float32Array>()
    for (const s of list) if (!s.duck) peaks.set(s.mediaId, await peaksOf(media[s.mediaId]))
    others = duckCurve(list, (id) => peaks.get(id), PEAKS, total)
  }
  for (const s of list) {
    const length = s.end - s.start
    const to = Math.min(s.out, s.in + length * s.speed, media[s.mediaId].duration)
    const buffer = await decodeRange(ctx, media[s.mediaId], s.in, to, signal)
    if (!buffer) continue
    const node = ctx.createBufferSource()
    node.buffer = buffer
    node.playbackRate.value = s.speed
    const gain = ctx.createGain()
    const g = gain.gain
    const up = Math.min(s.fadeIn, length)
    const down = Math.min(s.fadeOut, length - up)
    g.setValueAtTime(up ? 0 : s.volume, s.start)
    if (up) g.linearRampToValueAtTime(s.volume, s.start + up)
    if (down) {
      g.setValueAtTime(s.volume, s.end - down)
      g.linearRampToValueAtTime(0, s.end)
    }
    const fx = voice(ctx, s.voice, s.eq)
    if (fx) {
      node.connect(fx.input)
      fx.output.connect(gain)
    } else node.connect(gain)
    if (others && s.duck) {
      const low = ctx.createGain()
      const curve = others.slice(Math.floor(s.start * DUCK_RATE), Math.ceil(s.end * DUCK_RATE) + 1).map((v) => 1 - s.duck * v)
      if (curve.length > 1) low.gain.setValueCurveAtTime(curve, s.start, length)
      gain.connect(low).connect(ctx.destination)
    } else gain.connect(ctx.destination)
    node.start(s.start, 0, to - s.in)
  }
  return ctx.startRendering()
}

type Item = { item: Clip | Overlay; start: number; end: number }
const visuals = (doc: VideoDoc): Item[] => [
  ...place(doc.clips).map((p) => ({ item: p.clip, start: p.start, end: p.end })),
  ...doc.overlays.map((o) => ({ item: o, start: o.start, end: o.start + itemLength(o) })),
]

/** Bir öğenin karelerini, videonun kareleriyle aynı sırada tek geçişte çözer. */
async function reader(m: Media, { item, start }: Item, from: number, to: number, fps: number) {
  const input: Input = openInput(m)
  const track = (await input.getPrimaryVideoTrack())!
  const first = await track.getFirstTimestamp()
  const times = Array.from({ length: to - from }, (_, k) => Math.max(first, localTime(item, start, (from + k) / fps)))
  const it = new CanvasSink(track, { poolSize: 3, alpha: m.alpha }).canvasesAtTimestamps(times)
  let frame: Frame | null = null
  return {
    async next() {
      const { value } = await it.next()
      if (value) frame = { source: value.canvas, width: m.width, height: m.height }
      return frame
    },
    async close() {
      await it.return()
      input.dispose()
    },
  }
}

const still = (m: Media): Frame => ({ source: m.preview!, width: m.width, height: m.height })
const black = () => {
  const c = document.createElement('canvas')
  c.width = c.height = 2
  return { source: c, width: 2, height: 2 }
}

/** Videonun tek bir karesini çizer. */
export async function renderStill(doc: VideoDoc, media: Record<string, Media>, t: number, short: number): Promise<HTMLCanvasElement> {
  await loadFonts(doc.texts)
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = videoExportSize(doc, short)
  const at = Math.min(Math.max(0, t), Math.max(0, videoLength(doc) - 0.001))
  const frames = new Map<string, Frame>()
  const inputs: Input[] = []
  try {
    const items: [Clip | Overlay, number][] = [
      ...clipsAt(doc.clips, at).map((p): [Clip, number] => [p.clip, p.start]),
      ...overlaysAt(doc, at).map((o): [Overlay, number] => [o, o.start]),
    ]
    for (const [item, start] of items) {
      const m = media[item.mediaId]
      if (!m) continue
      if (item.kind === 'image') {
        frames.set(item.id, still(m))
        continue
      }
      const input = openInput(m)
      inputs.push(input)
      const track = (await input.getPrimaryVideoTrack())!
      const f = await new CanvasSink(track, { alpha: m.alpha }).getCanvas(Math.max(await track.getFirstTimestamp(), localTime(item, start, at)))
      if (!f) throw new Error(`"${m.name}" dosyasının ${at.toFixed(2)}. saniyesindeki kare okunamadı.`)
      frames.set(item.id, { source: f.canvas, width: m.width, height: m.height })
    }
    if (!drawFrame(canvas.getContext('2d')!, renderer(), doc, at, (i) => frames.get(i.id) ?? black())) throw new Error('Kare çizilemedi. Yeniden dene.')
  } finally {
    for (const i of inputs) i.dispose()
  }
  return canvas
}

/** Videonun karelerini sırayla çizer ve her birinden sonra `done` çağırır. */
export async function eachFrame(
  ctx: CanvasRenderingContext2D, doc: VideoDoc, media: Record<string, Media>,
  o: { fps: number; signal: AbortSignal; onProgress: (ratio: number) => void }, done: (t: number) => Promise<void> | void,
) {
  const r = new Renderer()
  const readers = new Map<string, Awaited<ReturnType<typeof reader>>>()
  const count = Math.max(1, Math.round(videoLength(doc) * o.fps))
  const items = visuals(doc)
  try {
    for (let f = 0; f < count; f++) {
      o.signal.throwIfAborted()
      const t = f / o.fps
      const frames = new Map<string, Frame>()
      for (const v of items) {
        const { id, kind, mediaId } = v.item
        if (t < v.start || t >= v.end) {
          if (readers.has(id)) {
            await readers.get(id)!.close()
            readers.delete(id)
          }
          continue
        }
        const m = media[mediaId]
        if (kind === 'image') frames.set(id, still(m))
        else {
          if (!readers.has(id)) readers.set(id, await reader(m, v, f, Math.min(count, Math.ceil(v.end * o.fps - 1e-6)), o.fps))
          frames.set(id, (await readers.get(id)!.next()) ?? black())
        }
      }
      if (!drawFrame(ctx, r, doc, t, (i) => frames.get(i.id) ?? null)) throw new Error(`Kare çizilemedi (${t.toFixed(2)} sn).`)
      await done(t)
      o.onProgress((f + 1) / count)
    }
  } finally {
    for (const x of readers.values()) await x.close().catch(() => {})
  }
}

/** Kaynak videonun `at` saniyesindeki karesi, kendi boyutunda. */
export async function grabFrame(m: Media, at: number): Promise<Blob> {
  const input = openInput(m)
  try {
    const track = (await input.getPrimaryVideoTrack())!
    const f = await new CanvasSink(track, { alpha: m.alpha }).getCanvas(Math.max(await track.getFirstTimestamp(), at))
    if (!f) throw new Error('Bu andaki kare alınamadı.')
    return await new Promise((ok, no) => (f.canvas as HTMLCanvasElement).toBlob((b) => (b ? ok(b) : no(new Error('Kare kaydedilemedi.'))), 'image/png'))
  } finally {
    input.dispose()
  }
}

/** Yalnızca ses, WAV olarak. */
export async function exportAudio(doc: VideoDoc, media: Record<string, Media>, signal: AbortSignal): Promise<Blob> {
  const b = await mixAudio(doc, media, videoLength(doc), signal)
  if (!b) throw new Error('Bu videoda ses yok.')
  return wav([b.getChannelData(0), b.getChannelData(1)], b.sampleRate)
}

/** Sessiz, döngüyle oynayan GIF. Renkler her karede yeniden seçilir. */
export async function exportGif(doc: VideoDoc, media: Record<string, Media>, o: Omit<VideoExportOptions, 'quality'>): Promise<Blob> {
  const { GIFEncoder, applyPalette, quantize } = await import('gifenc')
  await loadFonts(doc.texts)
  const [W, H] = videoExportSize(doc, o.short)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!
  const gif = GIFEncoder()
  await eachFrame(ctx, doc, media, o, async () => {
    const { data } = ctx.getImageData(0, 0, W, H)
    const palette = quantize(data, 256)
    gif.writeFrame(applyPalette(data, palette), W, H, { palette, delay: Math.round(1000 / o.fps) })
    await new Promise((r) => setTimeout(r))
  })
  gif.finish()
  return new Blob([gif.bytes() as Uint8Array<ArrayBuffer>], { type: 'image/gif' })
}

/** MP4 yazmaya başlar. `canvas`a çizilen kareler `video.add` ile eklenir, ses baştan verilir. */
async function mp4(canvas: HTMLCanvasElement, fps: number, quality: number, audio: AudioBuffer | null) {
  const { width: W, height: H } = canvas
  const bitrate = Math.round(W * H * fps * 0.13 * quality)
  const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'av1', 'vp9'], { width: W, height: H, bitrate, frameRate: fps })
  if (!codec) throw new Error('Bu tarayıcı video kaydedemiyor. Güncel Chrome, Edge veya Safari ile aç.')
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
  const video = new CanvasSource(canvas, { codec, bitrate })
  output.addVideoTrack(video, { frameRate: fps })

  let sound: AudioBufferSource | null = null
  if (audio) {
    // Her yerde açılsın diye önce AAC. Tarayıcıda yoksa uygulamayla gelen kodlayıcı devreye girer.
    if (!(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: RATE, bitrate: 192_000 }))) {
      const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
      registerAacEncoder()
    }
    const ac = await getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: RATE, bitrate: 192_000 })
    if (!ac) throw new Error('Bu tarayıcı ses kaydedemiyor. Güncel Chrome, Edge veya Safari ile aç.')
    sound = new AudioBufferSource({ codec: ac, bitrate: 192_000 })
    output.addAudioTrack(sound)
  }

  await output.start()
  /** Kareleri `frames` ekler; ses aynı anda ilerler, biri diğerini bekletmez. */
  return async (frames: (add: (t: number) => Promise<void>) => Promise<void>): Promise<Blob> => {
    try {
      const audioDone = sound ? sound.add(audio!).then(() => sound!.close()) : Promise.resolve()
      audioDone.catch(() => {})
      await frames((t) => video.add(t, 1 / fps))
      await audioDone
      await output.finalize()
    } catch (e) {
      await output.cancel().catch(() => {})
      throw e
    }
    return new Blob([output.target.buffer!], { type: 'video/mp4' })
  }
}

export async function exportVideo(doc: VideoDoc, media: Record<string, Media>, o: VideoExportOptions): Promise<Blob> {
  const total = videoLength(doc)
  if (!total) throw new Error('Kaydedilecek bir şey yok. Önce videoya klip veya sahne ekle.')
  await loadFonts(doc.texts)
  const audio = await mixAudio(doc, media, total, o.signal)
  o.signal.throwIfAborted()
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = videoExportSize(doc, o.short)
  const ctx = canvas.getContext('2d', { alpha: false })!
  const write = await mp4(canvas, o.fps, o.quality, audio)
  return write((add) => eachFrame(ctx, doc, media, o, add))
}

/** Kaynağın verilen bölümünü sondan başa oynayan yeni bir video yapar; sesi de ters çevirir. */
export async function reverseVideo(m: Media, from: number, to: number, onProgress: (ratio: number) => void): Promise<Blob> {
  const input = openInput(m)
  try {
    const track = (await input.getPrimaryVideoTrack())!
    const first = await track.getFirstTimestamp()
    const fps = Math.min(60, Math.max(10, Math.round((await track.computePacketStats(120)).averagePacketRate)))
    const canvas = document.createElement('canvas')
    const s = Math.min(1, 1920 / Math.max(m.width, m.height))
    canvas.width = Math.round((m.width * s) / 2) * 2
    canvas.height = Math.round((m.height * s) / 2) * 2
    const ctx = canvas.getContext('2d', { alpha: false })!

    let audio: AudioBuffer | null = null
    if (m.hasAudio) {
      const off = new OfflineAudioContext(2, Math.ceil((to - from) * RATE), RATE)
      const b = await decodeRange(off, m, from, to, new AbortController().signal)
      if (b) {
        for (let ch = 0; ch < b.numberOfChannels; ch++) b.getChannelData(ch).reverse()
        const node = off.createBufferSource()
        node.buffer = b
        node.connect(off.destination)
        node.start()
        audio = await off.startRendering()
      }
    }
    const count = Math.max(1, Math.round((to - from) * fps))
    const sink = new CanvasSink(track, { width: canvas.width, height: canvas.height, fit: 'fill' })
    const write = await mp4(canvas, fps, 1.6, audio)
    // Video yalnız ileri doğru çözülebilir: sondan başlayan küçük parçalar çözülüp ters sırayla yazılır.
    const CHUNK = 24
    return await write(async (add) => {
      for (let end = count; end > 0; end -= CHUNK) {
        const start = Math.max(0, end - CHUNK)
        const frames: CanvasImageSource[] = []
        for await (const f of sink.canvasesAtTimestamps(Array.from({ length: end - start }, (_, i) => Math.max(first, from + (start + i + 0.5) / fps)))) {
          const last = f?.canvas ?? frames.at(-1)
          if (last) frames.push(last as CanvasImageSource)
        }
        if (!frames.length) throw new Error('Videonun kareleri çözülemedi.')
        for (let i = end - 1; i >= start; i--) {
          ctx.drawImage(frames[Math.min(frames.length - 1, i - start)], 0, 0)
          await add((count - 1 - i) / fps)
        }
        onProgress((count - start) / count)
      }
    })
  } finally {
    input.dispose()
  }
}
