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
export type Look = { filter: string; amount: number; adjust: Adjust; grade?: Grade }

export type Point = [number, number]
/** Tekerlekte rengin yönü (x, y) ve parlaklık, hepsi -1..1. */
export type Wheel = [number, number, number]
export const HUES = [
  { id: 'red', name: 'Kırmızı', at: 0 }, { id: 'orange', name: 'Turuncu', at: 30 }, { id: 'yellow', name: 'Sarı', at: 58 }, { id: 'green', name: 'Yeşil', at: 120 },
  { id: 'aqua', name: 'Turkuaz', at: 180 }, { id: 'blue', name: 'Mavi', at: 225 }, { id: 'purple', name: 'Mor', at: 275 }, { id: 'pink', name: 'Pembe', at: 320 },
] as const
/** Ayrıntılı renk: eğriler, tekerlekler, renk bazında ton, doygunluk ve parlaklık (-100..100) ile LUT. */
export type Grade = {
  curves: { rgb: Point[]; r: Point[]; g: Point[]; b: Point[] }
  wheels: { low: Wheel; mid: Wheel; high: Wheel }
  hsl: Partial<Record<(typeof HUES)[number]['id'], [number, number, number]>>
  lut: { name: string; size: number; data: string } | null
  lutAmount: number
}
const LINE = (): Point[] => [[0, 0], [1, 1]]
export const newGrade = (): Grade => ({
  curves: { rgb: LINE(), r: LINE(), g: LINE(), b: LINE() }, wheels: { low: [0, 0, 0], mid: [0, 0, 0], high: [0, 0, 0] }, hsl: {}, lut: null, lutAmount: 100,
})

export type Rect = { x: number; y: number; w: number; h: number }

/** Kaynağın nasıl kırpıldığı ve döndürüldüğü. `crop`, döndürülmüş görüntüde 0-1 arasıdır. */
export type Geometry = { crop: Rect; quarter: 0 | 1 | 2 | 3; flipH: boolean; flipV: boolean; straighten: number }

export type Ease = 'linear' | 'smooth' | 'in' | 'out' | 'back' | 'bounce' | 'elastic' | 'hold'
/** Anahtar kare: öğenin başından `t` saniye sonra alanların aldığı değerler. */
export type Key = { t: number; ease: Ease; v: Record<string, number> }

export type TextStyle = {
  /** Boşsa düz renk; doluysa yukarıdan aşağıya (açıya göre) renk geçişi. */
  gradient: string[]
  angle: number
  strokes: { color: string; width: number }[]
  shadow: { color: string; blur: number; x: number; y: number } | null
  glow: { color: string; size: number } | null
  box: { color: string; opacity: number; round: number; pad: number } | null
  /** Kabartma derinliği. */
  depth: { color: string; size: number } | null
}

export type TextLayer = {
  id: string
  text: string
  font: string
  /** Karenin kısa kenarına oranla harf boyu. */
  size: number
  color: string
  style: TextStyle
  align: 'left' | 'center' | 'right'
  /** Harf arası, harf boyuna oranla. */
  spacing: number
  lineHeight: number
  /** -100..100: yazıyı aşağı veya yukarı kemer yapar. */
  curve: number
  upper: boolean
  x: number
  y: number
  rotation: number
  opacity: number
  /** Videoda görünme aralığı, saniye. Fotoğrafta kullanılmaz. */
  start: number
  end: number
  enter: string
  exit: string
  loop: string
  /** Söylenen kelimenin rengi; boşsa vurgu yok. */
  highlight: string
  /** Kelimelerin söylenme anları, başlangıca göre saniye. */
  words: { t: number; d: number }[]
  keys: Key[]
}

export type Effect = { id: string; amount: number }
export type Chroma = { on: boolean; color: string; similarity: number; smooth: number }
export type Mask = { kind: 'none' | 'circle' | 'rect' | 'split' | 'band' | 'heart' | 'star'; size: number; feather: number; round: number; rotation: number; invert: boolean }
export type Blend = 'normal' | 'screen' | 'multiply' | 'overlay' | 'lighten' | 'darken' | 'add' | 'difference' | 'blur' | 'pixel' | 'adjust'

/** Bütün görüntünün üstüne çizilen çerçeve. */
export type Border = { id: string; color: string } | null

/** İzleyene ne kadar kaldığını gösteren çubuk. */
export type Bar = { color: string; top: boolean; size: number } | null

/** Fotoğrafa elle çizilen hat. Noktalar 0-1 arası, kalınlık kısa kenara oranla. */
export type Stroke = {
  kind: 'pen' | 'marker' | 'neon' | 'pixel' | 'heal' | 'clone'
  color: string
  size: number
  points: [number, number][]
  /** Leke silme ve klonlamada, kopyalanan yerin uzaklığı (0-1). */
  from?: [number, number]
}

/** Saydam fotoğrafın arkası: renkler (iki renkse geçişli) veya başka bir fotoğraf. */
export type Backdrop = { colors: string[]; mediaId?: string; blur?: number } | null

export type PhotoDoc = { mediaId: string; look: Look; geometry: Geometry; effects: Effect[]; strokes: Stroke[]; layers: Overlay[]; backdrop: Backdrop; original?: string; texts: TextLayer[]; frame: Border }

export type Eq = [number, number, number]
export type Fit = 'blur' | 'contain' | 'cover'

/** Klibe bir önceki klipten nasıl geçildiği. Süre boyunca iki klip üst üste oynar. */
export type Transition = { kind: string; duration: number }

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
  /** Ses efekti. */
  voice: string
  /** Kalın, orta ve ince sesler, desibel. */
  eq?: Eq
  look: Look
  quarter: 0 | 1 | 2 | 3
  flipH: boolean
  effects: Effect[]
  chroma: Chroma
  mask: Mask
  keys: Key[]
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
  blend: Blend
  enter: string
  exit: string
}

export type AudioItem = {
  id: string
  mediaId: string
  start: number
  in: number
  out: number
  volume: number
  voice: string
  eq?: Eq
  fadeIn: number
  fadeOut: number
  /** Başka bir ses duyulurken ne kadar kısılacağı, 0-1. */
  duck: number
  /** Ritim vuruşları, kaynaktaki saniyeler. */
  beats: number[]
}

/** HTML ile yazılmış hareketli sahne. Kliplerde ve katmanlarda `mediaId` olarak kendi kimliğiyle geçer. */
export type Scene = { id: string; name: string; html: string; vars: Record<string, string>; duration: number }

export type Aspect = '9:16' | '4:5' | '1:1' | '16:9'

export type VideoDoc = { aspect: Aspect; clips: Clip[]; overlays: Overlay[]; texts: TextLayer[]; audio: AudioItem[]; scenes: Record<string, Scene>; library: string[]; frame: Border; bar: Bar }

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

export const PLAIN_STYLE: TextStyle = { gradient: [], angle: 90, strokes: [], shadow: null, glow: null, box: null, depth: null }
const SOFT_SHADOW = { color: '#000000', blur: 0.22, x: 0, y: 0.04 }

export const newText = (start = 0, end = 3): TextLayer => ({
  id: uid(), text: 'Yazın', font: 'Archivo Black', size: 0.09, color: '#ffffff', style: { ...PLAIN_STYLE, shadow: SOFT_SHADOW },
  align: 'center', spacing: 0, lineHeight: 1.15, curve: 0, upper: false, x: 0.5, y: 0.5, rotation: 0, opacity: 1, start, end,
  enter: 'none', exit: 'none', loop: 'none', highlight: '', words: [], keys: [],
})

const NO_CHROMA: Chroma = { on: false, color: '#00d040', similarity: 0.35, smooth: 0.2 }
const NO_MASK: Mask = { kind: 'none', size: 0.9, feather: 0, round: 0.2, rotation: 0, invert: false }

const visual = (mediaId: string, kind: 'video' | 'image', duration: number): Visual => ({
  id: uid(), mediaId, kind, in: 0, out: duration, speed: 1, volume: 1, voice: 'none', look: newLook(), quarter: 0, flipH: false,
  effects: [], chroma: { ...NO_CHROMA }, mask: { ...NO_MASK }, keys: [],
})

export const newClip = (mediaId: string, kind: 'video' | 'image', duration: number): Clip => ({
  ...visual(mediaId, kind, duration), fit: 'blur', zoom: 1, focusX: 0.5, focusY: 0.5, motion: 'none', transition: { kind: 'none', duration: 0.6 },
})

export const newOverlay = (mediaId: string, kind: 'video' | 'image', duration: number, start: number, scale = 0.5): Overlay => ({
  ...visual(mediaId, kind, duration), start, x: 0.5, y: 0.5, scale, rotation: 0, opacity: 1, blend: 'normal', enter: 'none', exit: 'none',
})

export const newAudio = (mediaId: string, start: number, duration: number, volume = 0.6): AudioItem => ({
  id: uid(), mediaId, start, in: 0, out: duration, volume, voice: 'none', fadeIn: 0, fadeOut: 1.5, duck: 0, beats: [],
})

export const newVideo = (aspect: Aspect): VideoDoc => ({ aspect, clips: [], overlays: [], texts: [], audio: [], scenes: {}, library: [], frame: null, bar: null })

/** Eski sürümle kaydedilmiş çalışmaları bugünkü yapıya getirir. */
export function upgradeDoc(d: Doc): Doc {
  const text = (t: TextLayer): TextLayer => {
    const old = t.style as unknown
    const style: TextStyle = typeof old !== 'string' ? { ...PLAIN_STYLE, ...t.style } : {
      ...PLAIN_STYLE,
      shadow: old === 'shadow' ? SOFT_SHADOW : null,
      strokes: old === 'outline' ? [{ color: '#000000', width: 0.08 }] : [],
      box: old === 'box' ? { color: parseInt(t.color.slice(1), 16) > 0x808080 ? '#000000' : '#ffffff', opacity: 0.8, round: 0, pad: 0.28 } : null,
    }
    return { ...newText(), ...t, style }
  }
  const v = d.video as (VideoDoc & { music?: { mediaId: string; volume: number; offset: number; fadeOut: boolean } | null }) | null
  if (d.photo) Object.assign(d.photo, { texts: d.photo.texts.map(text), effects: d.photo.effects ?? [], strokes: d.photo.strokes ?? [], layers: d.photo.layers ?? [], backdrop: d.photo.backdrop ?? null, frame: d.photo.frame ?? null })
  if (v) {
    const { music, ...rest } = v
    const audio = v.audio ?? (music
      ? [{ ...newAudio(music.mediaId, 0, music.offset + 3600, music.volume), in: music.offset, fadeOut: music.fadeOut ? 1.5 : 0 }] : [])
    d.video = {
      ...newVideo(v.aspect), ...rest, audio: audio.map((a) => ({ ...newAudio(a.mediaId, a.start, a.out), ...a })), texts: v.texts.map(text),
      clips: v.clips.map((c) => ({ ...newClip(c.mediaId, c.kind, c.out), ...c })),
      overlays: (v.overlays ?? []).map((o) => ({ ...newOverlay(o.mediaId, o.kind, o.out, o.start), ...o })),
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
