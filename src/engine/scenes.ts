import { BufferTarget, CanvasSource, Output, WebMOutputFormat } from 'mediabunny'
import { ASPECT_SIZE, type Aspect, type Scene } from '../model'
import { SCENE_FPS, buildScene } from '../scene'
import { loadMedia, type Media } from './media'

/** Çizim biçimi değişince eski önbellek kullanılmasın diye artırılır. */
const VERSION = 1

export async function sceneKey(s: Scene, aspect: Aspect): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify([VERSION, s.html, s.vars, s.duration, ASPECT_SIZE[aspect]]))
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Chrome önceden çarpılmış BGRA verir; tuval düz RGBA ister. */
export function toRgba(src: Uint8Array, out: Uint8ClampedArray) {
  for (let i = 0; i < out.length; i += 4) {
    const a = src[i + 3]
    if (a === 255) {
      out[i] = src[i + 2]
      out[i + 1] = src[i + 1]
      out[i + 2] = src[i]
    } else if (a) {
      out[i] = (src[i + 2] * 255) / a
      out[i + 1] = (src[i + 1] * 255) / a
      out[i + 2] = (src[i] * 255) / a
    } else out[i] = out[i + 1] = out[i + 2] = 0
    out[i + 3] = a
  }
}

async function render(s: Scene, W: number, H: number, image: (id: string) => string, onProgress: (p: number) => void): Promise<ArrayBuffer> {
  const d = window.desktop!
  const id = await d.sceneOpen(buildScene(s, { width: W, height: H, image }), W, H)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const pixels = ctx.createImageData(W, H)
    const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() })
    const video = new CanvasSource(canvas, { codec: 'vp9', bitrate: Math.round(W * H * SCENE_FPS * 0.2), alpha: 'keep', keyFrameInterval: 0.5 })
    output.addVideoTrack(video, { frameRate: SCENE_FPS })
    await output.start()
    const n = Math.max(1, Math.round(s.duration * SCENE_FPS))
    for (let f = 0; f < n; f++) {
      toRgba(await d.sceneFrame(id, f / SCENE_FPS), pixels.data)
      ctx.putImageData(pixels, 0, 0)
      await video.add(f / SCENE_FPS, 1 / SCENE_FPS)
      onProgress((f + 1) / n)
    }
    await output.finalize()
    return output.target.buffer!
  } finally {
    await d.sceneClose(id)
  }
}

/** Sahneyi saydam zeminli videoya çevirir. Aynı içerik daha önce çizildiyse diskten alır. */
export async function sceneMedia(s: Scene, aspect: Aspect, key: string, image: (id: string) => string, onProgress: (p: number) => void): Promise<Media> {
  const [W, H] = ASPECT_SIZE[aspect]
  let data = await window.desktop!.cacheRead(key)
  if (!data) {
    data = await render(s, W, H, image, onProgress)
    await window.desktop!.cacheWrite(key, data)
  }
  const m = await loadMedia(s.id, s.name, { file: new Blob([data], { type: 'video/webm' }) })
  return { ...m, alpha: true, sceneKey: key }
}
