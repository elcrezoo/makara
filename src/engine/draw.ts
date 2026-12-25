import type { Stroke } from '../model'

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
  const m = clear(mask, W, H)
  m.save()
  paint(m)
  m.restore()
  m.globalCompositeOperation = 'source-in'
  m.drawImage(v.canvas, 0, 0)
  ctx.drawImage(m.canvas, 0, 0)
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
