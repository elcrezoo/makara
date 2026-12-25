import type { PhotoDoc } from '../model'
import { drawTexts, withEffects } from './compose'
import { drawStrokes } from './draw'
import { drawBorder } from './frames'
import { croppedSize } from './geometry'
import type { Media } from './media'
import { renderer } from './renderer'
import { loadFonts } from './text'

export type PhotoFormat = 'jpeg' | 'png' | 'webp'

export function photoExportSize(p: PhotoDoc, m: Media, longSide: number | null): [number, number] {
  const [w, h] = croppedSize(m.width, m.height, p.geometry)
  const limit = Math.min(longSide ?? Infinity, renderer().maxSize)
  const s = Math.min(1, limit / Math.max(w, h))
  return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))]
}

export async function exportPhoto(p: PhotoDoc, m: Media, format: PhotoFormat, quality: number, longSide: number | null): Promise<Blob> {
  await loadFonts(p.texts)
  const [W, H] = photoExportSize(p, m, longSide)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  if (format === 'jpeg') {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, W, H)
  }
  const r = renderer()
  let src = m.bitmap!
  const max = r.maxSize
  if (Math.max(src.width, src.height) > max) {
    const s = max / Math.max(src.width, src.height)
    src = await createImageBitmap(src, { resizeWidth: Math.floor(src.width * s), resizeHeight: Math.floor(src.height * s), resizeQuality: 'high' })
  }
  ctx.drawImage(withEffects(r.render(src, m.width, m.height, W, H, p.geometry, p.look), p.effects), 0, 0)
  drawStrokes(ctx, p.strokes)
  drawBorder(ctx, p.frame)
  drawTexts(ctx, p.texts)
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, `image/${format}`, quality / 100))
  if (!blob) throw new Error('Fotoğraf kaydedilemedi. Daha küçük bir boyut seçip yeniden dene.')
  return blob
}
