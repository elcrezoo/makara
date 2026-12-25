import { AudioBufferSink } from 'mediabunny'
import { openInput, type Media } from './media'

/** Dalga biçimi: saniyede PEAKS değer, 0-1 arası. */
export const PEAKS = 50

/** Dosyanın sesini tek kanala indirip parça parça verir. */
async function eachMono(m: Media, fn: (data: Float32Array, at: number, rate: number) => void, from = 0, to = Infinity) {
  const input = openInput(m)
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track || !(await track.canDecode())) return false
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(from, to)) {
      const out = new Float32Array(buffer.length)
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const d = buffer.getChannelData(ch)
        for (let i = 0; i < d.length; i++) out[i] += d[i] / buffer.numberOfChannels
      }
      fn(out, timestamp, buffer.sampleRate)
    }
    return true
  } finally {
    input.dispose()
  }
}

const cache = new Map<string, Promise<Float32Array>>()
export function peaksOf(m: Media): Promise<Float32Array> {
  const key = `${m.id}:${m.url}`
  let p = cache.get(key)
  if (!p) {
    p = (async () => {
      const out = new Float32Array(Math.ceil(m.duration * PEAKS) + 1)
      await eachMono(m, (d, at, rate) => {
        for (let i = 0; i < d.length; i += 4) {
          const k = Math.floor((at + i / rate) * PEAKS)
          if (k >= 0 && k < out.length) out[k] = Math.max(out[k], Math.abs(d[i]))
        }
      })
      return out
    })().catch(() => new Float32Array(1))
    cache.set(key, p)
  }
  return p
}

/** Konuşma tanıma için 16 kHz tek kanal ses. */
export async function speechOf(m: Media, from: number, to: number): Promise<Float32Array> {
  const RATE = 16000
  const out = new Float32Array(Math.ceil((to - from) * RATE))
  const count = new Uint16Array(out.length)
  await eachMono(m, (d, at, rate) => {
    if (rate < RATE) {
      const first = Math.ceil((at - from) * RATE)
      for (let k = Math.max(0, first); k < out.length; k++) {
        const x = (from + k / RATE - at) * rate
        const i = Math.floor(x)
        if (i >= d.length) break
        if (i >= 0) { out[k] = d[i] + ((d[i + 1] ?? d[i]) - d[i]) * (x - i); count[k] = 1 }
      }
      return
    }
    for (let i = 0; i < d.length; i++) {
      const k = Math.floor((at - from + i / rate) * RATE)
      if (k >= 0 && k < out.length) { out[k] += d[i]; count[k]++ }
    }
  }, from, to)
  for (let i = 0; i < out.length; i++) if (count[i] > 1) out[i] /= count[i]
  return out
}

/** Ses yükselmelerinden vuruş aralığını ve başlangıcını bulur, düzenli vuruşları döndürür. */
export function findBeats(energy: Float32Array, rate: number): number[] {
  const n = energy.length
  if (n < rate * 2) return []
  const flux = new Float32Array(n)
  for (let i = 1; i < n; i++) flux[i] = Math.max(0, energy[i] - energy[i - 1])
  let best = 0
  let lag = 0
  for (let l = Math.round(rate * 0.33); l <= Math.round(rate * 1); l++) {
    let s = 0
    for (let i = l; i < n; i++) s += flux[i] * (flux[i - l] + 0.5 * (flux[i - 2 * l] ?? 0))
    // İnsanların en kolay hissettiği hız dakikada 120 vuruş civarıdır.
    s *= Math.exp(-0.5 * (Math.log2(l / rate / 0.5) / 0.7) ** 2)
    if (s > best) { best = s; lag = l }
  }
  if (!best) return []
  // Uzun parçada kaymasın diye aralık, bütün vuruşların toplamına göre inceltilir.
  let period = lag
  let phase = 0
  best = 0
  for (let d = -0.5; d <= 0.5; d += 0.05) for (let p = 0; p < lag; p++) {
    let s = 0
    for (let x = p; x < n; x += lag + d) s += flux[Math.round(x)] ?? 0
    if (s > best) { best = s; period = lag + d; phase = p }
  }
  const out: number[] = []
  for (let x = phase; x < n; x += period) out.push(Math.round((x / rate) * 1000) / 1000)
  return out
}

export async function beatsOf(m: Media): Promise<number[]> {
  const RATE = 100
  const sum = new Float32Array(Math.ceil(m.duration * RATE) + 1)
  let low = 0
  await eachMono(m, (d, at, rate) => {
    const k = 1 - Math.exp((-2 * Math.PI * 160) / rate)
    for (let i = 0; i < d.length; i++) {
      low += (d[i] - low) * k
      const b = Math.floor((at + i / rate) * RATE)
      if (b >= 0 && b < sum.length) sum[b] += low * low
    }
  })
  for (let i = 0; i < sum.length; i++) sum[i] = Math.sqrt(sum[i])
  return findBeats(sum, RATE)
}
