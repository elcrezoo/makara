import type { Eq } from '../model'

/** Ses efektleri. Önizleme ve kayıt aynı düğümleri kullanır. */
export const VOICES = [
  { id: 'none', name: 'Yok' }, { id: 'clean', name: 'Net konuşma' }, { id: 'deep', name: 'Kalın' }, { id: 'thin', name: 'İnce' }, { id: 'phone', name: 'Telefon' }, { id: 'robot', name: 'Robot' },
  { id: 'echo', name: 'Yankı' }, { id: 'hall', name: 'Salon' }, { id: 'under', name: 'Boğuk' },
]
type Chain = { input: AudioNode; output: AudioNode }

const filter = (ctx: BaseAudioContext, type: BiquadFilterType, hz: number, q = 0.7) => new BiquadFilterNode(ctx, { type, frequency: hz, Q: q })

/** Gecikmesi sürekli kayan iki okuma ucuyla perdeyi değiştirir; uçlar birbirine yumuşakça geçer. */
function pitch(ctx: BaseAudioContext, ratio: number): Chain {
  const span = 0.09
  const input = new GainNode(ctx)
  const output = new GainNode(ctx)
  const n = Math.round((span / Math.abs(1 - ratio)) * ctx.sampleRate)
  const ramp = ctx.createBuffer(2, n, ctx.sampleRate)
  for (let i = 0; i < n; i++) {
    const p = i / n
    ramp.getChannelData(0)[i] = (ratio < 1 ? p : 1 - p) * span
    ramp.getChannelData(1)[i] = Math.sin(p * Math.PI)
  }
  for (const phase of [0, 0.5]) {
    const src = new AudioBufferSourceNode(ctx, { buffer: ramp, loop: true })
    const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 })
    const delay = new DelayNode(ctx, { maxDelayTime: 1, delayTime: 0 })
    const gain = new GainNode(ctx, { gain: 0 })
    src.connect(split)
    split.connect(delay.delayTime, 0)
    split.connect(gain.gain, 1)
    input.connect(delay).connect(gain).connect(output)
    src.start(0, (phase * n) / ctx.sampleRate)
  }
  return { input, output }
}

function reverb(ctx: BaseAudioContext) {
  const n = Math.round(ctx.sampleRate * 1.8)
  const b = ctx.createBuffer(2, n, ctx.sampleRate)
  let seed = 7
  for (const ch of [0, 1]) {
    const d = b.getChannelData(ch)
    for (let i = 0; i < n; i++) {
      seed = (seed * 16807) % 2147483647
      d[i] = (seed / 1073741823 - 1) * (1 - i / n) ** 3
    }
  }
  return new ConvolverNode(ctx, { buffer: b })
}

/** Ses efekti ile dengeleyiciyi art arda bağlar. İkisi de yoksa null. */
export function voice(ctx: BaseAudioContext, id: string, eq?: Eq): Chain | null {
  const fx = effect(ctx, id)
  if (!eq?.some((v) => v)) return fx
  const low = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 180, gain: eq[0] })
  const mid = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 1200, Q: 0.8, gain: eq[1] })
  const high = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 5000, gain: eq[2] })
  low.connect(mid).connect(high)
  if (fx) fx.output.connect(low)
  return { input: fx?.input ?? low, output: high }
}

function effect(ctx: BaseAudioContext, id: string): Chain | null {
  if (id === 'deep') return pitch(ctx, 0.76)
  if (id === 'thin') return pitch(ctx, 1.42)
  const input = new GainNode(ctx)
  const output = new GainNode(ctx)
  if (id === 'phone') input.connect(filter(ctx, 'highpass', 500)).connect(filter(ctx, 'lowpass', 2800)).connect(new GainNode(ctx, { gain: 1.6 })).connect(output)
  else if (id === 'clean') {
    // Uğultu kesilir, sesin anlaşılan bölgesi öne çıkar, yüksek ve alçak yerler birbirine yaklaşır.
    input.connect(filter(ctx, 'highpass', 90)).connect(new BiquadFilterNode(ctx, { type: 'peaking', frequency: 300, Q: 1, gain: -3 }))
      .connect(new BiquadFilterNode(ctx, { type: 'peaking', frequency: 3200, Q: 0.8, gain: 4 }))
      .connect(new DynamicsCompressorNode(ctx, { threshold: -26, ratio: 3.5, attack: 0.005, release: 0.18, knee: 12 })).connect(output)
  } else if (id === 'under') input.connect(filter(ctx, 'lowpass', 480)).connect(new GainNode(ctx, { gain: 1.3 })).connect(output)
  else if (id === 'robot') {
    const ring = new GainNode(ctx, { gain: 0 })
    const osc = new OscillatorNode(ctx, { type: 'square', frequency: 55 })
    osc.connect(ring.gain)
    osc.start()
    input.connect(ring).connect(output)
  } else if (id === 'echo') {
    const delay = new DelayNode(ctx, { maxDelayTime: 1, delayTime: 0.28 })
    input.connect(output)
    input.connect(delay).connect(new GainNode(ctx, { gain: 0.45 })).connect(output)
    delay.connect(new GainNode(ctx, { gain: 0.45 })).connect(delay)
  } else if (id === 'hall') {
    input.connect(new GainNode(ctx, { gain: 0.75 })).connect(output)
    input.connect(reverb(ctx)).connect(new GainNode(ctx, { gain: 0.5 })).connect(output)
  } else return null
  return { input, output }
}
