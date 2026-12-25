/** Sentezlenmiş kısa sesler: dosya indirmek gerekmez, telif sorunu yoktur. */
const RATE = 48000
const { sin, exp, PI, random, floor, min, max } = Math
const TAU = 2 * PI
type Fn = (t: number, n: number) => number
type Def = { id: string; name: string; seconds: number; make: () => Fn }

/** Kayan süzgeçten geçmiş gürültü. */
function noise(hz: (t: number) => number, q = 0.5): (t: number) => number {
  let low = 0, band = 0
  return (t) => {
    const f = min(1.2, 2 * sin((PI * hz(t)) / RATE))
    low += f * band
    band += f * (random() * 2 - 1 - low - q * band)
    return band
  }
}
/** Sıklığı zamanla değişen dalga. */
function tone(hz: (t: number) => number, shape: (p: number) => number = sin): (t: number) => number {
  let p = 0
  return (t) => shape((p += (TAU * hz(t)) / RATE))
}
const square = (p: number) => (sin(p) > 0 ? 1 : -1)
const bell = (hz: number, t: number, d: number) => (t < 0 ? 0 : (sin(TAU * hz * t) + 0.5 * sin(TAU * hz * 2.76 * t) * exp(-t * 9) + 0.25 * sin(TAU * hz * 5.4 * t) * exp(-t * 18)) * exp(-t * d))

export const SOUNDS: Def[] = [
  { id: 'vuus', name: 'Vuuş', seconds: 0.6, make: () => { const n = noise((t) => 500 + 5000 * sin(PI * min(1, t / 0.6)) ** 2); return (t) => n(t) * sin(PI * t / 0.6) ** 2 * 0.9 } },
  { id: 'hizlivuus', name: 'Hızlı vuuş', seconds: 0.3, make: () => { const n = noise((t) => 7000 - 18000 * t, 0.4); return (t) => n(t) * sin(PI * min(1, t / 0.3)) ** 3 } },
  { id: 'pop', name: 'Pop', seconds: 0.18, make: () => { const o = tone((t) => 320 + 900 * exp(-t * 45)); return (t) => o(t) * exp(-t * 26) } },
  { id: 'baloncuk', name: 'Baloncuk', seconds: 0.25, make: () => { const o = tone((t) => 300 + 3200 * t); return (t) => o(t) * exp(-t * 14) * min(1, t * 200) } },
  { id: 'tik', name: 'Tık', seconds: 0.08, make: () => { const n = noise(() => 4200, 0.3); return (t) => n(t) * exp(-t * 130) * 1.4 } },
  { id: 'zil', name: 'Zil', seconds: 1.6, make: () => (t) => bell(1320, t, 3.2) * 0.6 },
  { id: 'bildirim', name: 'Bildirim', seconds: 1.1, make: () => (t) => (bell(880, t, 6) + bell(1318, t - 0.13, 5)) * 0.5 },
  { id: 'para', name: 'Jeton', seconds: 0.7, make: () => { const o = tone((t) => (t < 0.08 ? 988 : 1319), square); return (t) => o(t) * 0.3 * exp(-max(0, t - 0.08) * 7) } },
  { id: 'dogru', name: 'Doğru', seconds: 0.9, make: () => (t) => [523, 659, 784].reduce((a, f, i) => a + bell(f, t - i * 0.09, 5), 0) * 0.4 },
  { id: 'yanlis', name: 'Yanlış', seconds: 0.6, make: () => { const o = tone((t) => (t < 0.22 ? 190 : 140), square); return (t) => o(t) * 0.35 * (t % 0.24 < 0.2 ? 1 : 0) * exp(-t * 2) } },
  { id: 'patlama', name: 'Darbe', seconds: 1.6, make: () => { const o = tone((t) => 38 + 110 * exp(-t * 18)); const n = noise((t) => 200 + 3000 * exp(-t * 9), 0.8); return (t) => o(t) * exp(-t * 3) + n(t) * exp(-t * 8) * 0.5 } },
  { id: 'yukselis', name: 'Yükseliş', seconds: 2, make: () => { const n = noise((t) => 200 + 1700 * t * t); const o = tone((t) => 110 + 220 * t * t); return (t) => (n(t) * 0.7 + o(t) * 0.25) * (t / 2) ** 2 * (t > 1.97 ? (2 - t) / 0.03 : 1) } },
  { id: 'davul', name: 'Davul', seconds: 0.4, make: () => { const o = tone((t) => 52 + 130 * exp(-t * 32)); return (t) => o(t) * exp(-t * 9) } },
  { id: 'alkis', name: 'El çırpma', seconds: 0.35, make: () => { const n = noise(() => 1500, 0.6); return (t) => n(t) * (exp(-((t % 0.012) * 250)) * (t < 0.036 ? 1 : 0) + (t >= 0.036 ? exp(-(t - 0.036) * 22) : 0)) * 1.2 } },
  { id: 'kamera', name: 'Deklanşör', seconds: 0.3, make: () => { const n = noise(() => 5200, 0.5); return (t) => n(t) * (exp(-t * 90) + (t > 0.12 ? exp(-(t - 0.12) * 60) : 0)) * 1.1 } },
  { id: 'daktilo', name: 'Daktilo', seconds: 1.2, make: () => { const n = noise(() => 3300, 0.4); return (t) => n(t) * exp(-(t % 0.11) * 95) * (0.7 + 0.5 * sin(floor(t / 0.11) * 7)) } },
  { id: 'bozulma', name: 'Dijital bozulma', seconds: 0.5, make: () => { let v = 0; return (t, n) => { if (n % (20 + floor(180 * ((t * 13) % 1))) === 0) v = random() * 2 - 1; return v * 0.5 * (sin(t * 90) > -0.3 ? 1 : 0) * (1 - t / 0.5) } } },
  { id: 'kalp', name: 'Kalp atışı', seconds: 1.8, make: () => { const o = tone(() => 55); return (t) => { const x = t % 0.9; return o(t) * (exp(-x * 16) * min(1, x * 80) + (x > 0.22 ? exp(-(x - 0.22) * 14) * 0.8 : 0)) } } },
  { id: 'lazer', name: 'Lazer', seconds: 0.35, make: () => { const o = tone((t) => 180 + 2600 * exp(-t * 11), square); return (t) => o(t) * 0.3 * exp(-t * 7) } },
  { id: 'saat', name: 'Saat', seconds: 2, make: () => { const n = noise(() => 3600, 0.2); return (t) => n(t) * exp(-(t % 0.5) * 120) * (floor(t / 0.5) % 2 ? 0.7 : 1.1) } },
]

export function wav(channels: Float32Array[], rate = RATE): Blob {
  const n = channels[0].length
  const c = channels.length
  const v = new DataView(new ArrayBuffer(44 + n * c * 2))
  const str = (at: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + n * c * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, c, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * c * 2, true); v.setUint16(32, c * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * c * 2, true)
  for (let i = 0, at = 44; i < n; i++) for (let ch = 0; ch < c; ch++, at += 2) v.setInt16(at, max(-1, min(1, channels[ch][i])) * 32767, true)
  return new Blob([v.buffer as ArrayBuffer], { type: 'audio/wav' })
}

const made = new Map<string, Blob>()
export function soundFile(id: string): Blob {
  const had = made.get(id)
  if (had) return had
  const d = SOUNDS.find((s) => s.id === id)!
  const fn = d.make()
  const data = new Float32Array(Math.round(d.seconds * RATE))
  let peak = 0
  for (let i = 0; i < data.length; i++) peak = max(peak, Math.abs((data[i] = fn(i / RATE, i))))
  for (let i = 0; i < data.length; i++) data[i] *= (0.85 / (peak || 1)) * min(1, (data.length - i) / 240)
  const blob = wav([data])
  made.set(id, blob)
  return blob
}
