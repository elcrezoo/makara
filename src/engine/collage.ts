import { cropForAspect } from './geometry'
import type { Rect } from '../model'

/** Kolaj düzenleri: karenin 0-1 arası bölümleri. */
const grid = (cols: number, rows: number): Rect[] => Array.from({ length: cols * rows }, (_, i) => ({ x: (i % cols) / cols, y: Math.floor(i / cols) / rows, w: 1 / cols, h: 1 / rows }))
const r = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h })
const T = 1 / 3
export const COLLAGES: { id: string; name: string; cells: Rect[] }[] = [
  { id: 'yan2', name: 'Yan yana iki', cells: grid(2, 1) },
  { id: 'ust2', name: 'Alt alta iki', cells: grid(1, 2) },
  { id: 'buyuk2', name: 'Büyük ve küçük', cells: [r(0, 0, 1, 2 * T), r(0, 2 * T, 1, T)] },
  { id: 'ust1alt2', name: 'Üstte bir, altta iki', cells: [r(0, 0, 1, 0.55), r(0, 0.55, 0.5, 0.45), r(0.5, 0.55, 0.5, 0.45)] },
  { id: 'sol1sag2', name: 'Solda bir, sağda iki', cells: [r(0, 0, 0.55, 1), r(0.55, 0, 0.45, 0.5), r(0.55, 0.5, 0.45, 0.5)] },
  { id: 'uc', name: 'Üç şerit', cells: grid(1, 3) },
  { id: 'dort', name: 'Dörtlü', cells: grid(2, 2) },
  { id: 'buyuk4', name: 'Büyük ve üç küçük', cells: [r(0, 0, 1, 2 * T), r(0, 2 * T, T, T), r(T, 2 * T, T, T), r(2 * T, 2 * T, T, T)] },
  { id: 'firildak', name: 'Fırıldak', cells: [r(0, 0, 0.6, 0.4), r(0.6, 0, 0.4, 0.6), r(0, 0.4, 0.4, 0.6), r(0.4, 0.6, 0.6, 0.4)] },
  { id: 'bes', name: 'Beşli', cells: [r(0, 0, 0.5, 0.5), r(0.5, 0, 0.5, 0.5), r(0, 0.5, T, 0.5), r(T, 0.5, T, 0.5), r(2 * T, 0.5, T, 0.5)] },
  { id: 'alti', name: 'Altılı', cells: grid(2, 3) },
  { id: 'dokuz', name: 'Dokuzlu', cells: grid(3, 3) },
]

export type Collage = { cells: Rect[]; gap: number; round: number; color: string }

/** Boşluklar karenin kısa kenarına orandır. Fotoğraf azsa baştan yinelenir. */
export function drawCollage(ctx: CanvasRenderingContext2D, photos: ImageBitmap[], c: Collage) {
  const { width: W, height: H } = ctx.canvas
  const g = c.gap * Math.min(W, H)
  ctx.fillStyle = c.color
  ctx.fillRect(0, 0, W, H)
  if (!photos.length) return
  ctx.imageSmoothingQuality = 'high'
  c.cells.forEach((cell, i) => {
    const x = g + cell.x * (W - g)
    const y = g + cell.y * (H - g)
    const w = cell.w * (W - g) - g
    const h = cell.h * (H - g) - g
    const p = photos[i % photos.length]
    const crop = cropForAspect(p.width, p.height, w / h)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, (c.round * Math.min(w, h)) / 2)
    ctx.clip()
    ctx.drawImage(p, crop.x * p.width, crop.y * p.height, crop.w * p.width, crop.h * p.height, x, y, w, h)
    ctx.restore()
  })
}
