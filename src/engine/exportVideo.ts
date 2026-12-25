import {
  AudioBufferSink, AudioBufferSource, BufferTarget, CanvasSink, CanvasSource, Mp4OutputFormat, Output,
  canEncodeAudio, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec,
} from 'mediabunny'
import { ASPECT_SIZE, type VideoDoc } from '../model'
import { place, videoLength } from '../timeline'
import { drawClip, drawTexts } from './compose'
import { openInput, type Media } from './media'
import { MUSIC_FADE } from './player'
import { Renderer } from './renderer'
import { loadFonts } from './text'

export type VideoExportOptions = {
  /** Kısa kenar, piksel. */
  short: 720 | 1080
  fps: 30 | 60
  signal: AbortSignal
  onProgress: (ratio: number) => void
}

const RATE = 48000

export function videoExportSize(doc: VideoDoc, short: number): [number, number] {
  const [w, h] = ASPECT_SIZE[doc.aspect]
  const s = short / Math.min(w, h)
  return [Math.round((w * s) / 2) * 2, Math.round((h * s) / 2) * 2]
}

/** Bir dosyanın verilen bölümünü çözüp tek parça ses olarak döndürür. */
async function decodeRange(ctx: OfflineAudioContext, m: Media, from: number, to: number, signal: AbortSignal) {
  const input = openInput(m.file)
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

async function mixAudio(doc: VideoDoc, media: Record<string, Media>, total: number, signal: AbortSignal): Promise<AudioBuffer | null> {
  const clips = place(doc.clips).filter((p) => p.clip.kind === 'video' && p.clip.volume > 0 && media[p.clip.mediaId].hasAudio)
  const music = doc.music && doc.music.volume > 0 ? doc.music : null
  if (!clips.length && !music) return null
  const ctx = new OfflineAudioContext(2, Math.ceil(total * RATE), RATE)
  for (const p of clips) {
    const buffer = await decodeRange(ctx, media[p.clip.mediaId], p.clip.in, p.clip.out, signal)
    if (!buffer) continue
    const node = ctx.createBufferSource()
    node.buffer = buffer
    node.playbackRate.value = p.clip.speed
    const gain = ctx.createGain()
    gain.gain.value = p.clip.volume
    node.connect(gain).connect(ctx.destination)
    node.start(p.start, 0, p.clip.out - p.clip.in)
  }
  if (music) {
    const m = media[music.mediaId]
    const buffer = await decodeRange(ctx, m, music.offset, Math.min(m.duration, music.offset + total), signal)
    if (buffer) {
      const node = ctx.createBufferSource()
      node.buffer = buffer
      const gain = ctx.createGain()
      gain.gain.value = music.volume
      if (music.fadeOut) {
        gain.gain.setValueAtTime(music.volume, Math.max(0, total - MUSIC_FADE))
        gain.gain.linearRampToValueAtTime(0, total)
      }
      node.connect(gain).connect(ctx.destination)
      node.start(0)
    }
  }
  return ctx.startRendering()
}

export async function exportVideo(doc: VideoDoc, media: Record<string, Media>, o: VideoExportOptions): Promise<Blob> {
  const total = videoLength(doc)
  const [W, H] = videoExportSize(doc, o.short)
  const bitrate = Math.round(W * H * o.fps * 0.13)
  await loadFonts(doc.texts)

  const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'av1', 'vp9'], { width: W, height: H, bitrate, frameRate: o.fps })
  if (!codec) throw new Error('Bu tarayıcı video kaydedemiyor. Güncel Chrome, Edge veya Safari ile aç.')

  const audio = await mixAudio(doc, media, total, o.signal)
  o.signal.throwIfAborted()

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { alpha: false })!
  const r = new Renderer()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
  const video = new CanvasSource(canvas, { codec, bitrate })
  output.addVideoTrack(video, { frameRate: o.fps })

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
  try {
    // Ses ve görüntü birlikte ilerler; biri diğerini bekletmesin diye paralel eklenir.
    const audioDone = sound ? sound.add(audio!).then(() => sound!.close()) : Promise.resolve()
    audioDone.catch(() => {})

    const frames = Math.max(1, Math.round(total * o.fps))
    const placed = place(doc.clips)
    let f = 0
    for (const [i, p] of placed.entries()) {
      const end = i === placed.length - 1 ? frames : Math.min(frames, Math.round(p.end * o.fps))
      const m = media[p.clip.mediaId]
      const emit = async () => {
        o.signal.throwIfAborted()
        drawTexts(ctx, doc.texts, f / o.fps)
        await video.add(f / o.fps, 1 / o.fps)
        f++
        o.onProgress(f / frames)
      }
      const seed = () => Math.floor((f / o.fps) * 24) % 97
      if (p.clip.kind === 'image') {
        while (f < end) {
          drawClip(ctx, r, p.clip, m.preview!, m.width, m.height, seed())
          await emit()
        }
        continue
      }
      const input = openInput(m.file)
      try {
        const track = (await input.getPrimaryVideoTrack())!
        const first = await track.getFirstTimestamp()
        const times = Array.from({ length: Math.max(0, end - f) }, (_, k) =>
          Math.max(first, p.clip.in + Math.max(0, (f + k) / o.fps - p.start) * p.clip.speed))
        for await (const frame of new CanvasSink(track, { poolSize: 3 }).canvasesAtTimestamps(times)) {
          if (frame) drawClip(ctx, r, p.clip, frame.canvas, m.width, m.height, seed())
          await emit()
        }
      } finally {
        input.dispose()
      }
    }
    await audioDone
    await output.finalize()
  } catch (e) {
    await output.cancel().catch(() => {})
    throw e
  }
  return new Blob([output.target.buffer!], { type: 'video/mp4' })
}
