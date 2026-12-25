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
  enter: TextAnim
  exit: Anim
}

export type Anim = 'none' | 'fade' | 'rise' | 'pop' | 'slide'
/** Yazılar ayrıca harf harf veya kelime kelime gelebilir. */
export type TextAnim = Anim | 'type' | 'words'

export type PhotoDoc = { mediaId: string; look: Look; geometry: Geometry; texts: TextLayer[] }

export type Fit = 'blur' | 'contain' | 'cover'

export type TransitionKind = 'none' | 'dissolve' | 'black' | 'white' | 'slide' | 'push' | 'wipe' | 'zoom'
/** Klibe bir önceki klipten nasıl geçildiği. Süre boyunca iki klip üst üste oynar. */
export type Transition = { kind: TransitionKind; duration: number }

export type Motion = 'none' | 'in' | 'out' | 'left' | 'right'

/** Kaynaktan alınan bölüm ve görünümü: ana klip ile üst katmanın ortak yanı. */
type Visual = {
  id: string
  mediaId: string
  kind: 'video' | 'image'
  /** Kaynaktaki başlangıç ve bitiş, saniye. */
  in: number
  out: number
  speed: number
  volume: number
  look: Look
  quarter: 0 | 1 | 2 | 3
  flipH: boolean
}

export type Clip = Visual & {
  fit: Fit
  zoom: number
  focusX: number
  focusY: number
  motion: Motion
  transition: Transition
}

/** Ana görüntünün üstünde, istenen anda ve yerde duran video, fotoğraf veya sahne. */
export type Overlay = Visual & {
  start: number
  x: number
  y: number
  /** 1: kareye tam sığan boy. */
  scale: number
  rotation: number
  opacity: number
  enter: Anim
  exit: Anim
}

export type AudioItem = {
  id: string
  mediaId: string
  start: number
  in: number
  out: number
  volume: number
  fadeIn: number
  fadeOut: number
}

/** HTML ile yazılmış hareketli sahne. Kliplerde ve katmanlarda `mediaId` olarak kendi kimliğiyle geçer. */
export type Scene = { id: string; name: string; html: string; vars: Record<string, string>; duration: number }

export type Aspect = '9:16' | '4:5' | '1:1' | '16:9'

export type VideoDoc = { aspect: Aspect; clips: Clip[]; overlays: Overlay[]; texts: TextLayer[]; audio: AudioItem[]; scenes: Record<string, Scene> }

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
  x: 0.5, y: 0.5, start, end, enter: 'none', exit: 'none',
})

const visual = (mediaId: string, kind: 'video' | 'image', duration: number): Visual => ({
  id: uid(), mediaId, kind, in: 0, out: duration, speed: 1, volume: 1, look: newLook(), quarter: 0, flipH: false,
})

export const newClip = (mediaId: string, kind: 'video' | 'image', duration: number): Clip => ({
  ...visual(mediaId, kind, duration), fit: 'blur', zoom: 1, focusX: 0.5, focusY: 0.5, motion: 'none', transition: { kind: 'none', duration: 0.6 },
})

export const newOverlay = (mediaId: string, kind: 'video' | 'image', duration: number, start: number, scale = 0.5): Overlay => ({
  ...visual(mediaId, kind, duration), start, x: 0.5, y: 0.5, scale, rotation: 0, opacity: 1, enter: 'none', exit: 'none',
})

export const newAudio = (mediaId: string, start: number, duration: number, volume = 0.6): AudioItem => ({
  id: uid(), mediaId, start, in: 0, out: duration, volume, fadeIn: 0, fadeOut: 1.5,
})

export const newVideo = (aspect: Aspect): VideoDoc => ({ aspect, clips: [], overlays: [], texts: [], audio: [], scenes: {} })

/** Eski sürümle kaydedilmiş çalışmaları bugünkü yapıya getirir. */
export function upgradeDoc(d: Doc): Doc {
  const text = (t: TextLayer): TextLayer => ({ ...t, enter: t.enter ?? 'none', exit: t.exit ?? 'none' })
  const v = d.video as (VideoDoc & { music?: { mediaId: string; volume: number; offset: number; fadeOut: boolean } | null }) | null
  if (d.photo) d.photo.texts = d.photo.texts.map(text)
  if (v) {
    const { music, ...rest } = v
    const audio = v.audio ?? (music
      ? [{ ...newAudio(music.mediaId, 0, music.offset + 3600, music.volume), in: music.offset, fadeOut: music.fadeOut ? 1.5 : 0 }] : [])
    d.video = {
      ...newVideo(v.aspect), ...rest, audio, texts: v.texts.map(text),
      clips: v.clips.map((c) => ({ ...newClip(c.mediaId, c.kind, c.out), ...c })),
    }
  }
  return d
}

export function nearestAspect(w: number, h: number): Aspect {
  const r = Math.log(w / h)
  return (Object.keys(ASPECT_SIZE) as Aspect[]).reduce((best, a) => {
    const d = (k: Aspect) => Math.abs(Math.log(ASPECT_SIZE[k][0] / ASPECT_SIZE[k][1]) - r)
    return d(a) < d(best) ? a : best
  })
}
