import type { Clip, Overlay, TextLayer, TransitionKind, VideoDoc } from '../model'
import { clipsAt, overlayEnd } from '../timeline'
import { applyAnim } from './anim'
import { fitClip, overlaySize } from './geometry'
import type { Renderer, Source } from './renderer'
import { drawText } from './text'

type Ctx = CanvasRenderingContext2D
export type Frame = { source: Source; width: number; height: number }
/** Bir klibin veya katmanın o anki karesi. Henüz hazır değilse null. */
export type FrameOf = (item: Clip | Overlay) => Frame | null

const scratch = () => document.createElement('canvas').getContext('2d')!
const tiny = scratch()
const layerA = scratch()
const layerB = scratch()

function sized(ctx: Ctx, W: number, H: number) {
  if (ctx.canvas.width !== W || ctx.canvas.height !== H) {
    ctx.canvas.width = W
    ctx.canvas.height = H
  }
  return ctx
}

/** Bulanık arka plan: küçücük bir kopyayı yumuşatarak büyütür. */
function drawBackdrop(ctx: Ctx, img: HTMLCanvasElement, W: number, H: number) {
  const s = 24 / Math.min(W, H)
  const t = sized(tiny, Math.round(W * s), Math.round(H * s))
  const { width: w, height: h } = t.canvas
  const k = Math.max(w / img.width, h / img.height) * 1.1
  t.imageSmoothingQuality = 'high'
  t.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k)
  t.fillStyle = 'rgba(0,0,0,.28)'
  t.fillRect(0, 0, w, h)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(t.canvas, 0, 0, W, H)
}

function drawClip(ctx: Ctx, r: Renderer, clip: Clip, f: Frame, progress: number, seed: number) {
  const { width: W, height: H } = ctx.canvas
  const { box, geometry } = fitClip(clip, f.width, f.height, W, H, progress)
  const img = r.render(f.source, f.width, f.height, box.w, box.h, geometry, clip.look, seed)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, W, H)
  if (clip.fit === 'blur' && (box.w < W - 1 || box.h < H - 1)) drawBackdrop(ctx, img, W, H)
  ctx.drawImage(img, box.x, box.y)
}

const inOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)

function blend(ctx: Ctx, a: HTMLCanvasElement, b: HTMLCanvasElement, kind: TransitionKind, p: number) {
  const { width: W, height: H } = ctx.canvas
  const e = inOut(p)
  const draw = (img: HTMLCanvasElement, alpha = 1, x = 0, scale = 1) => {
    ctx.globalAlpha = alpha
    ctx.drawImage(img, x + (W * (1 - scale)) / 2, (H * (1 - scale)) / 2, W * scale, H * scale)
    ctx.globalAlpha = 1
  }
  if (kind === 'black' || kind === 'white') {
    draw(p < 0.5 ? a : b)
    ctx.globalAlpha = 1 - Math.abs(p * 2 - 1)
    ctx.fillStyle = kind === 'black' ? '#000' : '#fff'
    ctx.fillRect(0, 0, W, H)
    ctx.globalAlpha = 1
  } else if (kind === 'slide') {
    draw(a)
    draw(b, 1, (1 - e) * W)
  } else if (kind === 'push') {
    draw(a, 1, -e * W)
    draw(b, 1, (1 - e) * W)
  } else if (kind === 'wipe') {
    draw(a)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, W * e, H)
    ctx.clip()
    draw(b)
    ctx.restore()
  } else if (kind === 'zoom') {
    draw(b, 1, 0, 1.25 - 0.25 * e)
    draw(a, 1 - e, 0, 1 + 0.6 * e)
  } else {
    draw(a)
    draw(b, p)
  }
}

function drawOverlay(ctx: Ctx, r: Renderer, o: Overlay, f: Frame, t: number, seed: number) {
  const { width: W, height: H } = ctx.canvas
  const [w, h] = overlaySize(o, f.width, f.height, W, H)
  const { geometry } = fitClip({ ...o, fit: 'contain', zoom: 1, focusX: 0.5, focusY: 0.5, motion: 'none', transition: { kind: 'none', duration: 0 } }, f.width, f.height, W, H)
  // Kareden büyük katman, görünecek boydan fazla çizilmez.
  const k = Math.min(1, r.maxSize / Math.max(w, h))
  const img = r.render(f.source, f.width, f.height, Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), geometry, o.look, seed)
  const x = o.x * W
  const y = o.y * H
  ctx.save()
  applyAnim(ctx, { ...o, end: overlayEnd(o) }, t, x, y, W, H)
  ctx.globalAlpha *= o.opacity
  ctx.translate(x, y)
  ctx.rotate((o.rotation * Math.PI) / 180)
  ctx.drawImage(img, -w / 2, -h / 2, w, h)
  ctx.restore()
}

export const overlaysAt = (v: VideoDoc, t: number) => v.overlays.filter((o) => t >= o.start && t < overlayEnd(o))

/**
 * Videonun `t` anındaki karesini çizer. Canlı önizleme, tek kare ve dışa aktarma hep bunu kullanır.
 * Gereken karelerden biri hazır değilse hiçbir şey çizmeden false döner.
 */
export function drawFrame(ctx: Ctx, r: Renderer, v: VideoDoc, t: number, frameOf: FrameOf): boolean {
  const { width: W, height: H } = ctx.canvas
  const main = clipsAt(v.clips, t).slice(-2).map((p) => ({ p, f: frameOf(p.clip) }))
  const over = overlaysAt(v, t).map((o) => ({ o, f: frameOf(o) }))
  if ([...main, ...over].some((x) => !x.f)) return false
  const seed = Math.floor(t * 24) % 97
  const paint = (to: Ctx, { p, f }: (typeof main)[number]) => drawClip(to, r, p.clip, f!, (t - p.start) / (p.end - p.start), seed)
  if (main.length === 2) {
    paint(sized(layerA, W, H), main[0])
    paint(sized(layerB, W, H), main[1])
    const { p } = main[1]
    blend(ctx, layerA.canvas, layerB.canvas, p.clip.transition.kind, (t - p.start) / p.lead)
  } else if (main.length) paint(ctx, main[0])
  else {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
  }
  for (const { o, f } of over) drawOverlay(ctx, r, o, f!, t, seed)
  drawTexts(ctx, v.texts, t)
  return true
}

export function drawTexts(ctx: Ctx, texts: TextLayer[], t?: number) {
  for (const x of texts) {
    if (t === undefined || (t >= x.start && t < x.end)) drawText(ctx, ctx.canvas.width, ctx.canvas.height, x, t)
  }
}
