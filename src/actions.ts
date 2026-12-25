import { create } from 'zustand'
import { ask, toLines, type Word } from './ai'
import { eachFrame, grabFrame, mixAudio, reverseVideo, videoExportSize } from './engine/exportVideo'
import { PEAKS, beatsOf, peaksOf } from './engine/listen'
import { SOUNDS, soundFile, wav } from './engine/sounds'
import { follow, patch, thinKeys, toGray } from './engine/track'
import { lengthOfItem, snapshot, valueAt, type Keyed } from './keys'
import { applyStyle } from './engine/textStyles'
import { qrFile } from './qr'
import { SHAPES, shapeFile } from './shapes'
import { ASPECT_SIZE, type Key, newAudio, newClip, newText, uid, type AudioItem, type Border, type Clip, type Overlay, type TextLayer } from './model'
import { addOverlay, edit, editAudio, editClip, editOverlay, editPhoto, editText, editVideo, importLottie, layersOf, findItem, importBlob, textsOf, useStore } from './store'
import { clipAt, clipLength, fitToBeats, localTime, place, splitAt, videoLength, rampClip, cutSilence, formatTime } from './timeline'

/** Arayüzdeki araçların belge üzerindeki işleri. */
const get = useStore.getState
const set = useStore.setState
const fail = (e: unknown) => set({ error: e instanceof Error ? e.message : String(e) })

/** Filtre, renk ve efektin uygulanacağı öğe: seçili olan, yoksa oynatma çizgisinin altındaki klip. */
export function target(): Clip | Overlay | null {
  const { doc, itemId, time } = get()
  const v = doc.video
  if (doc.mode === 'photo') return layersOf(doc).find((o) => o.id === itemId) ?? null
  if (doc.mode !== 'video' || !v) return null
  const picked = findItem(v, itemId)
  if (picked && 'look' in picked) return picked
  return clipAt(v.clips, time)?.clip ?? v.clips[0] ?? null
}
export const isOverlay = (x: Clip | Overlay | AudioItem): x is Overlay => 'blend' in x

export function editTarget(key: string | null, fn: (x: Clip | Overlay) => void) {
  const t = target()
  if (!t) return
  if (isOverlay(t)) editOverlay(key && `${key}-${t.id}`, t.id, fn)
  else editClip(key && `${key}-${t.id}`, t.id, fn)
}

export function setEffect(key: string | null, id: string, amount: number | null) {
  const change = (o: { effects: { id: string; amount: number }[] }) => {
    const had = o.effects.find((e) => e.id === id)
    if (amount === null) o.effects = o.effects.filter((e) => e.id !== id)
    else if (had) had.amount = amount
    else o.effects.push({ id, amount })
  }
  if (get().doc.mode === 'photo' && !target()) editPhoto(key, change)
  else editTarget(key, change)
}

/** Geçişin gireceği kesme: seçili klibin başı; ilk klip seçiliyse ondan sonraki kesme. */
export function cutClip(): Clip | null {
  const { doc, itemId, time } = get()
  const clips = doc.video?.clips ?? []
  const i = clips.findIndex((c) => c.id === itemId)
  const at = i >= 0 ? i : (clipAt(clips, time)?.index ?? 0)
  return clips[Math.max(1, at)] ?? null
}
export function setTransition(kind: string) {
  const c = cutClip()
  if (!c) return
  editClip(null, c.id, (x) => { x.transition.kind = kind })
  // Seçilen geçiş hemen görülsün.
  const p = place(get().doc.video!.clips).find((x) => x.clip.id === c.id)!
  set({ itemId: c.id, textId: null, time: Math.max(0, p.start - 0.4), playing: kind !== 'none' })
}
export function transitionEverywhere() {
  const c = cutClip()
  if (c) editVideo(null, (v) => { for (const x of v.clips.slice(1)) x.transition = { ...c.transition } })
}

/** Aynı çerçeve yeniden seçilince kalkar. */
export function setFrame(key: string | null, frame: Border) {
  edit(key, (d) => { const x = d.mode === 'photo' ? d.photo : d.video; if (x) x.frame = frame })
}

export function speedRamp(id: string, ramp: string) {
  const c = get().doc.video?.clips.find((x) => x.id === id)
  if (!c) return
  if (c.keys.length) return set({ error: 'Hız eğrisi için önce klibin anahtar karelerini kaldır.' })
  const parts = rampClip(c, ramp)
  if (!parts) return set({ error: 'Klip hız eğrisi için çok kısa. En az bir saniyelik bir klip seç.' })
  editVideo(null, (v) => { v.clips.splice(v.clips.findIndex((x) => x.id === id), 1, ...parts) })
}

/** Seçili klibin konuşulmayan yerlerini atar. */
export async function removeSilence(id: string) {
  const c = get().doc.video?.clips.find((x) => x.id === id)
  if (!c) return
  if (c.keys.length) return set({ error: 'Sessizlikleri kesmek için önce klibin anahtar karelerini kaldır.' })
  set({ busy: 'Sessiz yerler bulunuyor' })
  const peaks = await peaksOf(get().media[c.mediaId])
  set({ busy: null })
  const parts = cutSilence(c, peaks, PEAKS)
  if (!parts) return set({ error: 'Bu klipte yarım saniyeden uzun sessiz bir yer bulunamadı. Arkada sürekli müzik varsa sessizlik ayırt edilemez.' })
  editVideo(null, (v) => {
    const i = v.clips.findIndex((x) => x.id === id)
    if (i >= 0) v.clips.splice(i, 1, ...parts)
  })
}

/** Klibin veya katmanın kullanılan bölümünü sondan başa oynatır. */
export async function reverseItem(id: string) {
  const item = findItem(get().doc.video!, id) as Clip | Overlay | undefined
  const m = item && get().media[item.mediaId]
  if (!item || !m) return
  try {
    onProgress(0, 'Video ters çevriliyor')
    const blob = await reverseVideo(m, item.in, Math.min(item.out, m.duration), (p) => onProgress(p, 'Video ters çevriliyor'))
    const back = await importBlob(`${m.name.replace(/\.[^.]+$/, '')} ters ${uid().slice(0, 4)}.mp4`, blob)
    if (!back) return
    editTargetById(id, (x) => { x.mediaId = back.id; x.in = 0; x.out = Math.min(back.duration, item.out - item.in) })
  } catch (e) {
    fail(e)
  } finally {
    set({ job: null })
  }
}
function editTargetById(id: string, fn: (x: Clip | Overlay) => void) {
  editVideo(null, (v) => { const x = findItem(v, id); if (x && 'look' in x) fn(x) })
}

// --- Stil kopyalama -----------------------------------------------------------------

const TEXT_LOOK = ['font', 'size', 'color', 'style', 'align', 'spacing', 'lineHeight', 'curve', 'upper', 'enter', 'exit', 'loop', 'highlight'] as const
const ITEM_LOOK = ['look', 'effects'] as const
type Copied = { text?: Partial<TextLayer>; item?: Pick<Clip, 'look' | 'effects'> }
export const useCopied = create<Copied>(() => ({}))
const take = <T extends object, K extends keyof T>(x: T, keys: readonly K[]) => structuredClone(Object.fromEntries(keys.map((k) => [k, x[k]]))) as Pick<T, K>

const pickedText = () => textsOf(get().doc).find((t) => t.id === get().textId)
/** Yazıda yazı stili, klip ve katmanda renk ile efektler kopyalanır. */
export function copyStyle() {
  const t = pickedText()
  if (t) return useCopied.setState({ text: take(t, TEXT_LOOK) })
  const item = target()
  if (item) useCopied.setState({ item: take(item, ITEM_LOOK) })
}
export function pasteStyle() {
  const { text, item } = useCopied.getState()
  const t = pickedText()
  if (t) {
    if (text) editText(null, t.id, (x) => { Object.assign(x, structuredClone(text)) })
  } else if (item) editTarget(null, (x) => { Object.assign(x, structuredClone(item)) })
}
export const styleAllTexts = (t: TextLayer) => edit(null, (d) => { for (const x of textsOf(d)) Object.assign(x, take(t, TEXT_LOOK)) })

export async function addQr(text: string) {
  try {
    const m = await importBlob('QR kod.png', await qrFile(text))
    if (!m) return
    const o = addOverlay(m)
    editOverlay(null, o, (x) => { x.scale = 0.4; x.enter = 'pop' })
  } catch {
    set({ error: 'QR kod oluşturulamadı. Metin çok uzun olabilir.' })
  }
}

const lastSecond = () => Math.max(0, videoLength(get().doc.video!))

export function addStyledText(style: string, text = 'Yazın', extra: Partial<TextLayer> = {}): string {
  const { doc, time } = get()
  const len = doc.video ? lastSecond() : 0
  const start = doc.mode === 'video' ? Math.max(0, Math.min(time, len ? len - 0.5 : 0)) : 0
  const t = { ...newText(start, len > start + 0.5 ? Math.min(start + 3, len) : start + 3), text }
  if (style) applyStyle(t, style)
  Object.assign(t, extra)
  edit(null, (d) => { textsOf(d).push(t) })
  set({ textId: t.id, tab: 'main', playing: false })
  return t.id
}

export const addSticker = (emoji: string) => addStyledText('', emoji, { size: 0.22, enter: 'pop', style: { ...newText().style, shadow: null } })

export async function addShape(id: string, color: string) {
  const s = SHAPES.find((x) => x.id === id)!
  const m = await importBlob(`${s.name}.png`, await shapeFile(id, color))
  if (!m) return
  const o = addOverlay(m)
  editOverlay(null, o, (x) => { x.scale = 0.35; x.enter = 'pop'; x.out = 3 })
}

/** Altındaki bütün görüntünün rengini ve efektini değiştiren katman. */
export async function addAdjust() {
  const name = 'Ayar katmanı.png'
  const { time, doc } = get()
  const m = Object.values(get().media).find((x) => x.name === name) ?? (await importBlob(name, await solidFile()))
  if (!m) return
  const [w, h] = doc.video && doc.mode === 'video' ? ASPECT_SIZE[doc.video.aspect] : [1, 4]
  editOverlay(null, addOverlay(m), (x) => {
    x.scale = Math.max(w, h) / Math.min(w, h)
    x.blend = 'adjust'
    x.out = doc.mode === 'video' ? Math.max(1, videoLength(doc.video!) - time) : 3
  })
  set({ tab: 'color' })
}
const solidFile = async () => {
  const c = new OffscreenCanvas(64, 64)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 64, 64)
  return c.convertToBlob({ type: 'image/png' })
}

/** Hareketli çıkartma: ilk kullanımda saydam videoya çevrilir. */
export async function addMoving(code: string, name: string) {
  const file = `Hareketli ${name}.webm`
  const m = Object.values(get().media).find((x) => x.name === file)
    ?? (await importLottie(`Hareketli ${name}`, await (await fetch(`${import.meta.env.BASE_URL}hareketli/${code}.json`)).text(), 4, 540))
  if (m) editOverlay(null, addOverlay(m), (x) => { x.scale = 0.35; x.enter = 'pop' })
}

/** Seçili katmanı veya yazıyı, altındaki nesnenin peşinden götürür. */
export async function trackItem(id: string) {
  const { doc, media, time } = get()
  const v = doc.video!
  const item = v.overlays.find((x) => x.id === id) ?? v.texts.find((x) => x.id === id)
  if (!item) return
  const from = Math.max(item.start, Math.min(time, item.start + lengthOfItem(item) - 0.1))
  const p = clipAt(v.clips, from)
  const end = Math.min(p?.end ?? 0, item.start + lengthOfItem(item))
  if (!p || end - from < 0.2) return set({ error: 'Takip için altında video olan bir yere git.' })
  const now = valueAt(item, from - item.start)
  const FPS = 15
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = videoExportSize(v, 320)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const { width: W, height: H } = canvas
  const label = 'Hareket takip ediliyor'
  onProgress(0, label)
  const keys: Key[] = []
  const stop = new AbortController()
  try {
    const only = { ...v, clips: [{ ...p.clip, transition: { ...p.clip.transition, kind: 'none' } }], overlays: [], texts: [], audio: [], frame: null, bar: null }
    const r = 14
    let at = { x: now.x * W, y: now.y * H }
    let want: Float32Array | null = null
    await eachFrame(ctx, only, media, { fps: FPS, signal: stop.signal, onProgress: (q) => onProgress(q, label) }, (t) => {
      const real = p.start + t
      if (real < from - 0.5 / FPS) return
      if (real > end) return stop.abort()
      const g = toGray(ctx.getImageData(0, 0, W, H))
      if (!want) want = patch(g, at.x, at.y, r)
      else {
        const hit = follow(g, want, r, at.x, at.y, 22)
        // Nesne kadrajdan çıktı veya önü kapandı: son bilinen yerde durulur.
        if (hit.score < 0.45) return stop.abort()
        at = hit
        const seen = patch(g, at.x, at.y, r)
        want = want.map((q, i) => q * 0.9 + seen[i] * 0.1)
      }
      keys.push({ t: Math.max(0, real - item.start), ease: 'linear', v: { ...snapshot(now), x: at.x / W, y: at.y / H } })
    }).catch((e) => { if (!stop.signal.aborted) throw e })
    if (keys.length < 3) return set({ error: 'Bu nokta takip edilemedi. Katmanı, kenarı veya deseni belirgin bir yerin üstüne koy.' })
    const thin = thinKeys(keys)
    const change = (x: Keyed) => { x.keys = [...x.keys.filter((k) => k.t < thin[0].t - 0.02), ...thin] }
    if ('text' in item) editText(null, id, change)
    else editOverlay(null, id, change)
    if (stop.signal.aborted && item.start + keys.at(-1)!.t < end - 0.3) set({ error: `Nesne ${formatTime(item.start + keys.at(-1)!.t)} anında kayboldu. Takip oraya kadar yapıldı.` })
  } catch (e) {
    fail(e)
  } finally {
    set({ job: null })
  }
}

/** Altındaki görüntüyü gizleyen alan: yüz, plaka veya adres için. */
export async function addHider(shape: 'daire' | 'kutu', blend: 'blur' | 'pixel') {
  const name = shape === 'daire' ? 'Gizleme dairesi.png' : 'Gizleme kutusu.png'
  const { time, doc } = get()
  const m = Object.values(get().media).find((x) => x.name === name) ?? (await importBlob(name, await shapeFile(shape, '#ffffff')))
  if (!m) return
  editOverlay(null, addOverlay(m), (x) => { x.scale = 0.35; x.blend = blend; x.out = Math.max(1, videoLength(doc.video!) - time) })
}

export async function addSound(id: string) {
  const s = SOUNDS.find((x) => x.id === id)!
  const start = get().time
  const old = Object.values(get().media).find((m) => m.name === `${s.name}.wav`)
  const m = old ?? (await importBlob(`${s.name}.wav`, soundFile(id)))
  if (m) placeAudio(m.id, start, m.duration, 0.8)
}

export function placeAudio(mediaId: string, start: number, duration: number, volume: number) {
  const a = { ...newAudio(mediaId, start, duration, volume), fadeOut: 0 }
  editVideo(null, (v) => { v.audio.push(a) })
  set({ itemId: a.id, textId: null, tab: 'main' })
}

// --- Ses kaydı ------------------------------------------------------------------

export type Recording = { stop: () => void; cancel: () => void }

/** Mikrofondan kaydeder; durunca sesi, kaydın başladığı ana koyar. Kayıt sırasında video da oynar. */
export async function record(onLevel: (v: number) => void, onEnd: () => void): Promise<Recording | null> {
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
  } catch {
    set({ error: 'Mikrofona ulaşılamadı. Bağlı olduğunu ve Windows gizlilik ayarlarında mikrofon izninin açık olduğunu denetle.' })
    return null
  }
  const ctx = new AudioContext()
  const meter = ctx.createAnalyser()
  ctx.createMediaStreamSource(stream).connect(meter)
  const levels = new Float32Array(meter.fftSize)
  const timer = setInterval(() => {
    meter.getFloatTimeDomainData(levels)
    onLevel(levels.reduce((a, b) => Math.max(a, Math.abs(b)), 0))
  }, 60)
  const start = get().time
  const rec = new MediaRecorder(stream)
  const parts: Blob[] = []
  let dropped = false
  rec.ondataavailable = (e) => parts.push(e.data)
  rec.onstop = async () => {
    clearInterval(timer)
    for (const t of stream.getTracks()) t.stop()
    set({ playing: false })
    onEnd()
    try {
      if (dropped) return
      const b = await ctx.decodeAudioData(await new Blob(parts).arrayBuffer())
      const n = Object.values(get().media).filter((m) => m.name.startsWith('Ses kaydı')).length + 1
      const m = await importBlob(`Ses kaydı ${n}.wav`, wav(Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i)), b.sampleRate))
      if (m) placeAudio(m.id, start, m.duration, 1)
    } catch (e) {
      fail(e)
    } finally {
      void ctx.close()
    }
  }
  rec.start()
  if (videoLength(get().doc.video!)) set({ playing: true })
  return { stop: () => rec.stop(), cancel: () => { dropped = true; rec.stop() } }
}

// --- Ritim ----------------------------------------------------------------------

export async function markBeats(a: AudioItem) {
  set({ busy: 'Ritim bulunuyor' })
  const beats = await beatsOf(get().media[a.mediaId]).catch(() => [])
  set({ busy: null, error: beats.length ? null : 'Bu seste düzenli bir ritim bulunamadı.' })
  if (beats.length) editAudio(null, a.id, (x) => { x.beats = beats })
}
/** Vuruşların zaman çizgisindeki yeri. */
export const beatTimes = (a: AudioItem) => a.beats.filter((b) => b >= a.in && b <= a.out).map((b) => a.start + b - a.in)
export const cutToBeats = (a: AudioItem) => editVideo(null, (v) => { v.clips = fitToBeats(v.clips, beatTimes(a)) })

// --- Kare dondurma ----------------------------------------------------------------

export async function freeze() {
  const { doc, time, media } = get()
  const v = doc.video!
  const p = clipAt(v.clips, time)
  if (!p || p.clip.kind !== 'video' || time >= p.end) return
  try {
    const m = await importBlob(`Kare ${Date.now().toString(36)}.png`, await grabFrame(media[p.clip.mediaId], localTime(p.clip, p.start, time)))
    if (!m) return
    const { look, quarter, flipH, fit, zoom, focusX, focusY, effects, mask, chroma } = structuredClone(p.clip)
    const still: Clip = { ...newClip(m.id, 'image', 2), look, quarter, flipH, fit, zoom, focusX, focusY, effects, mask, chroma }
    const clips = splitAt(v.clips, time)
    editVideo(null, (d) => {
      if (clips) d.clips = clips
      d.clips.splice(p.index + (clips || time - p.start > clipLength(p.clip) / 2 ? 1 : 0), 0, still)
    })
    set({ itemId: still.id, textId: null })
  } catch (e) {
    fail(e)
  }
}

// --- Yapay zekâ araçları ------------------------------------------------------------

const onProgress = (progress: number, label: string) => set({ job: { progress, label } })

/** Videodaki konuşmayı dinleyip kelimeleri zamanlarıyla döndürür. `clips`: müzik ve efekt kanalları dinlenmez. */
export async function listen(model: string, language: string | null, source: 'clips' | 'all'): Promise<Word[]> {
  const { doc, media } = get()
  const v = doc.video!
  onProgress(0, 'Ses hazırlanıyor')
  try {
    const b = await mixAudio(source === 'clips' ? { ...v, audio: [] } : v, media, videoLength(v), new AbortController().signal)
    if (!b) throw new Error(source === 'clips' ? 'Kliplerde ses yok. Anlatımın ayrı bir ses dosyasındaysa kaynak olarak "Bütün sesler"i seç.' : 'Videoda ses yok.')
    const step = b.sampleRate / 16000
    const [l, r] = [b.getChannelData(0), b.getChannelData(1)]
    const audio = new Float32Array(Math.floor(b.length / step))
    for (let i = 0; i < audio.length; i++) {
      let s = 0
      for (let k = 0; k < step; k++) s += l[i * step + k] + r[i * step + k]
      audio[i] = s / (2 * step)
    }
    const reply = await ask({ kind: 'speech', audio, model, language }, [audio.buffer], onProgress)
    return (reply as { words: Word[] }).words
  } finally {
    set({ job: null })
  }
}

export type CaptionLook = { style: string; highlight: string; perLine: number }
export function placeCaptions(words: Word[], look: CaptionLook): number {
  const y = get().doc.video?.aspect === '16:9' ? 0.86 : 0.76
  const lines = toLines(words, look.perLine)
  editVideo(null, (v) => {
    v.texts.push(...lines.map((l) => {
      const t = { ...newText(l.start, l.end), text: l.text, words: l.words, highlight: look.highlight, size: 0.065, y }
      applyStyle(t, look.style)
      return t
    }))
  })
  return lines.length
}

export async function autoCaptions(model: string, language: string | null, source: 'clips' | 'all', look: CaptionLook) {
  try {
    const words = await listen(model, language, source)
    if (!words.length) throw new Error('Anlaşılır bir konuşma bulunamadı.')
    placeCaptions(words, look)
  } catch (e) {
    fail(e)
  }
}

/** Fotoğrafın arka planını siler; sonuç, aynı yerde saydam bir PNG olur. */
export async function removeBackground() {
  const { doc, media } = get()
  const item = target()
  const id = item?.mediaId ?? doc.photo?.mediaId
  const m = id ? media[id] : undefined
  if (!m?.bitmap) return
  onProgress(0, 'Fotoğraf hazırlanıyor')
  try {
    const image = await createImageBitmap(m.bitmap)
    const r = (await ask({ kind: 'cutout', image }, [image], onProgress)) as { image: Blob }
    const cut = await importBlob(`${m.name.replace(/\.[^.]+$/, '')} arkasız.png`, r.image)
    if (!cut) return
    if (doc.mode === 'photo' && !item) editPhoto(null, (p) => { p.original = p.mediaId; p.mediaId = cut.id })
    else if (item && isOverlay(item)) editOverlay(null, item.id, (o) => { o.mediaId = cut.id })
    else if (item) editClip(null, item.id, (c) => { c.mediaId = cut.id })
  } catch (e) {
    fail(e)
  } finally {
    set({ job: null })
  }
}

// --- Küçük işler ------------------------------------------------------------------

/** Ana klibi, olduğu anda üst katmana taşır. */
export function clipToOverlay(id: string) {
  const v = get().doc.video!
  const p = place(v.clips).find((x) => x.clip.id === id)
  if (!p || v.clips.length < 2) return
  const { fit: _f, zoom: _z, focusX: _x, focusY: _y, motion: _m, transition: _t, ...base } = structuredClone(p.clip)
  const o: Overlay = { ...base, keys: [], id: uid(), start: p.start, x: 0.5, y: 0.5, scale: 0.6, rotation: 0, opacity: 1, blend: 'normal', enter: 'none', exit: 'none' }
  editVideo(null, (d) => {
    d.clips = d.clips.filter((c) => c.id !== id)
    d.overlays.push(o)
  })
  set({ itemId: o.id })
}
export function overlayToClip(id: string) {
  editVideo(null, (d) => {
    const o = d.overlays.find((x) => x.id === id)
    if (!o) return
    d.overlays = d.overlays.filter((x) => x.id !== id)
    const c: Clip = { ...newClip(o.mediaId, o.kind, o.out), in: o.in, out: o.out, speed: o.speed, volume: o.volume, voice: o.voice, look: o.look, quarter: o.quarter, flipH: o.flipH, effects: o.effects, chroma: o.chroma, mask: o.mask, id }
    const at = place(d.clips).findIndex((p) => (p.start + p.end) / 2 > o.start)
    d.clips.splice(at < 0 ? d.clips.length : at, 0, c)
  })
}
/** Katmanın üst üste gelme sırasını değiştirir. */
export const reorderOverlay = (id: string, d: 1 | -1) => edit(null, (doc) => {
  const l = layersOf(doc)
  const i = l.findIndex((o) => o.id === id)
  const j = i + d
  if (i >= 0 && j >= 0 && j < l.length) [l[i], l[j]] = [l[j], l[i]]
})
/** Klibin sesini ayrı bir ses öğesi yapar; klip sessizleşir. */
export function detachAudio(id: string) {
  const v = get().doc.video!
  const c = findItem(v, id) as Clip | Overlay
  const start = isOverlay(c) ? c.start : place(v.clips).find((p) => p.clip.id === id)!.start
  if (c.speed !== 1) return set({ error: 'Sesi ayırmak için önce klibin hızını 1x yap.' })
  const a: AudioItem = { ...newAudio(c.mediaId, start, c.out, c.volume), in: c.in, voice: c.voice, fadeOut: 0 }
  editVideo(null, (d) => {
    d.audio.push(a)
    ;(findItem(d, id) as Clip).volume = 0
  })
  set({ itemId: a.id })
}
export const startOfItem = (id: string) => {
  const { doc } = get()
  const v = doc.video
  if (doc.mode !== 'video' || !v) return 0
  return place(v.clips).find((p) => p.clip.id === id)?.start ?? [...v.overlays, ...v.audio, ...v.texts].find((x) => x.id === id)?.start ?? 0
}
