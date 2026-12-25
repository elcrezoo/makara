import { valueAt } from '../keys'
import { newGeometry, newLook, type Blend, type Clip, type Effect, type Overlay, type PhotoDoc, type TextLayer, type VideoDoc } from '../model'
import { clipsAt, overlayEnd, videoLength } from '../timeline'
import type { Media } from './media'
import { cover, drawStrokes, hide } from './draw'
import { applyPose, poseAt } from './anim'
import { drawBorder } from './frames'
import { fx } from './fx'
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
const layerC = scratch()

function sized(ctx: Ctx, W: number, H: number) {
  if (ctx.canvas.width !== W || ctx.canvas.height !== H) {
    ctx.canvas.width = W
    ctx.canvas.height = H
  }
  return ctx
}

/** Bulanık arka plan: küçücük bir kopyayı yumuşatarak büyütür. */
function drawBackdrop(ctx: Ctx, img: HTMLCanvasElement | ImageBitmap, W: number, H: number) {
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

const PLAIN = newLook()
const FULL = newGeometry()
const cutout = (c: Pick<Clip, 'chroma' | 'mask'>) => c.chroma.on || c.mask.kind !== 'none'

/** `at`: klibin başından beri geçen saniye. */
function drawClip(ctx: Ctx, r: Renderer, raw: Clip, f: Frame, at: number, progress: number, seed: number) {
  const { width: W, height: H } = ctx.canvas
  const clip = valueAt(raw, at)
  const to = clip.effects.length ? sized(layerC, W, H) : ctx
  const { box, geometry } = fitClip(clip, f.width, f.height, W, H, progress)
  let img = r.render(f.source, f.width, f.height, box.w, box.h, geometry, clip.look, seed)
  to.fillStyle = '#000'
  to.fillRect(0, 0, W, H)
  if (clip.fit === 'blur' && (box.w < W - 1 || box.h < H - 1)) drawBackdrop(to, img, W, H)
  if (cutout(clip)) img = fx().apply(img, { ...clip, effects: [] }, at)
  to.drawImage(img, box.x, box.y)
  if (to !== ctx) ctx.drawImage(fx().apply(to.canvas, { effects: clip.effects }, at), 0, 0)
}

const BLENDS: Record<Exclude<Blend, 'blur' | 'pixel' | 'adjust'>, GlobalCompositeOperation> = {
  normal: 'source-over', screen: 'screen', multiply: 'multiply', overlay: 'overlay', lighten: 'lighten', darken: 'darken', add: 'lighter', difference: 'difference',
}

function drawOverlay(ctx: Ctx, r: Renderer, raw: Overlay, f: Frame, t: number, seed: number) {
  const { width: W, height: H } = ctx.canvas
  const at = t - raw.start
  const o = valueAt(raw, at)
  const [w, h] = overlaySize(o, f.width, f.height, W, H)
  const { geometry } = fitClip({ ...o, fit: 'contain', zoom: 1, focusX: 0.5, focusY: 0.5, motion: 'none', transition: { kind: 'none', duration: 0 } }, f.width, f.height, W, H)
  // Kareden büyük katman, görünecek boydan fazla çizilmez.
  const k = Math.min(1, r.maxSize / Math.max(w, h))
  const adjust = o.blend === 'adjust'
  let img = r.render(f.source, f.width, f.height, Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), geometry, adjust ? PLAIN : o.look, seed)
  if (cutout(o) || (o.effects.length && !adjust)) img = fx().apply(img, adjust ? { ...o, effects: [] } : o, at)
  const x = o.x * W
  const y = o.y * H
  if (adjust) {
    // Ayar katmanı: altındaki bütün görüntüye kendi rengini ve efektini uygular.
    const shape = sized(layerB, img.width, img.height)
    shape.clearRect(0, 0, img.width, img.height)
    shape.drawImage(img, 0, 0)
    img = shape.canvas
    const under = r.render(ctx.canvas, W, H, W, H, FULL, o.look, seed)
    sized(layerA, W, H).drawImage(o.effects.length ? fx().apply(under, { effects: o.effects }, at) : under, 0, 0)
  }
  const paint = (to: Ctx) => {
    applyPose(to, poseAt({ ...o, end: overlayEnd(o) }, t), x, y, Math.min(W, H))
    to.globalAlpha *= o.opacity
    to.translate(x, y)
    to.rotate((o.rotation * Math.PI) / 180)
    to.drawImage(img, -w / 2, -h / 2, w, h)
  }
  if (o.blend === 'blur' || o.blend === 'pixel') return hide(ctx, o.blend, paint)
  if (o.blend === 'adjust') return cover(ctx, layerA.canvas, paint)
  ctx.save()
  ctx.globalCompositeOperation = BLENDS[o.blend]
  paint(ctx)
  ctx.restore()
}

/** Fotoğraf çalışmasının tamamını çizer. Önizleme küçük kopyayla, kayıt tam çözünürlükle çağırır. */
export function drawPhoto(ctx: Ctx, r: Renderer, p: PhotoDoc, media: Record<string, Media>, source: Source, m: Media) {
  const { width: W, height: H } = ctx.canvas
  const { backdrop: b } = p
  const behind = b?.mediaId ? media[b.mediaId] : undefined
  if (behind) {
    const img = behind.bitmap!
    if (b!.blur) drawBackdrop(ctx, behind.preview!, W, H)
    else {
      const k = Math.max(W / img.width, H / img.height)
      ctx.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k)
    }
  } else if (b) {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    b.colors.forEach((c, i) => g.addColorStop(i / Math.max(1, b.colors.length - 1), c))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }
  ctx.drawImage(withEffects(r.render(source, m.width, m.height, W, H, p.geometry, p.look), p.effects), 0, 0)
  drawStrokes(ctx, p.strokes)
  for (const o of p.layers) {
    const l = media[o.mediaId]
    if (l) drawOverlay(ctx, r, { ...o, enter: 'none', exit: 'none', keys: [] }, { source: l.preview!, width: l.width, height: l.height }, o.start, 0)
  }
  drawBorder(ctx, p.frame)
  drawTexts(ctx, p.texts)
}

/** Fotoğraftaki efektler; hareketli olanların tek bir anı kullanılır. */
export const withEffects = (img: HTMLCanvasElement, effects: Effect[]) => (effects.length ? fx().apply(img, { effects }, 0.4) : img)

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
  const paint = (to: Ctx, { p, f }: (typeof main)[number]) => drawClip(to, r, p.clip, f!, t - p.start, (t - p.start) / (p.end - p.start), seed)
  if (main.length === 2) {
    paint(sized(layerA, W, H), main[0])
    paint(sized(layerB, W, H), main[1])
    const { p } = main[1]
    ctx.drawImage(fx().transition(p.clip.transition.kind, layerA.canvas, layerB.canvas, (t - p.start) / p.lead, W, H), 0, 0)
  } else if (main.length) paint(ctx, main[0])
  else {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
  }
  for (const { o, f } of over) drawOverlay(ctx, r, o, f!, t, seed)
  drawBorder(ctx, v.frame)
  if (v.bar) {
    const h = v.bar.size * Math.min(W, H)
    const y = v.bar.top ? 0 : H - h
    ctx.fillStyle = '#ffffff55'
    ctx.fillRect(0, y, W, h)
    ctx.fillStyle = v.bar.color
    ctx.fillRect(0, y, W * Math.min(1, t / videoLength(v)), h)
  }
  drawTexts(ctx, v.texts, t)
  return true
}

export function drawTexts(ctx: Ctx, texts: TextLayer[], t?: number) {
  for (const x of texts) {
    if (t === undefined || (t >= x.start && t < x.end)) drawText(ctx, ctx.canvas.width, ctx.canvas.height, t === undefined ? x : valueAt(x, t - x.start), t)
  }
}
