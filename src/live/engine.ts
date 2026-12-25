import { Fx } from '../engine/fx'
import { Renderer } from '../engine/renderer'
import { drawText, loadFonts } from '../engine/text'
import { newGeometry, newLook } from '../model'
import { usePrefs } from '../prefs'
import { AUDIO_KBPS, Encoder, Recorder, type Sink } from './encoder'
import { Mixer, RATE } from './audio'
import { Captures } from './captures'
import { isLive, outputSize, sceneOf, useStudio, type Scene, type Source } from './state'

const get = useStudio.getState
const set = useStudio.setState
const FADE = 0.35

/** Pencere arkada veya küçültülmüşken de şaşmayan saat: tarayıcı, işçinin zamanlayıcısını yavaşlatmaz. */
function ticker(fps: number, fn: () => void) {
  const url = URL.createObjectURL(new Blob([`let n=0;const t0=performance.now();(function f(){postMessage(0);n=Math.max(n+1,Math.floor((performance.now()-t0)*${fps}/1000));setTimeout(f,Math.max(0,t0+n*1000/${fps}-performance.now()))})()`], { type: 'text/javascript' }))
  const w = new Worker(url)
  URL.revokeObjectURL(url)
  w.onmessage = fn
  return () => w.terminate()
}

class Engine {
  readonly canvas = document.createElement('canvas')
  private ctx = this.canvas.getContext('2d', { alpha: false })!
  private old = document.createElement('canvas')
  readonly mixer = new Mixer()
  private captures = new Captures()
  private gl: Renderer | null = null
  private fx: Fx | null = null
  private encoder: Encoder | null = null
  private making: Promise<Encoder> | null = null
  private stopTick = () => {}
  private unsubscribe: () => void
  private shown = ''
  private fadeFrom = 0
  private fps = 0
  private counted = { frames: 0, at: performance.now() }
  recorder: Recorder | null = null
  liveSink: Sink | null = null

  constructor() {
    void this.mixer.start().catch(() => set((s) => ({ problems: { ...s.problems, mic: 'Ses karıştırıcı başlatılamadı.' } })))
    this.mixer.onBlock = (at, data) => this.encoder?.block(at, data)
    this.apply()
    this.unsubscribe = useStudio.subscribe((s, p) => { if (s.doc !== p.doc) this.apply() })
  }

  private apply() {
    const { doc } = get()
    const [w, h] = outputSize(doc)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    if (this.fps !== doc.fps) {
      this.fps = doc.fps
      this.stopTick()
      this.stopTick = ticker(doc.fps, () => this.tick())
    }
    this.captures.sync(doc.scenes.flatMap((s) => s.sources), doc.fps)
    this.mixer.sync()
    void loadFonts(doc.scenes.flatMap((s) => s.sources.flatMap((x) => (x.text ? [x.text] : []))))
  }

  retry(s: Source) {
    this.captures.retry(s)
    this.apply()
  }
  sizeOf(s: Source): [number, number] {
    const f = this.captures.get(s)
    return f ? [f.width, f.height] : [16, 9]
  }

  private tick() {
    const { doc } = get()
    const { ctx, canvas } = this
    const now = this.mixer.ctx.currentTime
    const scene = sceneOf(doc)
    if (scene.id !== this.shown) {
      if (this.shown && doc.transition === 'fade') {
        this.old.width = canvas.width
        this.old.height = canvas.height
        this.old.getContext('2d')!.drawImage(canvas, 0, 0)
        this.fadeFrom = now
      } else this.fadeFrom = -1
      this.shown = scene.id
    }
    this.draw(scene)
    const p = this.fadeFrom < 0 ? 1 : (now - this.fadeFrom) / FADE
    if (p < 1) {
      ctx.globalAlpha = 1 - p
      ctx.drawImage(this.old, 0, 0)
      ctx.globalAlpha = 1
    }
    this.encoder?.frame(canvas, now)
    this.count()
  }

  private count() {
    const c = this.counted
    c.frames++
    const ms = performance.now() - c.at
    if (ms < 1000) return
    set({ stats: { fps: Math.round((c.frames * 1000) / ms), dropped: this.encoder?.dropped ?? 0 } })
    this.counted = { frames: 0, at: performance.now() }
    const r = this.recorder
    if (r) set((s) => (s.recording ? { recording: { ...s.recording, seconds: r.seconds, bytes: r.bytes } } : {}))
  }

  private draw(scene: Scene) {
    const { ctx } = this
    const { width: W, height: H } = this.canvas
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
    for (const s of scene.sources) {
      if (!s.visible) continue
      if (s.kind === 'color') {
        ctx.globalAlpha = s.opacity
        ctx.fillStyle = s.ref
        ctx.fillRect(0, 0, W, H)
        ctx.globalAlpha = 1
      } else if (s.text) drawText(ctx, W, H, { ...s.text, opacity: s.opacity })
      else this.drawImage(s)
    }
  }

  private drawImage(s: Source) {
    const f = this.captures.get(s)
    if (!f) return
    const { ctx } = this
    const { width: W, height: H } = this.canvas
    const w = s.w * W
    const h = (w * f.height) / f.width
    let img: CanvasImageSource = f.source
    if (s.chroma.on || s.filter !== 'none') {
      const k = Math.min(1, w / f.width)
      this.gl ??= new Renderer()
      const out = this.gl.render(f.source, f.width, f.height, Math.max(1, Math.round(f.width * k)), Math.max(1, Math.round(f.height * k)), GEOMETRY, { ...newLook(), filter: s.filter })
      img = s.chroma.on ? (this.fx ??= new Fx()).apply(out, { chroma: s.chroma, effects: [] }, 0) : out
    }
    ctx.save()
    ctx.globalAlpha = s.opacity
    ctx.translate(s.x * W, s.y * H)
    if (s.shape !== 'none') {
      const d = Math.min(w, h)
      ctx.beginPath()
      if (s.shape === 'circle') ctx.arc(0, 0, d / 2, 0, Math.PI * 2)
      else ctx.roundRect(-w / 2, -h / 2, w, h, d * 0.08)
      ctx.clip()
    }
    if (s.mirror) ctx.scale(-1, 1)
    ctx.drawImage(img, -w / 2, -h / 2, w, h)
    ctx.restore()
  }

  /** Sıkıştırıcı ilk ihtiyaçta açılır, kayıt ve yayın bitince kapanır. */
  encode(): Promise<Encoder> {
    if (this.making) return this.making
    const { doc } = get()
    const [w, h] = outputSize(doc)
    this.making = Encoder.create(w, h, doc.fps, doc.kbps, (e) => crash(e)).then((e) => (this.encoder = e))
    this.making.catch(() => { this.making = null })
    return this.making
  }
  async release() {
    if (!this.encoder || this.encoder.used) return
    const e = this.encoder
    this.encoder = null
    this.making = null
    await e.close()
  }

  close() {
    this.unsubscribe()
    this.stopTick()
    this.captures.close()
    this.mixer.close()
  }
}
const GEOMETRY = newGeometry()

let engine: Engine | null = null
export const studioEngine = () => engine

const busy = () => {
  const { recording, live } = get()
  return [isLive(live) && 'Yayın', recording && 'Kayıt'].filter(Boolean).join(' ve ')
}
/** Ekranın açık olduğu, kayıt veya yayının sürdüğü sürece çalışır; yoksa kamera ve mikrofon bırakılır. */
export function keepStudio() {
  const need = !!get().view || !!busy()
  if (need) engine ??= new Engine()
  else if (engine) {
    engine.close()
    engine = null
  }
  void window.desktop?.setBusy(busy())
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']*': (Error: )?/, '')
let onError: (text: string) => void = () => {}
export const whenStudioFails = (fn: (text: string) => void) => { onError = fn }

let crashing = false
function crash(e: Error) {
  if (crashing) return
  crashing = true
  onError(`Görüntü veya ses hazırlanamadı: ${message(e)}`)
  void Promise.allSettled([stopRecording(), stopLive()]).then(() => { crashing = false })
}

// --- Kayıt -----------------------------------------------------------------------

export async function startRecording() {
  if (get().recording) return
  set({ recording: { state: 'starting', seconds: 0, bytes: 0, path: '' }, saved: null })
  keepStudio()
  const en = engine!
  try {
    const enc = await en.encode()
    const { id, path } = await window.desktop!.recOpen(usePrefs.getState().folder)
    const r = new Recorder(id, get().doc.fps, (e) => {
      if (en.recorder !== r) return
      onError(`Kayıt durdu, dosyaya yazılamadı: ${message(e)}`)
      void stopRecording()
    })
    en.recorder = r
    enc.add(r)
    set({ recording: { state: 'on', seconds: 0, bytes: 0, path } })
  } catch (e) {
    set({ recording: null })
    onError(message(e))
    await en.release()
    keepStudio()
  }
}

export function pauseRecording() {
  const r = engine?.recorder
  if (!r) return
  r.paused = !r.paused
  if (!r.paused) void engine!.encode().then((e) => e.add(r))
  set((s) => (s.recording ? { recording: { ...s.recording, state: r.paused ? 'paused' : 'on' } } : {}))
}

export async function stopRecording() {
  const en = engine
  const r = en?.recorder
  const rec = get().recording
  if (!en || !r || !rec) return
  en.recorder = null
  set({ recording: { ...rec, state: 'saving' } })
  const enc = await en.encode()
  enc.remove(r)
  let saved: string | null = rec.path
  try { await r.stop() } catch (e) {
    onError(`Kaydın sonu yazılamadı: ${message(e)}`)
    if (!r.bytes) saved = null
  }
  set({ recording: null, saved })
  await en.release()
  keepStudio()
}

// --- Yayın -----------------------------------------------------------------------

export async function startLive() {
  const { targets, doc, live } = get()
  const ids = targets.filter((t) => t.on && t.hasKey).map((t) => t.id)
  if (isLive(live)) return
  if (!ids.length) return onError('Önce en az bir platform aç ve yayın anahtarını gir.')
  set({ live: Object.fromEntries(ids.map((id) => [id, { state: 'connecting' as const }])), liveSince: Date.now() })
  keepStudio()
  const en = engine!
  try {
    const enc = await en.encode()
    // Tanım, ilk kare ve ses sıkıştırılınca belli olur; bağlantı ondan sonra kurulur.
    const sink: Sink = {
      video: (p) => window.desktop!.livePacket({ kind: 'video', key: p.type === 'key', ms: Math.round(p.timestamp * 1000), data: p.data }),
      audio: (p) => window.desktop!.livePacket({ kind: 'audio', key: false, ms: Math.round(p.timestamp * 1000), data: p.data }),
    }
    en.liveSink = sink
    enc.add(sink)
    const head = await enc.ready
    if (en.liveSink !== sink) return
    const [width, height] = outputSize(doc)
    await window.desktop!.liveStart(ids, { width, height, fps: doc.fps, videoKbps: doc.kbps, audioKbps: AUDIO_KBPS, sampleRate: RATE, ...head })
  } catch (e) {
    onError(message(e))
    await stopLive()
  }
}

export async function stopLive() {
  const en = engine
  await window.desktop?.liveStop()
  set({ live: {} })
  if (en?.liveSink) {
    const sink = en.liveSink
    en.liveSink = null
    ;(await en.encode()).remove(sink)
    await en.release()
  }
  keepStudio()
}

export function listenStudio() {
  if (!window.desktop) return
  window.desktop.onLive((id, s) => {
    const { live } = get()
    if (!(id in live)) return
    const next = { ...live, [id]: s.state === 'live' && live[id].state === 'live' ? { ...live[id], ...s } : s }
    set({ live: next })
    // Bütün platformlar hatayla bittiyse yayın da bitmiştir; nedenleri ekranda kalır.
    if (!isLive(next) && engine?.liveSink) {
      const failed = Object.fromEntries(Object.entries(next).filter(([, x]) => x.state === 'error'))
      void stopLive().then(() => set({ live: failed }))
    } else void window.desktop!.setBusy(busy())
  })
}
