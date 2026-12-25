import type { AnimationItem } from 'lottie-web'
import { BufferTarget, CanvasSource, Output, WebMOutputFormat } from 'mediabunny'

type Lottie = { w: number; h: number; fr: number; ip: number; op: number; layers: unknown[] }

export function readLottie(text: string): Lottie {
  let d: Partial<Lottie> | null = null
  try { d = JSON.parse(text) } catch { /* aşağıda bildirilir */ }
  if (!d || !Array.isArray(d.layers) || !d.w || !d.h || !d.fr || !(d.op! > (d.ip ?? 0))) throw new Error('Bu JSON dosyası bir Lottie animasyonu değil. After Effects\'te Bodymovin ile veya LottieFiles sitesinden Lottie JSON olarak indir.')
  return { ip: 0, ...d } as Lottie
}

/** After Effects'ten çıkan Lottie animasyonunu saydam zeminli videoya çevirir. `atLeast` saniyeden kısaysa baştan oynayarak uzar. */
export async function lottieToVideo(text: string, onProgress: (p: number) => void, atLeast = 0, size = 1080): Promise<Blob> {
  const data = readLottie(text)
  // İfadeleri çalıştırmayan sürüm: dosyanın içindeki kod yürütülmez.
  const { default: lottie } = await import('lottie-web/build/player/lottie_light_canvas')
  const k = Math.min(size / Math.max(data.w, data.h), 4)
  const W = Math.max(2, Math.round((data.w * k) / 2) * 2)
  const H = Math.max(2, Math.round((data.h * k) / 2) * 2)
  const once = (data.op - data.ip) / data.fr
  const seconds = Math.min(60, once * Math.max(1, Math.ceil(atLeast / once)))
  const fps = Math.min(30, Math.max(12, Math.round(data.fr)))
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const context = canvas.getContext('2d')!
  const anim = lottie.loadAnimation({
    renderer: 'canvas', loop: false, autoplay: false, animationData: data,
    rendererSettings: { context, clearCanvas: true, preserveAspectRatio: 'xMidYMid meet' },
  } as unknown as Parameters<typeof lottie.loadAnimation>[0]) as AnimationItem
  try {
    if (!anim.isLoaded) await new Promise<void>((ok, no) => {
      anim.addEventListener('DOMLoaded', () => ok())
      setTimeout(() => no(new Error('Animasyon yüklenemedi. İçindeki resimler dosyaya gömülü olmalı.')), 8000)
    })
    const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() })
    const video = new CanvasSource(canvas, { codec: 'vp9', bitrate: Math.round(W * H * fps * 0.2), alpha: 'keep', keyFrameInterval: 0.5 })
    output.addVideoTrack(video, { frameRate: fps })
    await output.start()
    const n = Math.max(1, Math.round(seconds * fps))
    for (let f = 0; f < n; f++) {
      anim.goToAndStop(((f / fps) * data.fr) % (data.op - data.ip), true)
      await video.add(f / fps, 1 / fps)
      onProgress((f + 1) / n)
    }
    await output.finalize()
    return new Blob([output.target.buffer!], { type: 'video/webm' })
  } finally {
    anim.destroy()
  }
}
