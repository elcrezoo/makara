import {
  AudioSample, AudioSampleSource, canEncodeAudio, EncodedAudioPacketSource, EncodedVideoPacketSource, Mp4OutputFormat, NullTarget, Output, StreamTarget, VideoSample, VideoSampleSource, type EncodedPacket,
} from 'mediabunny'
import { RATE } from './audio'

type Meta<T> = T | undefined
export type Sink = {
  video(p: EncodedPacket, meta: Meta<EncodedVideoChunkMetadata>): void
  audio(p: EncodedPacket, meta: Meta<EncodedAudioChunkMetadata>): void
}
const bytes = (d: AllowSharedBufferSource) => (ArrayBuffer.isView(d) ? new Uint8Array(d.buffer as ArrayBuffer, d.byteOffset, d.byteLength) : new Uint8Array(d as ArrayBuffer)).slice()

/** Görüntüyü ve sesi bir kez sıkıştırır; kayıt ve bütün yayınlar aynı paketleri kullanır. */
export type EncoderOptions = { width: number; height: number; fps: number; kbps: number; audioKbps: number; encoder: 'auto' | 'gpu' | 'cpu' }
/** Boyut ve kare hızına yeten en düşük H.264 düzeyi. */
function levelOf(width: number, height: number, fps: number) {
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16)
  const rate = blocks * fps
  return blocks <= 3600 && rate <= 108000 ? '1f' : blocks <= 8192 && rate <= 245760 ? '28' : blocks <= 8704 && rate <= 522240 ? '2a' : blocks <= 22080 && rate <= 589824 ? '32' : blocks <= 36864 && rate <= 983040 ? '33' : '34'
}

export class Encoder {
  private output = new Output({ format: new Mp4OutputFormat({ fastStart: 'fragmented' }), target: new NullTarget() })
  private video: VideoSampleSource
  private sound: AudioSampleSource
  private sinks = new Set<Sink>()
  private vMeta: Meta<EncodedVideoChunkMetadata>
  private aMeta: Meta<EncodedAudioChunkMetadata>
  private waiting = 0
  private force = true
  private last = -1
  private started = false
  dropped = 0
  frames = 0
  /** Akışın tanımı ilk paketlerle belli olur. */
  readonly ready: Promise<{ avc: Uint8Array; aac: Uint8Array }>
  private known!: (v: { avc: Uint8Array; aac: Uint8Array }) => void

  private constructor(private fps: number, kbps: number, audioKbps: number, hardware: HardwareAcceleration, codec: string, private fail: (e: Error) => void) {
    this.ready = new Promise((ok) => { this.known = ok })
    this.video = new VideoSampleSource({
      codec: 'avc', bitrate: kbps * 1000, bitrateMode: 'constant', latencyMode: 'realtime', keyFrameInterval: 2, hardwareAcceleration: hardware, fullCodecString: codec,
      onEncodedPacket: (p, m) => {
        if (m?.decoderConfig) this.vMeta = m
        this.check()
        for (const s of this.sinks) s.video(p, this.vMeta)
      },
    })
    this.sound = new AudioSampleSource({
      codec: 'aac', bitrate: audioKbps * 1000,
      onEncodedPacket: (p, m) => {
        if (m?.decoderConfig) this.aMeta = m
        this.check()
        for (const s of this.sinks) s.audio(p, this.aMeta)
      },
    })
    this.output.addVideoTrack(this.video, { frameRate: fps })
    this.output.addAudioTrack(this.sound)
  }

  static async create({ width, height, fps, kbps, audioKbps, encoder }: EncoderOptions, fail: (e: Error) => void) {
    if (!(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: RATE, bitrate: audioKbps * 1000 }))) {
      const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
      registerAacEncoder()
    }
    const base = { codec: `avc1.6400${levelOf(width, height, fps)}`, width, height, framerate: fps, bitrate: kbps * 1000, bitrateMode: 'constant' as const, latencyMode: 'realtime' as const }
    const can = async (hardwareAcceleration: HardwareAcceleration) => !!(await VideoEncoder.isConfigSupported({ ...base, hardwareAcceleration }).catch(() => null))?.supported
    const order: HardwareAcceleration[] = encoder === 'cpu' ? ['prefer-software', 'no-preference'] : ['prefer-hardware', 'no-preference']
    let mode: HardwareAcceleration | undefined
    for (const h of order) if (!mode && (await can(h))) mode = h
    if (!mode) throw new Error('Bu bilgisayar seçtiğin görüntü boyutunu ve kare hızını hazırlayamıyor. Daha düşük bir ayar seç ya da ekran kartı sürücünü güncelle.')
    if (encoder === 'gpu' && mode !== 'prefer-hardware') throw new Error('Ekran kartın bu ayarı hazırlayamıyor. Kodlayıcıyı Otomatik yap.')
    const e = new Encoder(fps, kbps, audioKbps, mode, base.codec, fail)
    await e.output.start()
    e.started = true
    return e
  }

  private check() {
    const v = this.vMeta?.decoderConfig?.description
    const a = this.aMeta?.decoderConfig?.description
    if (v && a) this.known({ avc: bytes(v), aac: bytes(a) })
  }

  /** `t`: ses saatine göre saniye. Bilgisayar yetişemezse kare atlanır. */
  frame(canvas: HTMLCanvasElement, t: number) {
    if (!this.started) return
    // Zamanlayıcı birkaç milisaniye oynar; kareler eşit aralığa oturtulur, dosya sabit hızlı olur.
    t = Math.round(t * this.fps) / this.fps
    const next = this.last + 1 / this.fps
    if (t < next - 1e-6) {
      if (next - t > 1.5 / this.fps) return
      t = next
    }
    if (this.waiting > 4) {
      this.dropped++
      return
    }
    this.last = t
    this.waiting++
    this.frames++
    const s = new VideoSample(canvas, { timestamp: t, duration: 1 / this.fps })
    const keyFrame = this.force
    this.force = false
    this.video.add(s, keyFrame ? { keyFrame } : undefined).catch(this.fail).finally(() => {
      this.waiting--
      s.close()
    })
  }

  block(t: number, data: Float32Array) {
    if (!this.started || t < 0) return
    const s = new AudioSample({ data: data as Float32Array<ArrayBuffer>, format: 'f32-planar', numberOfChannels: 2, sampleRate: RATE, timestamp: t })
    this.sound.add(s).catch(this.fail).finally(() => s.close())
  }

  add(s: Sink) {
    this.sinks.add(s)
    // Yeni katılan beklemeden başlasın.
    this.force = true
  }
  remove(s: Sink) { this.sinks.delete(s) }
  get used() { return this.sinks.size > 0 }

  async close() {
    this.started = false
    await this.output.cancel().catch(() => {})
  }
}

/** Paketleri MP4 dosyasına yazar. Dosya parçalıdır: uygulama aniden kapansa da o ana kadarki bölüm açılır. */
export class Recorder implements Sink {
  private output: Output
  private v = new EncodedVideoPacketSource('avc')
  private a = new EncodedAudioPacketSource('aac')
  /** Kayıttaki sıfır anı; ilk anahtar kareyle belli olur. */
  private base: number | null = null
  private first = { video: true, audio: true }
  private end = 0
  private sound = 0
  paused = false
  bytes = 0
  private chain: Promise<unknown>

  constructor(private file: number, private fps: number, private fail: (e: Error) => void) {
    const target = new StreamTarget(new WritableStream({
      write: async (c) => {
        this.bytes = Math.max(this.bytes, c.position + c.data.byteLength)
        await window.desktop!.recWrite(this.file, c.position, c.data)
      },
    }))
    this.output = new Output({ format: new Mp4OutputFormat({ fastStart: 'fragmented', minimumFragmentDuration: 1 }), target })
    this.output.addVideoTrack(this.v, { frameRate: fps })
    this.output.addAudioTrack(this.a)
    this.chain = this.output.start()
  }
  get seconds() { return this.end }

  private run(fn: () => Promise<unknown>) {
    this.chain = this.chain.then(fn)
    this.chain.catch((e: Error) => this.fail(e))
  }

  video(p: EncodedPacket, meta: Meta<EncodedVideoChunkMetadata>) {
    if (this.paused) {
      this.base = null
      return
    }
    if (this.base === null) {
      if (p.type !== 'key') return
      // Duraklatmadan sonra kayıt kaldığı yerden sürer.
      this.base = p.timestamp - this.end
    }
    const timestamp = p.timestamp - this.base
    this.end = timestamp + 1 / this.fps
    const m = this.first.video ? meta : undefined
    this.first.video = false
    this.run(() => this.v.add(p.clone({ timestamp }), m))
  }

  audio(p: EncodedPacket, meta: Meta<EncodedAudioChunkMetadata>) {
    if (this.paused || this.base === null) return
    const timestamp = p.timestamp - this.base
    if (timestamp < this.sound) return
    this.sound = timestamp + p.duration - 0.001
    const m = this.first.audio ? meta : undefined
    this.first.audio = false
    this.run(() => this.a.add(p.clone({ timestamp }), m))
  }

  async stop() {
    await this.chain.catch(() => {})
    try { await this.output.finalize() } finally { await window.desktop!.recClose(this.file) }
  }
}
