import type { Clip, VideoDoc } from '../model'
import { clipAt, place, sourceTime, videoLength, type Placed } from '../timeline'
import { drawClip, drawTexts } from './compose'
import type { Media } from './media'
import { renderer } from './renderer'

type Host = {
  doc: () => VideoDoc | null
  media: () => Record<string, Media>
  onTime: (t: number) => void
  onStop: () => void
}

/**
 * Zaman çizgisini canlı oynatır. Her klibin kendi video öğesi vardır; sıradaki klip önceden
 * başa sarılır ki kesmelerde takılma olmasın. Oynarken saat, ekrandaki videodan okunur.
 */
export class Player {
  private els = new Map<string, HTMLVideoElement>()
  private music: HTMLAudioElement | null = null
  private musicId = ''
  private t = 0
  private playing = false
  private last = 0
  private raf = 0
  private dirty = true
  private resync = true
  private activeId = ''

  constructor(private canvas: HTMLCanvasElement, private host: Host) {
    this.raf = requestAnimationFrame(this.tick)
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    for (const el of this.els.values()) this.release(el)
    this.els.clear()
    if (this.music) this.release(this.music)
  }

  private release(el: HTMLMediaElement) {
    el.pause()
    el.removeAttribute('src')
    el.load()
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

  private element(clip: Clip): HTMLVideoElement | null {
    const m = this.host.media()[clip.mediaId]
    if (!m || clip.kind !== 'video') return null
    let el = this.els.get(clip.id)
    if (!el) {
      el = document.createElement('video')
      el.playsInline = true
      el.preload = 'auto'
      el.src = m.url
      el.addEventListener('seeked', () => this.invalidate())
      el.addEventListener('loadeddata', () => this.invalidate())
      this.els.set(clip.id, el)
    }
    // Dışa aktarmada hız değişince ses perdesi de değişir; önizleme aynı duyulmalı.
    el.preservesPitch = false
    el.playbackRate = clip.speed
    el.volume = clip.volume
    return el
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick)
    const doc = this.host.doc()
    if (!doc?.clips.length) {
      if (this.dirty) this.canvas.getContext('2d')!.clearRect(0, 0, this.canvas.width, this.canvas.height)
      this.dirty = false
      for (const el of this.els.values()) el.pause()
      this.music?.pause()
      return
    }
    const dt = Math.min(0.25, (now - this.last) / 1000)
    this.last = now
    const total = videoLength(doc)
    let p = clipAt(doc.clips, this.t)!

    if (this.playing) {
      const before = this.t
      this.advance(p, dt)
      if (this.t >= total) {
        this.t = total
        this.playing = false
        this.host.onStop()
      }
      p = clipAt(doc.clips, this.t)!
      if (this.t !== before) this.host.onTime(this.t)
      this.dirty = true
    }
    const waiting = this.syncVideos(doc, p)
    this.syncMusic(doc, total, waiting)
    if (this.dirty) this.draw(doc, p)
    this.resync = false
  }

  private advance(p: Placed, dt: number) {
    const el = this.els.get(p.clip.id)
    if (p.clip.kind === 'image' || !el) {
      this.t += dt
      return
    }
    if (this.resync || p.clip.id !== this.activeId) return
    if (el.ended) this.t = p.end
    else if (!el.paused && !el.seeking && el.readyState >= 3) {
      const t = p.start + (el.currentTime - p.clip.in) / p.clip.speed
      this.t = Math.max(p.start, t >= p.end - 0.01 ? p.end : t)
    }
  }

  /** Videoları bulunduğumuz ana getirir. Aktif video henüz hazır değilse true döner. */
  private syncVideos(doc: VideoDoc, p: Placed): boolean {
    const near = new Set(doc.clips.slice(Math.max(0, p.index - 1), p.index + 3).map((c) => c.id))
    for (const [id, el] of this.els) {
      if (!near.has(id)) {
        this.release(el)
        this.els.delete(id)
      } else if (id !== p.clip.id && !el.paused) el.pause()
    }
    const next = doc.clips[p.index + 1]
    const nextEl = next && this.element(next)
    if (nextEl && !nextEl.seeking && Math.abs(nextEl.currentTime - next.in) > 0.03) nextEl.currentTime = next.in

    const el = this.element(p.clip)
    const changed = this.activeId !== p.clip.id
    this.activeId = p.clip.id
    if (!el) return false
    const want = Math.min(sourceTime(p, this.t), Math.max(0, (el.duration || Infinity) - 0.03))
    const off = Math.abs(el.currentTime - want)
    if (this.playing) {
      if ((this.resync || changed) && off > 0.06) el.currentTime = want
      if (el.paused && !el.ended) el.play().catch(() => {})
    } else {
      if (!el.paused) el.pause()
      if (!el.seeking && off > 0.015) el.currentTime = want
    }
    return el.seeking || el.readyState < 3
  }

  private syncMusic(doc: VideoDoc, total: number, waiting: boolean) {
    const m = doc.music && this.host.media()[doc.music.mediaId]
    if (!doc.music || !m) {
      this.music?.pause()
      return
    }
    if (!this.music || this.musicId !== m.id) {
      if (this.music) this.release(this.music)
      this.music = new Audio(m.url)
      this.musicId = m.id
    }
    const a = this.music
    const want = this.t + doc.music.offset
    a.volume = doc.music.volume * musicGain(this.t, total, doc.music.fadeOut)
    const on = this.playing && !waiting && want < m.duration
    if (on) {
      if (this.resync || Math.abs(a.currentTime - want) > 0.25) a.currentTime = want
      if (a.paused) a.play().catch(() => {})
    } else if (!a.paused) a.pause()
  }

  private draw(doc: VideoDoc, p: Placed) {
    const ctx = this.canvas.getContext('2d')!
    const m = this.host.media()[p.clip.mediaId]
    if (!m) return
    const seed = Math.floor(this.t * 24) % 97
    if (p.clip.kind === 'image') drawClip(ctx, renderer(), p.clip, m.preview!, m.width, m.height, seed)
    else {
      const el = this.els.get(p.clip.id)
      // Kare hazır değilse ekranda son kare kalır; 'seeked' gelince yeniden çizilir.
      if (!el || el.readyState < 2) return
      drawClip(ctx, renderer(), p.clip, el, m.width, m.height, seed)
    }
    drawTexts(ctx, doc.texts, Math.min(this.t, videoLength(doc) - 0.001))
    this.dirty = false
  }
}

export const MUSIC_FADE = 1.5
export const musicGain = (t: number, total: number, fade: boolean) =>
  fade ? Math.min(1, Math.max(0, (total - t) / Math.min(MUSIC_FADE, total))) : 1

export const startOf = (clips: Clip[], id: string) => place(clips).find((p) => p.clip.id === id)?.start ?? 0
