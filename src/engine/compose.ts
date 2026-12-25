import type { Clip, TextLayer } from '../model'
import { fitClip } from './geometry'
import type { Renderer, Source } from './renderer'
import { drawText } from './text'

const tiny = document.createElement('canvas')

/** Bulanık arka plan: küçücük bir kopyayı yumuşatarak büyütür, her tarayıcıda çalışır. */
function drawBackdrop(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, W: number, H: number) {
  const s = 24 / Math.min(W, H)
  tiny.width = Math.round(W * s)
  tiny.height = Math.round(H * s)
  const t = tiny.getContext('2d')!
  const k = Math.max(tiny.width / img.width, tiny.height / img.height) * 1.1
  t.imageSmoothingQuality = 'high'
  t.drawImage(img, (tiny.width - img.width * k) / 2, (tiny.height - img.height * k) / 2, img.width * k, img.height * k)
  t.fillStyle = 'rgba(0,0,0,.28)'
  t.fillRect(0, 0, tiny.width, tiny.height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(tiny, 0, 0, W, H)
}

export function drawClip(
  ctx: CanvasRenderingContext2D, r: Renderer, clip: Clip, source: Source, sw: number, sh: number, seed = 0,
) {
  const { width: W, height: H } = ctx.canvas
  const { box, geometry } = fitClip(clip, sw, sh, W, H)
  const img = r.render(source, sw, sh, box.w, box.h, geometry, clip.look, seed)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, W, H)
  if (clip.fit === 'blur' && (box.w < W - 1 || box.h < H - 1)) drawBackdrop(ctx, img, W, H)
  ctx.drawImage(img, box.x, box.y)
}

export function drawTexts(ctx: CanvasRenderingContext2D, texts: TextLayer[], t?: number) {
  for (const x of texts) {
    if (t === undefined || (t >= x.start && t < x.end)) drawText(ctx, ctx.canvas.width, ctx.canvas.height, x)
  }
}
