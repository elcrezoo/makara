// Denemeler için küçük bir yayın sunucusu: gelen akışı sayar, istenirse bağlantıyı koparır.
import { build } from 'esbuild'
import { createServer } from 'node:net'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export async function rtmpServer(out) {
  const outfile = join(out, 'rtmp.mjs')
  await build({ entryPoints: [fileURLToPath(new URL('../../electron/rtmp.ts', import.meta.url))], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'error' })
  const { chunks, decodeAmf, encodeAmf, Reader } = await import(pathToFileURL(outfile).href)
  const sessions = []
  const server = createServer((s) => {
    const x = { key: '', app: '', meta: null, video: [], audio: [], keys: 0, header: { video: false, audio: false }, ended: false, cut: () => s.destroy() }
    const reader = new Reader()
    let shake = Buffer.alloc(0)
    let step = 0
    const reply = (...v) => s.write(chunks(3, 20, 0, 0, encodeAmf(...v), 128))
    s.on('error', () => {})
    s.on('data', (d) => {
      if (step < 2) {
        shake = Buffer.concat([shake, d])
        if (step === 0 && shake.length >= 1537) {
          s.write(Buffer.concat([Buffer.from([3]), randomBytes(1536), shake.subarray(1, 1537)]))
          shake = shake.subarray(1537)
          step = 1
        }
        if (step !== 1 || shake.length < 1536) return
        d = shake.subarray(1536)
        step = 2
      }
      for (const m of reader.push(d)) {
        if (m.type === 20) {
          const [name, id, , arg] = decodeAmf(m.body)
          if (name === 'connect') {
            x.app = decodeAmf(m.body)[2].app
            reply('_result', id, { fmsVer: 'FMS/3,0,1,123' }, { level: 'status', code: 'NetConnection.Connect.Success' })
          } else if (name === 'createStream') reply('_result', id, null, 1)
          else if (name === 'publish') {
            x.key = arg
            if (arg === 'yanlis') reply('onStatus', 0, null, { level: 'error', code: 'NetStream.Publish.BadName' })
            else {
              sessions.push(x)
              reply('onStatus', 0, null, { level: 'status', code: 'NetStream.Publish.Start' })
            }
          } else if (name === 'deleteStream') x.ended = true
        } else if (m.type === 18) x.meta = decodeAmf(m.body)[2]
        else if (m.type === 9) {
          if (m.body[1] === 0) x.header.video = true
          else { x.video.push(m.body.length); if (m.body[0] >> 4 === 1) x.keys++; x.firstKey ??= m.body[0] >> 4 === 1 }
        } else if (m.type === 8) {
          if (m.body[1] === 0) x.header.audio = true
          else x.audio.push(m.body.length)
        }
      }
    })
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  return { url: `rtmp://127.0.0.1:${server.address().port}/app`, sessions, close: () => server.close() }
}
