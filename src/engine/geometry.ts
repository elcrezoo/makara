import { clamp, newGeometry, type Clip, type Geometry, type Overlay, type Rect } from '../model'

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

const MOTION = 0.14
/** Yavaş yakınlaşma ve kayma: `p` klibin 0-1 arası ilerleyişi. */
function moveCrop(c: Rect, motion: Clip['motion'], p: number): Rect {
  if (motion === 'none') return c
  const s = motion === 'in' ? 1 - MOTION * p : motion === 'out' ? 1 - MOTION * (1 - p) : 1 - MOTION
  const at = motion === 'left' ? 1 - p : motion === 'right' ? p : 0.5
  return { x: c.x + c.w * (1 - s) * at, y: c.y + (c.h * (1 - s)) / 2, w: c.w * s, h: c.h * s }
}

/** Klibin kareye nasıl oturduğu: çizilecek kutu ve kaynaktan alınacak bölüm. */
export function fitClip(clip: Clip, sw: number, sh: number, W: number, H: number, progress = 0): { box: Rect; geometry: Geometry } {
  const geometry: Geometry = { ...newGeometry(), quarter: clip.quarter, flipH: clip.flipH }
  const [ow, oh] = orientedSize(sw, sh, clip.quarter)
  let box: Rect
  if (clip.fit === 'cover') {
    const c = cropForAspect(ow, oh, W / H)
    const w = c.w / clip.zoom
    const h = c.h / clip.zoom
    geometry.crop = { x: clamp(clip.focusX, 0, 1) * (1 - w), y: clamp(clip.focusY, 0, 1) * (1 - h), w, h }
    box = { x: 0, y: 0, w: W, h: H }
  } else {
    const s = Math.min(W / ow, H / oh)
    const w = Math.round(ow * s)
    const h = Math.round(oh * s)
    box = { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w, h }
  }
  geometry.crop = moveCrop(geometry.crop, clip.motion, progress)
  return { box, geometry }
}

/** Katmanın döndürülmeden önceki boyu, piksel. */
export function overlaySize(o: Overlay, sw: number, sh: number, W: number, H: number): [number, number] {
  const [ow, oh] = orientedSize(sw, sh, o.quarter)
  const s = Math.min(W / ow, H / oh) * o.scale
  return [ow * s, oh * s]
}

const MIN = 0.05

/** Tutamacı kaydırınca oluşan kırpma. `aspect`, piksel olarak en/boy oranı; null ise serbest. */
export function resizeCrop(c: Rect, handle: string, dx: number, dy: number, aspect: number | null, W: number, H: number): Rect {
  let x0 = c.x, y0 = c.y, x1 = c.x + c.w, y1 = c.y + c.h
  if (handle.includes('w')) x0 = clamp(x0 + dx, 0, x1 - MIN)
  if (handle.includes('e')) x1 = clamp(x1 + dx, x0 + MIN, 1)
  if (handle.includes('n')) y0 = clamp(y0 + dy, 0, y1 - MIN)
  if (handle.includes('s')) y1 = clamp(y1 + dy, y0 + MIN, 1)
  if (aspect === null) return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }

  const k = (aspect * H) / W // normalize edilmiş en / boy
  const anchorX = handle.includes('w') ? 1 : handle.includes('e') ? 0 : 0.5
  const anchorY = handle.includes('n') ? 1 : handle.includes('s') ? 0 : 0.5
  const ax = c.x + c.w * anchorX
  const ay = c.y + c.h * anchorY
  let w = handle === 'n' || handle === 's' ? (y1 - y0) * k : x1 - x0
  const roomX = anchorX === 0.5 ? 2 * Math.min(ax, 1 - ax) : anchorX ? ax : 1 - ax
  const roomY = anchorY === 0.5 ? 2 * Math.min(ay, 1 - ay) : anchorY ? ay : 1 - ay
  w = Math.min(w, roomX, roomY * k)
  const h = w / k
  return { x: ax - w * anchorX, y: ay - h * anchorY, w, h }
}
