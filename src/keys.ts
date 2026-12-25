import { clamp, type Clip, type Ease, type Key, type Overlay, type TextLayer } from './model'
import { itemLength } from './timeline'

/** Anahtar kareyle hareket ettirilebilen alanlar. */
export const KEYED = {
  clip: ['zoom', 'focusX', 'focusY'],
  overlay: ['x', 'y', 'scale', 'rotation', 'opacity'],
  text: ['x', 'y', 'size', 'rotation', 'opacity'],
} as const

export type Keyed = Clip | Overlay | TextLayer
export const kindOfItem = (i: Keyed): keyof typeof KEYED => ('text' in i ? 'text' : 'start' in i ? 'overlay' : 'clip')
export const lengthOfItem = (i: Keyed) => ('text' in i ? i.end - i.start : itemLength(i))
const EPS = 0.02

const EASE: Record<Ease, (x: number) => number> = {
  linear: (x) => x, in: (x) => x ** 3, out: (x) => 1 - (1 - x) ** 3, smooth: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
  hold: (x) => (x < 1 ? 0 : 1),
  back: (x) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2,
  elastic: (x) => (x <= 0 || x >= 1 ? x : 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
  bounce: (x) => {
    const n = 7.5625
    if (x < 1 / 2.75) return n * x * x
    if (x < 2 / 2.75) return n * (x - 1.5 / 2.75) ** 2 + 0.75
    if (x < 2.5 / 2.75) return n * (x - 2.25 / 2.75) ** 2 + 0.9375
    return n * (x - 2.625 / 2.75) ** 2 + 0.984375
  },
}

/** Öğenin, kendi başından `at` saniye sonraki hali. */
export function valueAt<T extends Keyed>(item: T, at: number): T {
  const { keys } = item
  if (!keys.length) return item
  const i = keys.findLastIndex((k) => k.t <= at)
  if (i < 0) return { ...item, ...keys[0].v }
  const a = keys[i]
  const b = keys[i + 1]
  if (!b) return { ...item, ...a.v }
  const p = EASE[a.ease](clamp((at - a.t) / (b.t - a.t), 0, 1))
  const v: Record<string, number> = {}
  for (const k of Object.keys(a.v)) v[k] = a.v[k] + ((b.v[k] ?? a.v[k]) - a.v[k]) * p
  return { ...item, ...v }
}

export const keyAt = (item: Keyed, at: number) => item.keys.find((k) => Math.abs(k.t - at) < EPS)

export const snapshot = (item: Keyed) => Object.fromEntries(KEYED[kindOfItem(item)].map((k) => [k, (item as unknown as Record<string, number>)[k]]))

/** Alanları değiştirir. Öğede anahtar kare varsa değişiklik o andaki kareye yazılır. */
export function setKeyed(item: Keyed, at: number, props: Record<string, number>) {
  if (!item.keys.length) return void Object.assign(item, props)
  const had = keyAt(item, at)
  if (had) return void Object.assign(had.v, props)
  addKey(item, at)
  Object.assign(keyAt(item, at)!.v, props)
}

export function addKey(item: Keyed, at: number) {
  if (keyAt(item, at)) return
  const k: Key = { t: clamp(at, 0, lengthOfItem(item)), ease: 'smooth', v: snapshot(valueAt(item, at)) }
  item.keys = [...item.keys, k].sort((a, b) => a.t - b.t)
}

/** Son kare silinince öğe, o anki görünümüyle sabit kalır. */
export function removeKey(item: Keyed, at: number) {
  const k = keyAt(item, at)
  if (!k) return
  item.keys = item.keys.filter((x) => x !== k)
  if (!item.keys.length) Object.assign(item, k.v)
}

/** Öğe bölününce anahtar kareler iki parçaya dağılır ve hareket kesintisiz sürer. */
export function splitKeys<T extends Keyed>(first: T, second: T, cut: number) {
  if (!first.keys.length) return
  const at = snapshot(valueAt(first, cut))
  const all = first.keys
  first.keys = [...all.filter((k) => k.t < cut), { t: cut, ease: 'smooth', v: at }]
  second.keys = [{ t: 0, ease: 'smooth', v: { ...at } }, ...all.filter((k) => k.t > cut).map((k) => ({ ...k, t: k.t - cut }))]
}
