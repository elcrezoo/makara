import { MIN_CLIP, clamp, uid, type Clip, type VideoDoc } from './model'

export const clipLength = (c: Clip) => (c.out - c.in) / c.speed

export const videoLength = (v: Pick<VideoDoc, 'clips'>) => v.clips.reduce((s, c) => s + clipLength(c), 0)

export type Placed = { clip: Clip; index: number; start: number; end: number }

export function place(clips: Clip[]): Placed[] {
  let t = 0
  return clips.map((clip, index) => {
    const start = t
    t += clipLength(clip)
    return { clip, index, start, end: t }
  })
}

/** `t` anında ekranda olan klip. Sona gelindiğinde son klip döner. */
export function clipAt(clips: Clip[], t: number): Placed | null {
  const placed = place(clips)
  return placed.find((p) => t < p.end) ?? placed.at(-1) ?? null
}

/** Zaman çizgisindeki anın, klibin kaynağındaki karşılığı. */
export const sourceTime = (p: Placed, t: number) =>
  clamp(p.clip.in + (t - p.start) * p.clip.speed, p.clip.in, p.clip.out)

/** `t` anındaki klibi ikiye böler. Parçalardan biri çok kısa kalacaksa null döner. */
export function splitAt(clips: Clip[], t: number): Clip[] | null {
  const p = clipAt(clips, t)
  if (!p) return null
  const cut = sourceTime(p, t)
  if (cut - p.clip.in < MIN_CLIP || p.clip.out - cut < MIN_CLIP) return null
  const out = [...clips]
  out.splice(p.index, 1, { ...p.clip, out: cut }, { ...structuredClone(p.clip), id: uid(), in: cut })
  return out
}

export function moveClip(clips: Clip[], from: number, to: number): Clip[] {
  const out = [...clips]
  const [c] = out.splice(from, 1)
  out.splice(clamp(to, 0, out.length), 0, c)
  return out
}

/** Bir ucu `delta` saniye (zaman çizgisi süresi) kaydırır; kaynağın dışına çıkmaz. */
export function trimClip(c: Clip, edge: 'in' | 'out', delta: number, sourceLength: number): Clip {
  const d = delta * c.speed
  return edge === 'in'
    ? { ...c, in: clamp(c.in + d, 0, c.out - MIN_CLIP) }
    : { ...c, out: clamp(c.out + d, c.in + MIN_CLIP, sourceLength) }
}

export function formatTime(t: number) {
  const tenths = Math.round(t * 10)
  const m = Math.floor(tenths / 600)
  const s = Math.floor((tenths % 600) / 10)
  return `${m}:${String(s).padStart(2, '0')},${tenths % 10}`
}
