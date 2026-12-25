import { useStudio } from './state'

export const RATE = 48000
const BLOCK = 1024
/** Karışımı bloklar hâlinde, örnek sayısına bağlı zamanıyla verir: görüntü de aynı saati kullanır. */
const TAP = `registerProcessor('cikis', class extends AudioWorkletProcessor {
  constructor() { super(); this.n = 0; this.at = 0; this.b = new Float32Array(${BLOCK * 2}) }
  process([i]) {
    if (!this.n) this.at = currentFrame
    const l = i[0], r = i[1] ?? l
    if (l) { this.b.set(l, this.n); this.b.set(r, ${BLOCK} + this.n) }
    this.n += 128
    if (this.n === ${BLOCK}) { this.port.postMessage({ at: this.at, data: this.b }, [this.b.buffer]); this.b = new Float32Array(${BLOCK * 2}); this.n = 0 }
    return true
  }
})`

type Input = { stream: MediaStream; node: MediaStreamAudioSourceNode }
type Strip = { gain: GainNode; meter: AnalyserNode; input: Input | null; want: string; busy: string }

const systemStream = async () => {
  const mandatory = { chromeMediaSource: 'desktop' }
  // İlk yol pencere açılır açılmaz çalışır; bazı sistemlerde yalnız ikincisi ses verir.
  const s = await navigator.mediaDevices.getUserMedia({ audio: { mandatory }, video: { mandatory: { ...mandatory, maxWidth: 16, maxHeight: 16, maxFrameRate: 1 } } } as unknown as MediaStreamConstraints)
    .catch(() => navigator.mediaDevices.getDisplayMedia({ audio: true, video: { frameRate: 1 } }))
  if (!s.getAudioTracks().length) throw new Error('Ses yok')
  return s
}

/** Mikrofon ve bilgisayar sesi, ses düzeyleriyle tek karışımda toplanır. */
export class Mixer {
  readonly ctx = new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' })
  private strips: Record<'mic' | 'system', Strip>
  onBlock: ((at: number, data: Float32Array) => void) | null = null
  private bus: AudioNode
  private closed = false

  constructor() {
    // Sesler üst üste binince çatlamasın.
    const limit = this.ctx.createDynamicsCompressor()
    limit.threshold.value = -3
    limit.knee.value = 0
    limit.ratio.value = 20
    limit.attack.value = 0.002
    limit.release.value = 0.15
    this.bus = limit
    const strip = (): Strip => {
      const gain = this.ctx.createGain()
      const meter = this.ctx.createAnalyser()
      meter.fftSize = 1024
      gain.connect(meter)
      gain.connect(limit)
      return { gain, meter, input: null, want: '', busy: '' }
    }
    this.strips = { mic: strip(), system: strip() }
  }

  async start() {
    const url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }))
    await this.ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url))
    if (this.closed) return
    const tap = new AudioWorkletNode(this.ctx, 'cikis', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 2, channelCountMode: 'explicit' })
    tap.port.onmessage = (e: MessageEvent<{ at: number; data: Float32Array }>) => this.onBlock?.(e.data.at / RATE, e.data.data)
    this.bus.connect(tap)
    // Çıkışı sessizdir; yalnızca işlemcinin çalışması için bağlanır.
    tap.connect(this.ctx.destination)
    void this.ctx.resume()
  }

  /** Ayarlara uyar: gerekli girişleri açar, kapatılanları bırakır. */
  sync() {
    const { mic, system } = useStudio.getState().doc
    this.set('mic', mic, mic.on ? `mic:${mic.device}:${mic.clean}` : '', () => navigator.mediaDevices.getUserMedia({
      audio: { ...(mic.device ? { deviceId: { exact: mic.device } } : {}), echoCancellation: false, noiseSuppression: mic.clean, autoGainControl: mic.clean },
    }), 'Mikrofon açılamadı. Takılı olduğuna ve Windows gizlilik ayarlarında izinli olduğuna bak.')
    this.set('system', system, system.on ? 'system' : '', systemStream, 'Bilgisayar sesi alınamadı.')
  }

  private set(id: 'mic' | 'system', c: { on: boolean; volume: number }, want: string, open: () => Promise<MediaStream>, error: string) {
    const s = this.strips[id]
    s.gain.gain.setTargetAtTime(c.on ? c.volume : 0, this.ctx.currentTime, 0.02)
    if (s.want === want) return
    s.want = want
    const problem = (text?: string) => useStudio.setState((x) => {
      const { [id]: _, ...rest } = x.problems
      return { problems: text ? { ...rest, [id]: text } : rest }
    })
    s.input?.node.disconnect()
    s.input?.stream.getTracks().forEach((t) => t.stop())
    s.input = null
    problem()
    if (!want) return
    void open().then((stream) => {
      if (this.closed || s.want !== want) return stream.getTracks().forEach((t) => t.stop())
      const node = this.ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()))
      node.connect(s.gain)
      s.input = { stream, node }
      stream.getAudioTracks()[0].onended = () => {
        if (s.input?.stream === stream) problem(error)
      }
    }, () => { if (s.want === want) problem(error) })
  }

  /** Bildirim sesi: sen de duyarsın. Bilgisayar sesi zaten alınıyorsa karışıma ikinci kez eklenmez. */
  async play(file: Blob) {
    const node = this.ctx.createBufferSource()
    node.buffer = await this.ctx.decodeAudioData(await file.arrayBuffer())
    node.connect(this.ctx.destination)
    if (!this.strips.system.input) node.connect(this.bus)
    node.start()
  }

  /** Ses düzeyi, 0 ile 1 arasında; -60 dB sessiz sayılır. */
  level(id: 'mic' | 'system') {
    const { meter } = this.strips[id]
    const b = new Float32Array(meter.fftSize)
    meter.getFloatTimeDomainData(b)
    let top = 0
    for (const v of b) top = Math.max(top, Math.abs(v))
    return top < 0.001 ? 0 : Math.min(1, 1 + Math.log10(top) / 3)
  }

  close() {
    this.closed = true
    for (const s of Object.values(this.strips)) {
      s.want = ''
      s.input?.stream.getTracks().forEach((t) => t.stop())
    }
    void this.ctx.close()
  }
}
