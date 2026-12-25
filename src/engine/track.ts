import type { Key } from '../model'

export type Gray = { data: Float32Array; width: number; height: number }

export function toGray(img: { data: Uint8ClampedArray; width: number; height: number }): Gray {
  const { data, width, height } = img
  return { width, height, data: Float32Array.from({ length: width * height }, (_, i) => data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) }
}

/** Görüntünün `x, y` çevresindeki karesi. Kenardan taşan yer en yakın pikselle dolar. */
export function patch(g: Gray, x: number, y: number, r: number): Float32Array {
  const n = 2 * r + 1
  const out = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const px = Math.min(g.width - 1, Math.max(0, Math.round(x) + i - r))
    const py = Math.min(g.height - 1, Math.max(0, Math.round(y) + j - r))
    out[j * n + i] = g.data[py * g.width + px]
  }
  return out
}

/** İki karenin ışık değişiminden etkilenmeyen benzerliği, -1..1. */
function likeness(a: Float32Array, b: Float32Array) {
  let ma = 0, mb = 0
  for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i] }
  ma /= a.length
  mb /= b.length
  let ab = 0, aa = 0, bb = 0
  for (let i = 0; i < a.length; i++) {
    const p = a[i] - ma
    const q = b[i] - mb
    ab += p * q
    aa += p * p
    bb += q * q
  }
  return aa * bb < 1e-3 ? 0 : ab / Math.sqrt(aa * bb)
}

/** Aranan kareyi, son görüldüğü yerin çevresinde bulur. */
export function follow(g: Gray, want: Float32Array, r: number, x: number, y: number, reach: number): { x: number; y: number; score: number } {
  let best = { x, y, score: -1 }
  const test = (px: number, py: number) => {
    if (px < 0 || py < 0 || px >= g.width || py >= g.height) return
    const score = likeness(want, patch(g, px, py, r)) - Math.hypot(px - x, py - y) * 0.0008
    if (score > best.score) best = { x: px, y: py, score }
  }
  const [cx, cy] = [Math.round(x), Math.round(y)]
  for (let dy = -reach; dy <= reach; dy += 2) for (let dx = -reach; dx <= reach; dx += 2) test(cx + dx, cy + dy)
  const { x: bx, y: by } = best
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) test(bx + dx, by + dy)
  return best
}

/** Hareketi neredeyse aynı bırakan en az sayıda anahtar kareye indirir. */
export function thinKeys(keys: Key[], tolerance = 0.004): Key[] {
  if (keys.length < 3) return keys
  const a = keys[0]
  const b = keys.at(-1)!
  let far = 0
  let at = 0
  keys.forEach((k, i) => {
    const p = (k.t - a.t) / (b.t - a.t)
    const d = Math.hypot(k.v.x - (a.v.x + (b.v.x - a.v.x) * p), k.v.y - (a.v.y + (b.v.y - a.v.y) * p))
    if (d > far) { far = d; at = i }
  })
  if (far <= tolerance) return [a, b]
  return [...thinKeys(keys.slice(0, at + 1), tolerance), ...thinKeys(keys.slice(at), tolerance).slice(1)]
}
