import type { Clip, Eq, Overlay, VideoDoc } from '../model'
import { DUCK_RATE, duckCurve, gainAt, localTime, overlayEnd, place, sounds, videoLength, type Sound } from '../timeline'
import { drawFrame } from './compose'
import { PEAKS, peaksNow } from './listen'
import type { Media } from './media'
import { renderer } from './renderer'
import { voice } from './voices'

type Host = {
  doc: () => VideoDoc | null
  media: () => Record<string, Media>
  onTime: (t: number) => void
  onStop: () => void
}

type Playing = Sound & { visual: boolean }
const PRELOAD = 1.5
type Route = { voice: string; gain: GainNode; source: MediaElementAudioSourceNode; chain: AudioNode[] }
type Slot = { el: HTMLMediaElement; url: string; route?: Route }

let audio: AudioContext | null = null
/** Ses yükseltme veya ses efekti gerektiğinde öğenin sesi ses düğümlerinden geçirilir. */
function route(slot: Slot, id: string, eq?: Eq): Route {
  const key = `${id} ${eq ?? ''}`
  audio ??= new AudioContext()
  if (audio.state === 'suspended') void audio.resume()
  const r = (slot.route ??= { voice: '', gain: audio.createGain(), source: audio.createMediaElementSource(slot.el), chain: [] })
  if (r.voice === key) return r
  r.source.disconnect()
  for (const n of r.chain) n.disconnect()
  const fx = voice(audio, id, eq)
  r.voice = key
  r.chain = fx ? [fx.input, fx.output] : []
  if (fx) {
    r.source.connect(fx.input)
    fx.output.connect(r.gain)
  } else r.source.connect(r.gain)
  r.gain.connect(audio.destination)
  return r
}

/**
 * Zaman çizgisini canlı oynatır. Her klip, katman ve sesin kendi öğesi vardır; sıradakiler önceden
 * başa sarılır ki kesmelerde takılma olmasın. Oynarken saat, öndeki videodan okunur.
 */
export class Player {
  private els = new Map<string, Slot>()
  private t = 0
  private playing = false
  private last = 0
  private raf = 0
  private dirty = true
  private resync = true
  private duck: { doc: VideoDoc; whole: boolean; curve: Float32Array } | null = null

  constructor(private canvas: HTMLCanvasElement, private host: Host) {
    this.raf = requestAnimationFrame(this.tick)
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    for (const id of [...this.els.keys()]) this.drop(id)
  }

  private drop(id: string) {
    const { el, route: r } = this.els.get(id)!
    for (const n of r ? [r.source, r.gain, ...r.chain] : []) n.disconnect()
    el.pause()
    el.removeAttribute('src')
    el.load()
    this.els.delete(id)
  }

  invalidate() { this.dirty = true }

  seek(t: number) {
    this.t = t
    this.resync = true
    this.dirty = true
  }

  setPlaying(p: boolean) {
    this.playing = p
    this.last = performance.now()
    this.resync = true
  }

  private element(s: Playing): HTMLMediaElement | null {
    const m = this.host.media()[s.mediaId]
    if (!m) return null
    let slot = this.els.get(s.id)
    if (slot && slot.url !== m.url) {
      this.drop(s.id)
      slot = undefined
    }
    if (!slot) {
      const el = document.createElement(s.visual ? 'video' : 'audio')
      if (el instanceof HTMLVideoElement) el.playsInline = true
      el.preload = 'auto'
      el.src = m.url
      el.addEventListener('seeked', () => this.invalidate())
      el.addEventListener('loadeddata', () => this.invalidate())
      // Dışa aktarmada hız değişince ses perdesi de değişir; önizleme aynı duyulmalı.
      el.preservesPitch = false
      slot = { el, url: m.url }
      this.els.set(s.id, slot)
    }
    if (slot.el.playbackRate !== s.speed) slot.el.playbackRate = s.speed
    return slot.el
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick)
    const doc = this.host.doc()
    if (!doc) return
    const dt = Math.min(0.25, (now - this.last) / 1000)
    this.last = now
    const total = videoLength(doc)
    const audioOnly = new Set(doc.audio.map((a) => a.id))
    const all: Playing[] = sounds(doc).map((s) => ({ ...s, visual: !audioOnly.has(s.id) }))

    if (this.playing) {
      const before = this.t
      this.advance(all, dt)
      if (this.t >= total) {
        this.t = total
        this.playing = false
        this.host.onStop()
      }
      if (this.t !== before) this.host.onTime(this.t)
      this.dirty = true
    }
    this.sync(doc, all, total)
    if (this.dirty) this.draw(doc, total)
    this.resync = false
  }

  private advance(all: Playing[], dt: number) {
    const active = all.filter((s) => s.visual && this.t >= s.start && this.t < s.end)
    // Kareler gelmeden saat ilerlemez: görüntü ile ses birbirinden kopmaz.
    if (active.some((s) => {
      const el = this.els.get(s.id)?.el
      return !el || el.seeking || (el.readyState < 3 && !el.ended)
    })) return
    const lead = active.findLast((s) => s.start <= this.t && !this.els.get(s.id)!.el.ended)
    const el = lead && this.els.get(lead.id)!.el
    if (!lead || !el || el.paused || this.resync) {
      if (!this.resync) this.t += dt
      return
    }
    const t = lead.start + (el.currentTime - lead.in) / lead.speed
    // Öğenin saati geride kalırsa geri sarmaz, en fazla bir kare ileri gider.
    this.t = Math.max(this.t, Math.min(t, this.t + 0.1))
    if (this.t >= lead.end - 0.012) this.t = lead.end
  }

  /** Şu an başka bir sesin duyulup duyulmadığı, 0-1. */
  private others(doc: VideoDoc, all: Playing[], total: number) {
    if (!all.some((s) => s.duck)) return 0
    if (this.duck?.doc !== doc || !this.duck.whole) {
      const media = this.host.media()
      let whole = true
      const curve = duckCurve(all, (id) => {
        const m = media[id]
        if (!m?.hasAudio) return undefined
        const p = peaksNow(m)
        if (!p) whole = false
        return p
      }, PEAKS, total)
      this.duck = { doc, whole, curve }
    }
    return this.duck.curve[Math.floor(this.t * DUCK_RATE)] ?? 0
  }

  private sync(doc: VideoDoc, all: Playing[], total: number) {
    const others = this.others(doc, all, total)
    const near = new Set<string>()
    for (const s of all) {
      const inside = this.t >= s.start && this.t < s.end
      if (!inside && !(s.start > this.t && s.start - this.t < PRELOAD) && !(this.t >= total && s.end >= total)) continue
      near.add(s.id)
      const el = this.element(s)
      if (!el) continue
      const want = Math.min(localTime(s, s.start, this.t), Math.max(0, (el.duration || Infinity) - 0.03))
      const off = Math.abs(el.currentTime - want)
      const slot = this.els.get(s.id)!
      const gain = Math.max(0, gainAt(s, this.t)) * (1 - s.duck * others)
      if (slot.route || s.volume > 1 || s.voice !== 'none' || s.eq?.some((v) => v)) {
        route(slot, s.voice, s.eq).gain.gain.value = gain
        el.volume = 1
      } else el.volume = Math.min(1, gain)
      if (this.playing && inside) {
        if (el.paused) {
          if (off > 0.06 && !el.seeking) el.currentTime = want
          if (!el.ended) el.play().catch(() => {})
        } else if (!el.seeking && off > (this.resync ? 0.06 : 0.2)) el.currentTime = want
      } else {
        if (!el.paused) el.pause()
        if (!el.seeking && off > 0.015) el.currentTime = want
      }
    }
    for (const id of [...this.els.keys()]) if (!near.has(id)) this.drop(id)
  }

  private draw(doc: VideoDoc, total: number) {
    const ctx = this.canvas.getContext('2d')!
    const media = this.host.media()
    // Sonda durunca boş kare yerine son kare görünür.
    const t = Math.min(this.t, Math.max(0, total - 0.001))
    const ok = drawFrame(ctx, renderer(), doc, t, (item) => {
      const m = media[item.mediaId]
      if (!m) return null
      if (item.kind === 'image') return { source: m.preview!, width: m.width, height: m.height }
      const el = this.els.get(item.id)?.el
      return el instanceof HTMLVideoElement && el.readyState >= 2 ? { source: el, width: m.width, height: m.height } : null
    })
    // Hazır olmayan kare varsa ekranda önceki kalır; 'seeked' gelince yeniden denenir.
    if (ok) this.dirty = false
  }
}

export const startOf = (doc: VideoDoc, id: string) =>
  place(doc.clips).find((p) => p.clip.id === id)?.start ?? [...doc.overlays, ...doc.audio].find((o) => o.id === id)?.start ?? 0
export const endOf = (item: Clip | Overlay, doc: VideoDoc) =>
  'start' in item ? overlayEnd(item) : place(doc.clips).find((p) => p.clip.id === item.id)?.end ?? 0
