export type Adjust = {
  exposure: number
  contrast: number
  highlights: number
  shadows: number
  saturation: number
  warmth: number
  tint: number
  fade: number
  sharpen: number
  vignette: number
  grain: number
}

export const NO_ADJUST: Adjust = {
  exposure: 0, contrast: 0, highlights: 0, shadows: 0, saturation: 0,
  warmth: 0, tint: 0, fade: 0, sharpen: 0, vignette: 0, grain: 0,
}

/** Bir filtre ile onun üzerine yapılan elle ayarlar. */
export type Look = { filter: string; amount: number; adjust: Adjust }

export type Rect = { x: number; y: number; w: number; h: number }

/** Kaynağın nasıl kırpıldığı ve döndürüldüğü. `crop`, döndürülmüş görüntüde 0-1 arasıdır. */
export type Geometry = { crop: Rect; quarter: 0 | 1 | 2 | 3; flipH: boolean; flipV: boolean; straighten: number }

export type TextStyle = 'plain' | 'shadow' | 'box' | 'outline'

export type TextLayer = {
  id: string
  text: string
  font: string
  /** Karenin kısa kenarına oranla harf boyu. */
  size: number
  color: string
  style: TextStyle
  x: number
  y: number
  /** Videoda görünme aralığı, saniye. Fotoğrafta kullanılmaz. */
  start: number
  end: number
}

export type PhotoDoc = { mediaId: string; look: Look; geometry: Geometry; texts: TextLayer[] }

export type Fit = 'blur' | 'contain' | 'cover'

export type Clip = {
  id: string
  mediaId: string
  kind: 'video' | 'image'
  /** Kaynaktaki başlangıç ve bitiş, saniye. */
  in: number
  out: number
  speed: number
  volume: number
  look: Look
  fit: Fit
  quarter: 0 | 1 | 2 | 3
  flipH: boolean
  zoom: number
  focusX: number
  focusY: number
}

export type Music = { mediaId: string; volume: number; offset: number; fadeOut: boolean }

export type Aspect = '9:16' | '4:5' | '1:1' | '16:9'

export type VideoDoc = { aspect: Aspect; clips: Clip[]; texts: TextLayer[]; music: Music | null }

export type Doc = { mode: 'photo' | 'video'; photo: PhotoDoc | null; video: VideoDoc | null }

export const ASPECT_SIZE: Record<Aspect, [number, number]> = {
  '9:16': [1080, 1920],
  '4:5': [1080, 1350],
  '1:1': [1080, 1080],
  '16:9': [1920, 1080],
}

export const MIN_CLIP = 0.1

export const uid = () => Math.random().toString(36).slice(2, 10)
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export const newLook = (): Look => ({ filter: 'none', amount: 100, adjust: { ...NO_ADJUST } })
export const newGeometry = (): Geometry => ({
  crop: { x: 0, y: 0, w: 1, h: 1 }, quarter: 0, flipH: false, flipV: false, straighten: 0,
})

export const newText = (start = 0, end = 3): TextLayer => ({
  id: uid(), text: 'Yazın', font: 'Archivo Black', size: 0.09, color: '#ffffff', style: 'shadow',
  x: 0.5, y: 0.5, start, end,
})

export const newClip = (mediaId: string, kind: 'video' | 'image', duration: number): Clip => ({
  id: uid(), mediaId, kind, in: 0, out: duration, speed: 1, volume: 1, look: newLook(),
  fit: 'blur', quarter: 0, flipH: false, zoom: 1, focusX: 0.5, focusY: 0.5,
})

export function nearestAspect(w: number, h: number): Aspect {
  const r = Math.log(w / h)
  return (Object.keys(ASPECT_SIZE) as Aspect[]).reduce((best, a) => {
    const d = (k: Aspect) => Math.abs(Math.log(ASPECT_SIZE[k][0] / ASPECT_SIZE[k][1]) - r)
    return d(a) < d(best) ? a : best
  })
}
