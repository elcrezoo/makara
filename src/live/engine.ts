import { Fx } from '../engine/fx'
import { Renderer } from '../engine/renderer'
import { drawText, loadFonts } from '../engine/text'
import { newGeometry, newLook } from '../model'
import { usePrefs } from '../prefs'
import { soundFile } from '../engine/sounds'
import { followTwitch, onAlert, useChat } from './chat'
import { AlertView, ChatView } from './widgets'
import { Encoder, Recorder, type Sink } from './encoder'
import { Mixer, RATE } from './audio'
import { Captures } from './captures'
import { editStudio, isLive, outputSize, sceneOf, useStudio, type Scene, type Source } from './state'

const get = useStudio.getState
const set = useStudio.setState

/** Pencere arkada veya küçültülmüşken de şaşmayan saat: tarayıcı, işçinin zamanlayıcısını yavaşlatmaz. */
function ticker(fps: number, fn: () => void) {
  const url = URL.createObjectURL(new Blob([`let n=0;const t0=performance.now();(function f(){postMessage(0);n=Math.max(n+1,Math.floor((performance.now()-t0)*${fps}/1000));setTimeout(f,Math.max(0,t0+n*1000/${fps}-performance.now()))})()`], { type: 'text/javascript' }))
  const w = new Worker(url)
  URL.revokeObjectURL(url)
  w.onmessage = fn
  return () => w.terminate()
}

class Engine {
  /** Kayda ve yayına çıkan görüntü. */
  readonly canvas = document.createElement('canvas')
  /** Stüdyo modunda hazırlanan görüntü. */
  readonly preview = document.createElement('canvas')
  private ctx = this.canvas.getContext('2d', { alpha: false })!
  private side = this.preview.getContext('2d', { alpha: false })!
  private fresh = document.createElement('canvas').getContext('2d', { alpha: false })!
  private chat = new ChatView()
  private alerts = new AlertView()
  private quiet: () => void
  private old = document.createElement('canvas')
  readonly mixer = new Mixer()
  private captures = new Captures()
  private gl: Renderer | null = null
  private fx: Fx | null = null
  private encoder: Encoder | null = null
  private making: Promise<Encoder> | null = null
  private stopTick = () => {}
  private unsubscribe: () => void
  private shown: Scene | null = null
  private moving: { from: number; kind: string; seconds: number } | null = null
  /** Kesme düğmesi: sıradaki değişim geçişsiz olur. */
  cutNext = false
  private fps = 0
  private counted = { frames: 0, at: performance.now() }
  recorder: Recorder | null = null
  liveSink: Sink | null = null

  constructor() {
    void this.mixer.start().catch(() => set((s) => ({ problems: { ...s.problems, mic: 'Ses karıştırıcı başlatılamadı.' } })))
    this.mixer.onBlock = (at, data) => this.encoder?.block(at, data)
    this.alerts.onStart = () => {
      const s = this.sources().find((x) => x.kind === 'alert')
      if (s?.sound) void this.mixer.play(soundFile(s.sound)).catch(() => {})
    }
    // Ekranda bildirim kaynağı yoksa birikmez; sonradan eklenince eskiler art arda çıkmaz.
    this.quiet = onAlert((a) => { if (this.sources().some((s) => s.kind === 'alert' && s.visible)) this.alerts.push(a) })
    this.apply()
    this.unsubscribe = useStudio.subscribe((s, p) => { if (s.doc !== p.doc || s.program !== p.program) this.apply() })
  }

  private sources() {
    const { doc, program } = get()
    return [...doc.scenes.flatMap((s) => s.sources), ...(doc.studio && program ? program.sources : [])]
  }

  private apply() {
    const { doc } = get()
    const [w, h] = outputSize(doc)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    if (doc.studio && (this.preview.width !== w || this.preview.height !== h)) {
      this.preview.width = w
      this.preview.height = h
    }
    if (this.fps !== doc.fps) {
      this.fps = doc.fps
      this.stopTick()
      this.stopTick = ticker(doc.fps, () => this.tick())
    }
    this.captures.sync(this.sources(), doc.fps)
    followTwitch(doc.chat.twitch)
    this.mixer.sync()
    void loadFonts(doc.scenes.flatMap((s) => s.sources.flatMap((x) => (x.text ? [x.text] : []))))
  }

  retry(s: Source) {
    this.captures.retry(s)
    this.apply()
  }
  private frameOf(s: Source) {
    if (s.kind === 'chat') return { source: this.chat.get(useChat.getState().list, s.ref), width: 600, height: 800 }
    if (s.kind === 'alert') return { source: this.alerts.get(this.mixer.ctx.currentTime, s.ref), width: 900, height: 240 }
    return this.captures.get(s)
  }
  /** Kırpılmış boyut. */
  sizeOf(s: Source): [number, number] {
    const f = this.frameOf(s)
    const [l, t, r, b] = s.crop
    return f ? [f.width * (1 - l - r), f.height * (1 - t - b)] : [16, 9]
  }

  private tick() {
    const { doc, program } = get()
    const { ctx, canvas } = this
    const now = this.mixer.ctx.currentTime
    const { width: W, height: H } = canvas
    const scene = (doc.studio && program) || sceneOf(doc)
    // Sahne değişti: eski görüntü saklanır, yenisi üstüne geçişle gelir. Aynı sahnede yapılan düzenleme geçiş sayılmaz.
    if (this.shown && (doc.studio ? scene !== this.shown : scene.id !== this.shown.id) && !this.cutNext && doc.transition !== 'cut') {
      this.old.width = W
      this.old.height = H
      this.old.getContext('2d')!.drawImage(canvas, 0, 0)
      this.moving = { from: now, kind: doc.transition, seconds: doc.seconds }
    } else if (scene !== this.shown && this.cutNext) this.moving = null
    this.cutNext = false
    this.shown = scene
    const m = this.moving
    const p = m ? (now - m.from) / m.seconds : 1
    if (!m || p >= 1) {
      this.moving = null
      this.draw(ctx, scene)
    } else if (m.kind === 'fade') {
      this.draw(ctx, scene)
      ctx.globalAlpha = 1 - p
      ctx.drawImage(this.old, 0, 0)
      ctx.globalAlpha = 1
    } else {
      const f = this.fresh
      if (f.canvas.width !== W || f.canvas.height !== H) {
        f.canvas.width = W
        f.canvas.height = H
      }
      this.draw(f, scene)
      ctx.drawImage((this.fx ??= new Fx()).transition(m.kind, this.old, f.canvas, p, W, H), 0, 0)
    }
    if (doc.studio) this.draw(this.side, sceneOf(doc))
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

  private draw(ctx: CanvasRenderingContext2D, scene: Scene) {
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
      else this.drawImage(ctx, s)
    }
  }

  private drawImage(ctx: CanvasRenderingContext2D, s: Source) {
    const f = this.frameOf(s)
    if (!f) return
    const { width: W, height: H } = this.canvas
    const w = s.w * W
    const [l, t, r, b] = s.crop
    const [cw, ch] = [f.width * (1 - l - r), f.height * (1 - t - b)]
    const h = (w * ch) / cw
    let img: CanvasImageSource = f.source
    let k = 1
    if (s.chroma.on || s.filter !== 'none' || s.light || s.contrast || s.saturation) {
      k = Math.min(1, w / cw)
      this.gl ??= new Renderer()
      const look = newLook()
      const out = this.gl.render(f.source, f.width, f.height, Math.max(1, Math.round(f.width * k)), Math.max(1, Math.round(f.height * k)), GEOMETRY, { ...look, filter: s.filter, adjust: { ...look.adjust, exposure: s.light, contrast: s.contrast, saturation: s.saturation } })
      img = s.chroma.on ? (this.fx ??= new Fx()).apply(out, { chroma: s.chroma, effects: [] }, 0) : out
    }
    ctx.save()
    ctx.globalAlpha = s.opacity
    ctx.translate(s.x * W, s.y * H)
    if (s.rotation) ctx.rotate((s.rotation * Math.PI) / 180)
    if (s.shape !== 'none') {
      const d = Math.min(w, h)
      ctx.beginPath()
      if (s.shape === 'circle') ctx.arc(0, 0, d / 2, 0, Math.PI * 2)
      else ctx.roundRect(-w / 2, -h / 2, w, h, d * 0.08)
      ctx.clip()
    }
    if (s.mirror) ctx.scale(-1, 1)
    const [iw, ih] = [k === 1 ? f.width : Math.max(1, Math.round(f.width * k)), k === 1 ? f.height : Math.max(1, Math.round(f.height * k))]
    ctx.drawImage(img, iw * l, ih * t, iw * (1 - l - r), ih * (1 - t - b), -w / 2, -h / 2, w, h)
    ctx.restore()
  }

  /** Sıkıştırıcı ilk ihtiyaçta açılır, kayıt ve yayın bitince kapanır. */
  encode(): Promise<Encoder> {
    if (this.making) return this.making
    const { doc } = get()
    const [w, h] = outputSize(doc)
    this.making = Encoder.create({ width: w, height: h, fps: doc.fps, kbps: doc.kbps, audioKbps: doc.audioKbps, encoder: doc.encoder }, (e) => crash(e)).then((e) => (this.encoder = e))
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
    this.quiet()
    followTwitch('')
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
  if (need && get().doc.studio && !get().program) set({ program: structuredClone(sceneOf(get().doc)) })
  if (need) engine ??= new Engine()
  else if (engine) {
    engine.close()
    engine = null
  }
  void window.desktop?.setBusy(busy())
  hotkeys(need && get().doc.hotkeys)
}

export const HOTKEYS: [string, string, () => void][] = [
  ['Ctrl+Shift+F9', 'Kaydı başlat, bitir', () => void (get().recording ? stopRecording() : startRecording())],
  ['Ctrl+Shift+F10', 'Kaydı duraklat, sürdür', () => pauseRecording()],
  ['Ctrl+Shift+F11', 'Mikrofonu aç, kapat', () => editStudio((d) => { d.mic.on = !d.mic.on })],
  ['Ctrl+Shift+F12', 'Stüdyo modunda geçiş yap', () => takeScene()],
]
const SCENE_KEYS = Array.from({ length: 9 }, (_, i) => `Ctrl+Alt+${i + 1}`)
let keysOn = false
export function hotkeys(on: boolean) {
  if (on === keysOn) return
  keysOn = on
  void window.desktop?.hotkeys(on ? [...HOTKEYS.map(([k]) => k), ...SCENE_KEYS] : []).then((taken) => {
    if (taken.length) onError(`Şu kısayolları başka bir uygulama kullanıyor: ${taken.join(', ')}`)
  })
}

/** Stüdyo modunda hazırlanan sahneyi yayına alır. */
export function takeScene(cut = false) {
  const { doc } = get()
  if (!doc.studio) return
  if (engine) engine.cutNext = cut
  set({ program: structuredClone(sceneOf(doc)) })
}
export function setStudioMode(on: boolean) {
  const { doc, program } = get()
  if (on === doc.studio) return
  if (engine) engine.cutNext = true
  // Mod kapanınca yayındaki sahne ekranda kalır.
  const back = !on && program && doc.scenes.some((s) => s.id === program.id) ? program.id : doc.current
  set({ program: on ? structuredClone(sceneOf(doc)) : null })
  editStudio((d) => { d.studio = on; d.current = back })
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
    await window.desktop!.liveStart(ids, { width, height, fps: doc.fps, videoKbps: doc.kbps, audioKbps: doc.audioKbps, sampleRate: RATE, ...head })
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
  window.desktop.onHotkey((k) => {
    HOTKEYS.find(([x]) => x === k)?.[2]()
    const scene = get().doc.scenes[SCENE_KEYS.indexOf(k)]
    if (scene) editStudio((d) => { d.current = scene.id })
  })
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
