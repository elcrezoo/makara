import { randomBytes } from 'node:crypto'
import net from 'node:net'
import tls from 'node:tls'

/** Yayın sunucusuna gönderilecek akışın değişmeyen bilgisi. */
export type StreamInfo = { width: number; height: number; fps: number; videoKbps: number; audioKbps: number; sampleRate: number; avc: Uint8Array; aac: Uint8Array }
export type LiveState = { state: 'connecting' | 'live' | 'retry' | 'error' | 'off'; message?: string; kbps?: number; dropped?: number }
export type Packet = { kind: 'video' | 'audio'; key: boolean; ms: number; data: Uint8Array }

// --- AMF0 -----------------------------------------------------------------------

type Amf = string | number | boolean | null | { [k: string]: Amf }

const text = (s: string) => {
  const b = Buffer.from(s)
  const n = Buffer.alloc(2)
  n.writeUInt16BE(b.length)
  return Buffer.concat([n, b])
}
function amf(v: Amf): Buffer {
  if (v === null) return Buffer.from([5])
  if (typeof v === 'boolean') return Buffer.from([1, v ? 1 : 0])
  if (typeof v === 'string') return Buffer.concat([Buffer.from([2]), text(v)])
  if (typeof v === 'number') {
    const b = Buffer.alloc(9)
    b.writeDoubleBE(v, 1)
    return b
  }
  return Buffer.concat([Buffer.from([3]), ...Object.entries(v).flatMap(([k, x]) => [text(k), amf(x)]), Buffer.from([0, 0, 9])])
}
export const encodeAmf = (...v: Amf[]) => Buffer.concat(v.map(amf))

export function decodeAmf(b: Buffer): Amf[] {
  let i = 0
  const str = () => {
    const n = b.readUInt16BE(i)
    i += 2 + n
    return b.toString('utf8', i - n, i)
  }
  const fields = () => {
    const o: { [k: string]: Amf } = {}
    while (i + 3 <= b.length) {
      const k = str()
      if (!k && b[i] === 9) {
        i++
        break
      }
      o[k] = value()
    }
    return o
  }
  const value = (): Amf => {
    switch (b[i++]) {
      case 0: i += 8; return b.readDoubleBE(i - 8)
      case 1: return b[i++] !== 0
      case 2: return str()
      case 3: return fields()
      case 8: i += 4; return fields()
      case 5: case 6: return null
      case 10: {
        const n = b.readUInt32BE(i)
        i += 4
        return Object.fromEntries(Array.from({ length: n }, (_, k) => [k, value()]))
      }
      case 11: i += 10; return b.readDoubleBE(i - 10)
      default: throw new Error('Bilinmeyen AMF türü')
    }
  }
  const out: Amf[] = []
  while (i < b.length) out.push(value())
  return out
}

// --- Parçalı ileti akışı -----------------------------------------------------------

const OUT_CHUNK = 4096
const LONG = 0xffffff

export function chunks(channel: number, type: number, stream: number, ms: number, body: Uint8Array, size = OUT_CHUNK): Buffer {
  const long = ms >= LONG
  const ext = Buffer.alloc(long ? 4 : 0)
  if (long) ext.writeUInt32BE(ms >>> 0)
  const head = Buffer.alloc(12)
  head[0] = channel
  head.writeUIntBE(long ? LONG : ms, 1, 3)
  head.writeUIntBE(body.length, 4, 3)
  head[7] = type
  head.writeUInt32LE(stream, 8)
  const parts: Uint8Array[] = [head, ext, body.subarray(0, size)]
  for (let i = size; i < body.length; i += size) parts.push(Buffer.from([0xc0 | channel]), ext, body.subarray(i, i + size))
  return Buffer.concat(parts)
}

type Message = { type: number; body: Buffer }
/** Sunucudan gelen parçaları iletiye çevirir. */
export class Reader {
  private buf = Buffer.alloc(0)
  private size = 128
  private streams = new Map<number, { length: number; type: number; long: boolean; parts: Buffer[]; got: number }>()

  push(data: Buffer): Message[] {
    this.buf = Buffer.concat([this.buf, data])
    const out: Message[] = []
    for (;;) {
      const m = this.next()
      if (m === undefined) return out
      if (!m) continue
      if (m.type === 1) this.size = m.body.readUInt32BE(0) & 0x7fffffff
      out.push(m)
    }
  }

  private next(): Message | null | undefined {
    const b = this.buf
    if (b.length < 1) return
    const fmt = b[0] >> 6
    let id = b[0] & 63
    let i = 1
    if (id === 0) {
      if (b.length < 2) return
      id = b[1] + 64
      i = 2
    } else if (id === 1) {
      if (b.length < 3) return
      id = b[1] + b[2] * 256 + 64
      i = 3
    }
    const head = [11, 7, 3, 0][fmt]
    if (b.length < i + head) return
    const old = this.streams.get(id)
    if (!old && fmt === 3) throw new Error('Sunucunun yanıtı anlaşılamadı.')
    const s = old ?? { length: 0, type: 0, long: false, parts: [], got: 0 }
    let { length, type, long } = s
    if (fmt < 3) long = b.readUIntBE(i, 3) === LONG
    if (fmt < 2) {
      length = b.readUIntBE(i + 3, 3)
      type = b[i + 6]
    }
    i += head + (long ? 4 : 0)
    const n = Math.min(this.size, length - s.got)
    if (b.length < i + n) return
    s.parts.push(b.subarray(i, i + n))
    Object.assign(s, { length, type, long, got: s.got + n })
    this.streams.set(id, s)
    this.buf = b.subarray(i + n)
    if (s.got < length) return null
    const body = Buffer.concat(s.parts)
    s.parts = []
    s.got = 0
    return { type, body }
  }
}

// --- Yayın ----------------------------------------------------------------------

const RETRY = [1, 2, 4, 8, 15]
const MAX_RETRY = 20
/** Bağlantı bu kadar geride kalırsa kareler atlanır; yayın gecikeceğine takılır. */
const BEHIND = 3

export function parseServer(server: string) {
  let u: URL
  try { u = new URL(server.trim()) } catch { throw new Error('Sunucu adresi rtmp:// veya rtmps:// ile başlamalı.') }
  if (u.protocol !== 'rtmp:' && u.protocol !== 'rtmps:') throw new Error('Sunucu adresi rtmp:// veya rtmps:// ile başlamalı.')
  const secure = u.protocol === 'rtmps:'
  const path = u.pathname.replace(/^\/+|\/+$/g, '')
  if (!u.hostname || !path) throw new Error('Sunucu adresi eksik. Sonunda /app veya /live2 gibi bir yol olmalı.')
  const port = Number(u.port) || (secure ? 443 : 1935)
  return { secure, host: u.hostname.replace(/^\[|\]$/g, ''), port, app: path + u.search, tcUrl: `${u.protocol}//${u.host}/${path}${u.search}` }
}

class Refused extends Error {}

/** Bir platforma giden tek yayın. Bağlantı koparsa kendisi yeniden bağlanır. */
export class Publisher {
  private socket: net.Socket | null = null
  private streamId = 0
  private ready = false
  private stopped = false
  /** Bu bağlantının ilk karesinin zamanı; sunucu her bağlantıda sıfırdan başlayan zaman bekler. */
  private base = -1
  private waitKey = true
  private tries = 0
  private sent = 0
  private dropped = 0
  private timer: NodeJS.Timeout | undefined
  private meter: NodeJS.Timeout
  private server: ReturnType<typeof parseServer>

  constructor(server: string, private key: string, private info: StreamInfo, private report: (s: LiveState) => void) {
    this.server = parseServer(server)
    this.meter = setInterval(() => {
      if (this.ready) this.report({ state: 'live', kbps: Math.round((this.sent * 8) / 1000), dropped: this.dropped })
      this.sent = 0
    }, 1000)
    this.connect()
  }

  private connect() {
    this.report({ state: this.tries ? 'retry' : 'connecting', dropped: this.dropped })
    const { secure, host, port } = this.server
    const s = secure ? tls.connect({ host, port, servername: net.isIP(host) ? undefined : host }) : net.connect({ host, port })
    this.socket = s
    this.ready = false
    this.base = -1
    this.waitKey = true
    let failed = false
    let since = 0
    const fail = (e?: Error) => {
      if (failed || this.stopped) return
      failed = true
      clearTimeout(limit)
      this.ready = false
      s.destroy()
      // Uzun süre yayında kaldıysa bu yeni bir kopmadır, denemeler baştan sayılır.
      if (since && Date.now() - since > 30_000) this.tries = 0
      const quick = since && Date.now() - since < 8000 && this.tries >= 2
      if (e instanceof Refused || quick || this.tries >= MAX_RETRY) return this.end(e instanceof Refused ? e.message : quick ? 'Sunucu yayını hemen kapatıyor. Yayın anahtarını ve hesabının canlı yayına açık olduğunu kontrol et.' : 'Bağlantı kurulamadı. İnternetini ve sunucu adresini kontrol et.')
      this.report({ state: 'retry', message: e?.message, dropped: this.dropped })
      this.timer = setTimeout(() => this.connect(), RETRY[Math.min(this.tries++, RETRY.length - 1)] * 1000)
    }
    const limit = setTimeout(() => fail(new Error('Sunucu yanıt vermedi.')), 12_000)
    s.setNoDelay(true)
    s.on('error', (e) => fail(e))
    s.on('close', () => fail())
    const reader = new Reader()
    let shake: Buffer | null = Buffer.alloc(0)
    let received = 0
    let acked = 0
    let window = 0
    const command = (stream: number, ...v: Amf[]) => s.write(chunks(3, 20, stream, 0, encodeAmf(...v)))
    s.once(secure ? 'secureConnect' : 'connect', () => {
      const c1 = randomBytes(1536)
      c1.fill(0, 0, 8)
      s.write(Buffer.concat([Buffer.from([3]), c1]))
    })
    const handle = (m: Message) => {
      if (m.type === 5) window = m.body.readUInt32BE(0)
      else if (m.type === 4 && m.body.readUInt16BE(0) === 6) {
        const pong = Buffer.from(m.body.subarray(0, 6))
        pong.writeUInt16BE(7)
        s.write(chunks(2, 4, 0, 0, pong))
      } else if (m.type === 20) {
        const [name, id, , info] = decodeAmf(m.body)
        const detail = info && typeof info === 'object' ? info : {}
        if (name === '_error' && (id === 1 || id === 4)) throw new Refused(`Sunucu yayını kabul etmedi${detail.description ? `: ${detail.description}` : '.'}`)
        if (name === '_result' && id === 1) {
          command(0, 'releaseStream', 2, null, this.key)
          command(0, 'FCPublish', 3, null, this.key)
          command(0, 'createStream', 4, null)
        } else if (name === '_result' && id === 4) {
          this.streamId = Number(info)
          command(this.streamId, 'publish', 5, null, this.key, 'live')
        } else if (name === 'onStatus') {
          if (detail.code === 'NetStream.Publish.Start') {
            clearTimeout(limit)
            since = Date.now()
            this.start()
          } else if (detail.level === 'error') throw new Refused(detail.code === 'NetStream.Publish.BadName' ? 'Yayın anahtarı kabul edilmedi. Anahtarı yeniden kopyala.' : `Sunucu yayını kapattı: ${detail.description ?? detail.code}`)
        }
      }
    }
    s.on('data', (d: Buffer) => {
      try {
        received += d.length
        if (shake) {
          shake = Buffer.concat([shake, d])
          if (shake.length < 1 + 1536 * 2) return
          if (shake[0] !== 3) throw new Error('Bu adreste bir yayın sunucusu yok.')
          s.write(shake.subarray(1, 1537))
          const size = Buffer.alloc(4)
          size.writeUInt32BE(OUT_CHUNK)
          s.write(chunks(2, 1, 0, 0, size))
          command(0, 'connect', 1, { app: this.server.app, type: 'nonprivate', flashVer: 'FMLE/3.0 (compatible; Makara)', tcUrl: this.server.tcUrl })
          d = shake.subarray(3073)
          shake = null
        }
        for (const m of reader.push(d)) handle(m)
        if (window && received - acked >= window / 2) {
          acked = received
          const n = Buffer.alloc(4)
          n.writeUInt32BE(received >>> 0)
          s.write(chunks(2, 3, 0, 0, n))
        }
      } catch (e) {
        fail(e as Error)
      }
    })
  }

  private start() {
    const { width, height, fps, videoKbps, audioKbps, sampleRate, avc, aac } = this.info
    this.write(4, 18, 0, encodeAmf('@setDataFrame', 'onMetaData', {
      width, height, framerate: fps, videocodecid: 7, videodatarate: videoKbps, audiocodecid: 10, audiodatarate: audioKbps, audiosamplerate: sampleRate, audiosamplesize: 16, audiochannels: 2, stereo: true, encoder: 'Makara',
    }))
    this.write(6, 9, 0, Buffer.concat([Buffer.from([0x17, 0, 0, 0, 0]), avc]))
    this.write(4, 8, 0, Buffer.concat([Buffer.from([0xaf, 0]), aac]))
    this.ready = true
    this.report({ state: 'live', kbps: 0, dropped: this.dropped })
  }

  private write(channel: number, type: number, ms: number, body: Uint8Array) {
    const b = chunks(channel, type, this.streamId, ms, body)
    this.sent += b.length
    this.socket?.write(b)
  }

  push(p: Packet) {
    if (!this.ready) return
    const behind = this.socket!.writableLength > ((this.info.videoKbps + this.info.audioKbps) * 1000 / 8) * BEHIND
    if (p.kind === 'video') {
      if (behind) this.waitKey = true
      if (behind || (this.waitKey && !p.key)) {
        if (this.base >= 0) this.dropped++
        return
      }
      this.waitKey = false
      if (this.base < 0) this.base = p.ms
      this.write(6, 9, Math.max(0, p.ms - this.base), Buffer.concat([Buffer.from([p.key ? 0x17 : 0x27, 1, 0, 0, 0]), p.data]))
    } else if (this.base >= 0 && p.ms >= this.base) {
      this.write(4, 8, p.ms - this.base, Buffer.concat([Buffer.from([0xaf, 1]), p.data]))
    }
  }

  private end(message?: string) {
    this.stopped = true
    this.ready = false
    clearTimeout(this.timer)
    clearInterval(this.meter)
    this.report(message ? { state: 'error', message, dropped: this.dropped } : { state: 'off', dropped: this.dropped })
  }

  stop() {
    if (this.stopped) return
    const s = this.socket
    if (this.ready && s) {
      s.write(chunks(3, 20, 0, 0, encodeAmf('FCUnpublish', 6, null, this.key)))
      s.write(chunks(3, 20, 0, 0, encodeAmf('deleteStream', 7, null, this.streamId)))
      s.end()
      setTimeout(() => s.destroy(), 3000).unref()
    } else s?.destroy()
    this.end()
  }
}
