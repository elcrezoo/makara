import { create } from 'zustand'
import type { LiveTarget } from '../../electron/bridge'
import type { LiveState } from '../../electron/rtmp'
import { newText, uid, type Chroma, type TextLayer } from '../model'
import { TRANSITIONS } from '../engine/glsl'
import { applyStyle } from '../engine/textStyles'

export type Shape = 'none' | 'round' | 'circle'
export type Source = {
  id: string
  kind: 'screen' | 'window' | 'camera' | 'image' | 'color' | 'text' | 'web' | 'chat' | 'alert'
  name: string
  visible: boolean
  locked: boolean
  /** Merkez, karenin genişliğine ve yüksekliğine oranla. */
  x: number
  y: number
  /** Genişlik, karenin genişliğine oranla. */
  w: number
  opacity: number
  /** Ekran, pencere veya kameranın kimliği; resimde dosya yolu, web sayfasında adres, renk, sohbet ve bildirimde renk. */
  ref: string
  mirror: boolean
  shape: Shape
  filter: string
  chroma: Chroma
  /** Kenarlardan kesilen pay: sol, üst, sağ, alt. */
  crop: [number, number, number, number]
  rotation: number
  light: number
  contrast: number
  saturation: number
  /** Web sayfasının pencere boyutu ve üstüne eklenen CSS. */
  page: { w: number; h: number; css: string }
  /** Bildirimin sesi; boşsa sessiz. */
  sound: string
  /** `kind` yazıysa. */
  text?: TextLayer
}
export type Scene = { id: string; name: string; sources: Source[] }
export type Channel = { on: boolean; volume: number }
export type StudioDoc = {
  scenes: Scene[]
  current: string
  size: string
  fps: number
  kbps: number
  audioKbps: number
  encoder: 'auto' | 'gpu' | 'cpu'
  transition: string
  seconds: number
  /** Stüdyo modu: değişiklikler önce hazırlıkta görünür, geçiş yapınca yayına çıkar. */
  studio: boolean
  hotkeys: boolean
  chat: { twitch: string; kick: string; youtube: string }
  mic: Channel & { device: string; clean: boolean }
  system: Channel
}

const NO_CHROMA: Chroma = { on: false, color: '#00d040', similarity: 0.35, smooth: 0.2 }
export const newSource = (kind: Source['kind'], name: string, ref: string, change: Partial<Source> = {}): Source => ({
  id: uid(), kind, name, ref, visible: true, locked: false, x: 0.5, y: 0.5, w: 1, opacity: 1, mirror: false, shape: 'none', filter: 'none', chroma: { ...NO_CHROMA },
  crop: [0, 0, 0, 0], rotation: 0, light: 0, contrast: 0, saturation: 0, page: { w: 800, h: 600, css: '' }, sound: 'bildirim', ...change,
})
export function textSource(text: string, style: string, change: Partial<TextLayer> = {}) {
  const t = newText()
  applyStyle(t, style)
  Object.assign(t, { text }, change)
  return newSource('text', text, '', { text: t })
}

/** Yayının başı, arası ve sonu için hazır sahneler. */
export const READY: { name: string; about: string; make: () => Source[] }[] = [
  { name: 'Başlıyor', about: 'Yayından önce', make: () => [newSource('color', 'Zemin', '#0d2b2a'), textSource('BİRAZDAN BAŞLIYORUZ', 'golgeli', { size: 0.12, y: 0.46 }), textSource('Sohbette buluşalım', 'hap', { size: 0.045, y: 0.64 })] },
  { name: 'Mola', about: 'Ara verirken', make: () => [newSource('color', 'Zemin', '#2a1636'), textSource('Kısa bir mola', 'dergi', { size: 0.15, y: 0.47 }), textSource('Hemen dönüyorum', 'hap', { size: 0.045, y: 0.65 })] },
  { name: 'Kapanış', about: 'Yayın biterken', make: () => [newSource('color', 'Zemin', '#10131c'), textSource('İZLEDİĞİN İÇİN TEŞEKKÜRLER', 'sinema', { size: 0.12, y: 0.42 }), textSource('Takip etmeyi unutma', 'etiket', { size: 0.045, y: 0.7 })] },
]

const first: Scene = { id: 'ilk', name: 'Sahne 1', sources: [] }
const DEFAULTS: StudioDoc = {
  scenes: [first], current: 'ilk', size: '1920x1080', fps: 30, kbps: 6000, audioKbps: 160, encoder: 'auto', transition: 'fade', seconds: 0.4, studio: false, hotkeys: false,
  chat: { twitch: '', kick: '', youtube: '' },
  mic: { on: true, volume: 1, device: '', clean: true }, system: { on: true, volume: 1 },
}
const KEY = 'studyo'
function read(): StudioDoc {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<StudioDoc> | null
    if (d?.scenes?.length) {
      const scenes = d.scenes.map((s) => ({ ...s, sources: s.sources.map((x) => ({ ...newSource(x.kind, x.name, x.ref), ...x })) }))
      return { ...DEFAULTS, ...d, scenes, mic: { ...DEFAULTS.mic, ...d.mic }, system: { ...DEFAULTS.system, ...d.system }, chat: { ...DEFAULTS.chat, ...d.chat }, current: scenes.some((s) => s.id === d.current) ? d.current! : scenes[0].id }
    }
  } catch { /* bozuk kayıt baştan kurulur */ }
  return DEFAULTS
}

export type Recording = { state: 'starting' | 'on' | 'paused' | 'saving'; seconds: number; bytes: number; path: string }
export type Studio = {
  view: 'record' | 'live' | null
  doc: StudioDoc
  selected: string | null
  /** Stüdyo modunda yayında olan sahnenin, geçiş anındaki hâli. */
  program: Scene | null
  recording: Recording | null
  /** Son biten kaydın yolu. */
  saved: string | null
  live: Record<string, LiveState>
  liveSince: number
  targets: LiveTarget[]
  /** Açılamayan kaynakların nedeni; ses için 'mic' ve 'system'. */
  problems: Record<string, string>
  stats: { fps: number; dropped: number }
}
export const useStudio = create<Studio>(() => ({
  view: null, program: null, doc: read(), selected: null, recording: null, saved: null, live: {}, liveSince: 0, targets: [], problems: {}, stats: { fps: 0, dropped: 0 },
}))

let saving: ReturnType<typeof setTimeout> | undefined
export function editStudio(fn: (d: StudioDoc) => void) {
  const doc = structuredClone(useStudio.getState().doc)
  fn(doc)
  useStudio.setState({ doc })
  clearTimeout(saving)
  saving = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(useStudio.getState().doc)) } catch { /* depolama kapalı */ }
  }, 300)
}
export const sceneOf = (d: StudioDoc) => d.scenes.find((s) => s.id === d.current) ?? d.scenes[0]
export const editScene = (fn: (s: Scene) => void) => editStudio((d) => fn(sceneOf(d)))
export const editSource = (id: string, fn: (s: Source) => void) => editScene((s) => { const x = s.sources.find((v) => v.id === id); if (x) fn(x) })
export function addSource(s: Source) {
  editScene((x) => { x.sources.push(s) })
  useStudio.setState({ selected: s.id })
}
export const isLive = (live: Studio['live']) => Object.values(live).some((s) => s.state === 'connecting' || s.state === 'live' || s.state === 'retry')
/** Yayın içinde hızlı ve sorunsuz oynayan geçişler. */
const PICKED = ['slide', 'push', 'whip', 'zoom', 'glCrossWarp', 'glCrossZoom', 'glDoorway', 'glInsideCube', 'glSlashSplit', 'glGlitchDisplace', 'glPixelize', 'glHologram', 'glPaperTear', 'glInkBleed', 'glCurtains', 'glLiquidFill', 'glCapsules', 'glRingsWipe', 'glSwirl', 'glFilmBurn', 'glOverexposure']
export const LIVE_TRANSITIONS = [{ id: 'cut', name: 'Kesme' }, { id: 'fade', name: 'Erime' }, ...PICKED.flatMap((id) => TRANSITIONS.filter((t) => t.id === id).map((t) => ({ id, name: t.name })))]
export const SIZES = [
  { id: '3840x2160', name: '4K yatay' }, { id: '2560x1440', name: '1440p yatay' }, { id: '1920x1080', name: '1080p yatay' }, { id: '1280x720', name: '720p yatay' },
  { id: '1080x1920', name: '1080p dikey' }, { id: '720x1280', name: '720p dikey' }, { id: '1080x1080', name: 'Kare' },
]
/** Platformların önerdiği ya da kabul ettiği en iyi ayarlar. */
export const QUALITY: { id: string; name: string; set: Pick<StudioDoc, 'size' | 'fps' | 'kbps' | 'audioKbps'> }[] = [
  { id: 'twitch', name: 'Twitch, 1080p 60', set: { size: '1920x1080', fps: 60, kbps: 6000, audioKbps: 160 } },
  { id: 'kick', name: 'Kick, 1080p 60', set: { size: '1920x1080', fps: 60, kbps: 8000, audioKbps: 160 } },
  { id: 'youtube', name: 'YouTube, 1080p 60', set: { size: '1920x1080', fps: 60, kbps: 12000, audioKbps: 128 } },
  { id: 'hepsi', name: 'Üçü birden, 1080p 30', set: { size: '1920x1080', fps: 30, kbps: 6000, audioKbps: 160 } },
  { id: 'zayif', name: 'Yavaş internet, 720p 30', set: { size: '1280x720', fps: 30, kbps: 2500, audioKbps: 128 } },
  { id: 'kayit', name: 'Yüksek kaliteli kayıt, 1440p 60', set: { size: '2560x1440', fps: 60, kbps: 30000, audioKbps: 320 } },
]
export const outputSize = (d: Pick<StudioDoc, 'size'>) => d.size.split('x').map(Number) as [number, number]
