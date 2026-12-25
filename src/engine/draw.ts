import type { Stroke } from '../model'
import { healOffset } from './heal'

type Ctx = CanvasRenderingContext2D
const scratch = () => document.createElement('canvas').getContext('2d')!
const small = scratch()
const veil = scratch()
const mask = scratch()

function clear(ctx: Ctx, W: number, H: number) {
  ctx.canvas.width = W
  ctx.canvas.height = H
  return ctx
}

/** `src`yi, yalnızca `paint` ile çizilen alanda görünecek biçimde üstüne koyar. */
export function cover(ctx: Ctx, src: CanvasImageSource, paint: (mask: Ctx) => void, dx = 0, dy = 0, soft = 0) {
  const { width: W, height: H } = ctx.canvas
  const m = clear(mask, W, H)
  m.save()
  if (soft) m.filter = `blur(${soft}px)`
  paint(m)
  m.restore()
  m.globalCompositeOperation = 'source-in'
  m.drawImage(src, dx, dy, W, H)
  ctx.drawImage(m.canvas, 0, 0)
}

/** `paint` ile çizilen alanın altında kalan görüntüyü bulanıklaştırır veya mozaikler. */
export function hide(ctx: Ctx, kind: 'blur' | 'pixel', paint: (mask: Ctx) => void) {
  const { width: W, height: H } = ctx.canvas
  const s = 34 / Math.min(W, H)
  const t = clear(small, Math.max(1, Math.round(W * s)), Math.max(1, Math.round(H * s)))
  t.imageSmoothingQuality = 'high'
  t.drawImage(ctx.canvas, 0, 0, t.canvas.width, t.canvas.height)
  const v = clear(veil, W, H)
  v.imageSmoothingEnabled = kind === 'blur'
  v.imageSmoothingQuality = 'high'
  v.drawImage(t.canvas, 0, 0, W, H)
  cover(ctx, v.canvas, paint)
}

function trace(ctx: Ctx, s: Stroke) {
  const { width: W, height: H } = ctx.canvas
  const at = (i: number): [number, number] => [s.points[i][0] * W, s.points[i][1] * H]
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.lineWidth = s.size * Math.min(W, H)
  ctx.beginPath()
  ctx.moveTo(...at(0))
  // Noktaların ortalarından geçen eğri, elle çizilen hattı yumuşatır.
  for (let i = 1; i < s.points.length - 1; i++) {
    const [x, y] = at(i)
    const [nx, ny] = at(i + 1)
    ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2)
  }
  ctx.lineTo(...at(s.points.length - 1))
  ctx.stroke()
}

/** Fotoğrafın üstüne elle çizilenler. */
export function drawStrokes(ctx: Ctx, strokes: Stroke[]) {
  for (const s of strokes) {
    if (s.kind === 'pixel') {
      hide(ctx, 'pixel', (m) => trace(m, s))
      continue
    }
    if (s.kind === 'heal' || s.kind === 'clone') {
      const { width: W, height: H } = ctx.canvas
      if (s.from) cover(ctx, ctx.canvas, (m) => trace(m, s), -s.from[0] * W, -s.from[1] * H, s.size * Math.min(W, H) * 0.08)
      else {
        // Kaynağı henüz bulunmamış leke: çizerken nerenin silineceği görülür.
        ctx.save()
        ctx.globalAlpha = 0.45
        ctx.strokeStyle = '#1fd1c2'
        trace(ctx, s)
        ctx.restore()
      }
      continue
    }
    ctx.save()
    ctx.strokeStyle = s.color
    if (s.kind === 'marker') {
      ctx.globalAlpha = 0.5
      ctx.globalCompositeOperation = 'multiply'
    }
    if (s.kind === 'neon') {
      ctx.shadowColor = s.color
      ctx.shadowBlur = s.size * Math.min(ctx.canvas.width, ctx.canvas.height) * 1.6
      trace(ctx, s)
      trace(ctx, s)
      ctx.shadowBlur = 0
      ctx.strokeStyle = '#ffffff'
      trace(ctx, { ...s, size: s.size * 0.4 })
    } else trace(ctx, s)
    ctx.restore()
  }
}

/** Tuvaldeki lekeye en uygun kaynağı arar; sonuç 0-1 arası uzaklıktır. */
export function findHeal(canvas: HTMLCanvasElement, s: Stroke): [number, number] | null {
  const k = Math.min(1, 480 / Math.max(canvas.width, canvas.height))
  const W = Math.max(1, Math.round(canvas.width * k))
  const H = Math.max(1, Math.round(canvas.height * k))
  const t = clear(small, W, H)
  t.drawImage(canvas, 0, 0, W, H)
  const img = t.getImageData(0, 0, W, H)
  const m = clear(mask, W, H)
  trace(m, { ...s, size: s.size + 4 / Math.min(W, H) })
  const a = m.getImageData(0, 0, W, H).data
  const at = healOffset(img, Uint8Array.from({ length: W * H }, (_, i) => (a[i * 4 + 3] > 40 ? 1 : 0)))
  return at && [at[0] / W, at[1] / H]
}
