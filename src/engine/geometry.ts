import { clamp, newGeometry, type Clip, type Geometry, type Rect } from '../model'

/** Çeyrek dönüşten sonraki en ve boy. */
export const orientedSize = (w: number, h: number, quarter: number): [number, number] =>
  quarter % 2 ? [h, w] : [w, h]

/** Kırpma sonrası piksel boyutu. */
export function croppedSize(w: number, h: number, g: Geometry): [number, number] {
  const [ow, oh] = orientedSize(w, h, g.quarter)
  return [Math.max(1, Math.round(ow * g.crop.w)), Math.max(1, Math.round(oh * g.crop.h))]
}

/** Verilen orana (en/boy) uyan, ortalanmış en büyük kırpma. */
export function cropForAspect(ow: number, oh: number, aspect: number): Rect {
  const r = ow / oh
  const w = r > aspect ? aspect / r : 1
  const h = r > aspect ? 1 : r / aspect
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h }
}

/** Döndürme değişince kırpmayı görüntüyle birlikte çevirir (saat yönünde 90°). */
export const rotateCrop = (c: Rect): Rect => ({ x: 1 - c.y - c.h, y: c.x, w: c.h, h: c.w })

/** Klibin kareye nasıl oturduğu: çizilecek kutu ve kaynaktan alınacak bölüm. */
export function fitClip(clip: Clip, sw: number, sh: number, W: number, H: number): { box: Rect; geometry: Geometry } {
  const geometry: Geometry = { ...newGeometry(), quarter: clip.quarter, flipH: clip.flipH }
  const [ow, oh] = orientedSize(sw, sh, clip.quarter)
  if (clip.fit === 'cover') {
    const c = cropForAspect(ow, oh, W / H)
    const w = c.w / clip.zoom
    const h = c.h / clip.zoom
    geometry.crop = { x: clamp(clip.focusX, 0, 1) * (1 - w), y: clamp(clip.focusY, 0, 1) * (1 - h), w, h }
    return { box: { x: 0, y: 0, w: W, h: H }, geometry }
  }
  const s = Math.min(W / ow, H / oh)
  const w = Math.round(ow * s)
  const h = Math.round(oh * s)
  return { box: { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w, h }, geometry }
}
