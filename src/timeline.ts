import { MIN_CLIP, clamp, uid, type AudioItem, type Clip, type Overlay, type VideoDoc } from './model'

type Range = { in: number; out: number; speed?: number }
export const itemLength = (c: Range) => (c.out - c.in) / (c.speed ?? 1)
export const clipLength = (c: Clip) => itemLength(c)

/** `lead`: önceki kliple üst üste oynayan geçiş süresi. */
export type Placed = { clip: Clip; index: number; start: number; end: number; lead: number }

/** Klipleri art arda dizer. Geçiş varsa klip, öncekinin bitişinden o kadar önce başlar. */
export function place(clips: Clip[]): Placed[] {
  let t = 0
  return clips.map((clip, index) => {
    const length = clipLength(clip)
    const lead = index && clip.transition.kind !== 'none' ? Math.min(clip.transition.duration, length / 2, clipLength(clips[index - 1]) / 2) : 0
    const start = t - lead
    t = start + length
    return { clip, index, start, end: t, lead }
  })
}

export const overlayEnd = (o: Overlay | AudioItem) => o.start + itemLength(o)

export const clipsLength = (clips: Clip[]) => place(clips).at(-1)?.end ?? 0
/** Videonun süresi: ana klipler ile katmanlardan hangisi daha geç bitiyorsa. */
export const videoLength = (v: Pick<VideoDoc, 'clips' | 'overlays'>) =>
  Math.max(clipsLength(v.clips), ...v.overlays.map(overlayEnd))

/** `t` anında öndeki klip. Sona gelindiğinde son klip döner. */
export function clipAt(clips: Clip[], t: number): Placed | null {
  return place(clips).findLast((p) => t >= p.start) ?? null
}

/** `t` anında ekranda olan klipler: geçiş sırasında iki, son klipten sonra hiç. */
export const clipsAt = (clips: Clip[], t: number) => place(clips).filter((p) => t >= p.start && t < p.end)

/** Zaman çizgisindeki anın kaynaktaki karşılığı. */
export const localTime = (c: Range, start: number, t: number) => clamp(c.in + (t - start) * (c.speed ?? 1), c.in, c.out)
export const sourceTime = (p: Placed, t: number) => localTime(p.clip, p.start, t)

/** `t` anındaki klibi ikiye böler. Parçalardan biri çok kısa kalacaksa null döner. */
export function splitAt(clips: Clip[], t: number): Clip[] | null {
  const p = clipAt(clips, t)
  if (!p || t >= p.end) return null
  const cut = sourceTime(p, t)
  if (cut - p.clip.in < MIN_CLIP || p.clip.out - cut < MIN_CLIP) return null
  const out = [...clips]
  const second: Clip = { ...structuredClone(p.clip), id: uid(), in: cut, transition: { ...p.clip.transition, kind: 'none' } }
  out.splice(p.index, 1, { ...p.clip, out: cut }, second)
  return out
}

/** Katman veya sesi `t` anında ikiye böler. */
export function splitItem<T extends Overlay | AudioItem>(o: T, t: number): [T, T] | null {
  const cut = localTime(o, o.start, t)
  if (t <= o.start || t >= overlayEnd(o) || cut - o.in < MIN_CLIP || o.out - cut < MIN_CLIP) return null
  return [{ ...o, out: cut }, { ...structuredClone(o), id: uid(), in: cut, start: t }]
}

export function moveClip(clips: Clip[], from: number, to: number): Clip[] {
  const out = [...clips]
  const [c] = out.splice(from, 1)
  out.splice(clamp(to, 0, out.length), 0, c)
  return out
}

/** Bir ucu `delta` saniye (zaman çizgisi süresi) kaydırır; kaynağın dışına çıkmaz. */
export function trimClip<T extends Range>(c: T, edge: 'in' | 'out', delta: number, sourceLength: number): T {
  const d = delta * (c.speed ?? 1)
  return edge === 'in'
    ? { ...c, in: clamp(c.in + d, 0, c.out - MIN_CLIP) }
    : { ...c, out: clamp(c.out + d, c.in + MIN_CLIP, sourceLength) }
}

/** Serbest duran öğede sol uç kırpılınca başlangıç da kayar; sağ uç yerinde kalır. */
export function trimItem<T extends Overlay | AudioItem>(o: T, edge: 'in' | 'out', delta: number, sourceLength: number): T {
  const next = trimClip(o, edge, edge === 'in' ? Math.max(delta, -o.start) : delta, sourceLength)
  return edge === 'in' ? { ...next, start: o.start + itemLength(o) - itemLength(next) } : next
}

/** Duyulan her şey: kliplerin ve katmanların kendi sesi ile ses kanalları. */
export type Sound = { id: string; mediaId: string; start: number; end: number; in: number; out: number; speed: number; volume: number; voice: string; fadeIn: number; fadeOut: number }

export function sounds(v: VideoDoc): Sound[] {
  const total = videoLength(v)
  const placed = place(v.clips)
  const { min } = Math
  return [
    ...placed.filter((p) => p.clip.kind === 'video').map((p) => ({
      ...pick(p.clip), start: p.start, end: p.end, fadeIn: p.lead, fadeOut: placed[p.index + 1]?.lead ?? 0,
    })),
    ...v.overlays.filter((o) => o.kind === 'video').map((o) => ({ ...pick(o), start: o.start, end: overlayEnd(o), fadeIn: 0, fadeOut: 0 })),
    ...v.audio.filter((a) => a.start < total).map((a) => ({ ...pick({ ...a, speed: 1 }), start: a.start, end: min(total, overlayEnd(a)), fadeIn: a.fadeIn, fadeOut: a.fadeOut })),
  ]
}
const pick = (c: { id: string; mediaId: string; in: number; out: number; speed: number; volume: number; voice: string }) =>
  ({ id: c.id, mediaId: c.mediaId, in: c.in, out: c.out, speed: c.speed, volume: c.volume, voice: c.voice })

/** Sesin `t` anındaki yüksekliği; başta ve sonda yumuşar. */
export function gainAt(s: Sound, t: number) {
  const up = s.fadeIn ? clamp((t - s.start) / s.fadeIn, 0, 1) : 1
  const down = s.fadeOut ? clamp((s.end - t) / s.fadeOut, 0, 1) : 1
  return s.volume * Math.min(up, down)
}

export function formatTime(t: number) {
  const tenths = Math.round(t * 10)
  const m = Math.floor(tenths / 600)
  const s = Math.floor((tenths % 600) / 10)
  return `${m}:${String(s).padStart(2, '0')},${tenths % 10}`
}

export type Cue = { start: number; end: number; text: string }

/** SRT ve WebVTT altyazılarını okur. */
export function parseSubtitles(src: string): Cue[] {
  const time = (s: string) => {
    const p = s.replace(',', '.').split(':').map(Number)
    return p.reduce((a, b) => a * 60 + b, 0)
  }
  const out: Cue[] = []
  for (const block of src.replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.split('\n')
    const i = lines.findIndex((l) => l.includes('-->'))
    if (i < 0) continue
    const m = /((?:\d+:)?\d+:\d+[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[.,]\d+)/.exec(lines[i])
    const text = lines.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim()
    if (m && text) out.push({ start: time(m[1]), end: time(m[2]), text })
  }
  return out
}

/** Kliplerin bittiği anları en yakın vuruşa çeker. Klipler yalnızca kısalır, kaynağın dışına çıkmaz. */
export function fitToBeats(clips: Clip[], beats: number[]): Clip[] {
  const out: Clip[] = []
  for (const c of clips) {
    out.push(c)
    const p = place(out).at(-1)!
    const beat = beats.findLast((b) => b <= p.end + 0.01 && b >= p.start + p.lead + 0.35)
    if (beat !== undefined) out[out.length - 1] = { ...c, out: c.out - (p.end - beat) * c.speed }
  }
  return out
}

/** Hız eğrileri: kaynağın hangi bölümü hangi hızda oynar. */
export const RAMPS: { id: string; name: string; steps: [part: number, speed: number][] }[] = [
  { id: 'kahraman', name: 'Kahraman', steps: [[0.3, 2.5], [0.1, 1.2], [0.2, 0.4], [0.1, 1.2], [0.3, 2.5]] },
  { id: 'mermi', name: 'Mermi', steps: [[0.4, 3], [0.2, 0.3], [0.4, 3]] },
  { id: 'montaj', name: 'Montaj', steps: [[0.25, 2.5], [0.15, 0.5], [0.25, 2.5], [0.15, 0.5], [0.2, 2]] },
  { id: 'hizlan', name: 'Hızlanan', steps: [[0.1, 0.5], [0.15, 0.8], [0.2, 1.2], [0.25, 2], [0.3, 3]] },
  { id: 'yavasla', name: 'Yavaşlayan', steps: [[0.3, 3], [0.25, 2], [0.2, 1.2], [0.15, 0.8], [0.1, 0.5]] },
]
/** Klibi hız eğrisine göre art arda parçalara ayırır. Klip bunun için kısaysa null döner. */
export function rampClip(c: Clip, id: string): Clip[] | null {
  const { steps } = RAMPS.find((r) => r.id === id)!
  const length = c.out - c.in
  if (length * Math.min(...steps.map((s) => s[0])) < MIN_CLIP) return null
  let at = c.in
  return steps.map(([part, speed], i) => {
    const from = at
    at = i === steps.length - 1 ? c.out : at + part * length
    return { ...structuredClone(c), id: i ? uid() : c.id, in: from, out: at, speed, transition: i ? { ...c.transition, kind: 'none' } : c.transition }
  })
}
