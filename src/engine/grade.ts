import { HUES, clamp, type Grade, type Point } from '../model'

/** Renk küpünün bir kenarındaki örnek sayısı. */
export const CUBE = 33

/** Noktalardan geçen, taşma yapmayan yumuşak eğri: 256 değer, 0-1. */
export function curveTable(points: Point[]): Float32Array {
  const p = [...points].sort((a, b) => a[0] - b[0])
  const n = p.length
  const slope = p.slice(1).map((q, i) => (q[1] - p[i][1]) / Math.max(1e-6, q[0] - p[i][0]))
  const m = p.map((_, i) => {
    if (!i) return slope[0] ?? 1
    if (i === n - 1) return slope[n - 2]
    return slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i])
  })
  return Float32Array.from({ length: 256 }, (_, k) => {
    const x = k / 255
    if (x <= p[0][0]) return p[0][1]
    if (x >= p[n - 1][0]) return p[n - 1][1]
    const i = p.findIndex((q) => q[0] > x) - 1
    const h = p[i + 1][0] - p[i][0]
    const t = (x - p[i][0]) / h
    const y = (1 + 2 * t) * (1 - t) ** 2 * p[i][1] + t * (1 - t) ** 2 * h * m[i] + t * t * (3 - 2 * t) * p[i + 1][1] + t * t * (t - 1) * h * m[i + 1]
    return clamp(y, 0, 1)
  })
}
const sample = (t: Float32Array, v: number) => {
  const x = clamp(v, 0, 1) * 255
  const i = Math.min(254, Math.floor(x))
  return t[i] + (t[i + 1] - t[i]) * (x - i)
}

function toHsl(r: number, g: number, b: number): [number, number, number] {
  const hi = Math.max(r, g, b)
  const lo = Math.min(r, g, b)
  const d = hi - lo
  const l = (hi + lo) / 2
  if (d < 1e-6) return [0, 0, l]
  const h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, d / (1 - Math.abs(2 * l - 1) || 1), l]
}
function toRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return l + c / 2 - c * clamp(Math.min(k, 4 - k), 0, 1)
  }
  return [f(5), f(3), f(1)]
}

/** Tekerlekteki yönün rengi, parlaklığı değiştirmeden eklenecek biçimde. */
function tint([x, y]: number[]): [number, number, number] {
  const r = Math.min(1, Math.hypot(x, y))
  if (!r) return [0, 0, 0]
  const c = toRgb((Math.atan2(y, x) * 180 / Math.PI + 360) % 360, 1, 0.5)
  const luma = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722
  return [(c[0] - luma) * r, (c[1] - luma) * r, (c[2] - luma) * r]
}

const unpack = (data: string) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0))

const cubes = new WeakMap<Grade, Float32Array>()
/** Eğri, tekerlek, renk ve LUT ayarlarının hepsini tek renk küpünde toplar (RGBA, kırmızı en hızlı). */
export function bakeGrade(g: Grade): Float32Array {
  const had = cubes.get(g)
  if (had) return had
  const all = curveTable(g.curves.rgb)
  const own = [curveTable(g.curves.r), curveTable(g.curves.g), curveTable(g.curves.b)]
  const [low, mid, high] = [g.wheels.low, g.wheels.mid, g.wheels.high].map((w) => ({ c: tint(w), l: w[2] }))
  const hues = HUES.map((h) => ({ at: h.at, v: g.hsl[h.id] })).filter((h) => h.v?.some((x) => x))
  const lut = g.lut && { n: g.lut.size, data: unpack(g.lut.data), k: g.lutAmount / 100 }
  const out = new Float32Array(CUBE ** 3 * 4)
  let o = 0
  for (let bi = 0; bi < CUBE; bi++) for (let gi = 0; gi < CUBE; gi++) for (let ri = 0; ri < CUBE; ri++) {
    let c = [ri, gi, bi].map((v, i) => {
      let x = v / (CUBE - 1)
      x += (low.c[i] * 0.35 + low.l * 0.3) * (1 - x) ** 2
      x = clamp(x, 0, 1) ** 2 ** -(mid.c[i] * 1.1 + mid.l)
      return x * (1 + high.c[i] * 0.6 + high.l * 0.5)
    })
    if (hues.length) {
      let [h, s, l] = toHsl(...(c.map((x) => clamp(x, 0, 1)) as [number, number, number]))
      const base = s
      let dh = 0, ds = 0, dl = 0
      for (const { at, v } of hues) {
        const far = Math.abs(((h - at + 540) % 360) - 180)
        const near = HUES.map((q) => Math.abs(((q.at - at + 540) % 360) - 180)).filter((d) => d > 0)
        const w = Math.max(0, 1 - far / Math.min(60, Math.min(...near) * 1.2))
        dh += v![0] * 0.4 * w
        ds += (v![1] / 100) * w
        dl += (v![2] / 100) * w
      }
      h = (h + dh + 360) % 360
      s = clamp(s * (1 + ds), 0, 1)
      // Gri tonların rengi belirsizdir; parlaklıkları değişmesin.
      l = clamp(l + dl * 0.35 * Math.min(1, base * 2) * (1 - Math.abs(2 * l - 1)), 0, 1)
      c = toRgb(h, s, l)
    }
    c = c.map((x, i) => sample(own[i], sample(all, x)))
    if (lut) {
      const n = lut.n
      const p = c.map((x) => x * (n - 1))
      const a = p.map((x) => Math.min(n - 2, Math.floor(x)))
      const f = p.map((x, i) => x - a[i])
      const r = [0, 0, 0]
      for (let k = 0; k < 8; k++) {
        const d = [k & 1, (k >> 1) & 1, k >> 2]
        const w = d.reduce((q, v, i) => q * (v ? f[i] : 1 - f[i]), 1)
        if (!w) continue
        const at = ((a[2] + d[2]) * n * n + (a[1] + d[1]) * n + a[0] + d[0]) * 3
        for (let i = 0; i < 3; i++) r[i] += (w * lut.data[at + i]) / 255
      }
      c = c.map((x, i) => x + (r[i] - x) * lut.k)
    }
    out[o++] = c[0]
    out[o++] = c[1]
    out[o++] = c[2]
    out[o++] = 1
  }
  cubes.set(g, out)
  return out
}

/** .cube dosyasını okur. 33'ten büyük küpler seyreltilir. */
export function parseCube(text: string, name: string): NonNullable<Grade['lut']> {
  const size = Number(/^\s*LUT_3D_SIZE\s+(\d+)/m.exec(text)?.[1])
  if (!size) throw new Error('Bu LUT dosyası okunamadı. Üç boyutlu bir .cube dosyası seç.')
  const domain = (k: string, d: number) => new RegExp(`^\\s*DOMAIN_${k}\\s+(.+)`, 'm').exec(text)?.[1].trim().split(/\s+/).map(Number) ?? [d, d, d]
  const lo = domain('MIN', 0)
  const hi = domain('MAX', 1)
  if (lo.some((v) => v) || hi.some((v) => v !== 1)) throw new Error('Bu LUT log veya HDR görüntü için hazırlanmış. Rec.709 için hazırlanmış bir LUT seç.')
  const rows: number[] = []
  for (const line of text.split(/\r?\n/)) if (/^\s*[-\d.]/.test(line)) rows.push(...line.trim().split(/\s+/).slice(0, 3).map(Number))
  if (rows.length !== size ** 3 * 3 || rows.some((v) => !Number.isFinite(v))) throw new Error('LUT dosyası eksik veya bozuk.')
  const n = Math.min(CUBE, size)
  const at = (i: number) => Math.round((i / (n - 1)) * (size - 1))
  let bytes = ''
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
    const k = (at(b) * size * size + at(g) * size + at(r)) * 3
    for (let i = 0; i < 3; i++) bytes += String.fromCharCode(Math.round(clamp(rows[k + i], 0, 1) * 255))
  }
  return { name: name.replace(/\.cube$/i, ''), size: n, data: btoa(bytes) }
}
