// public/icon.svg dosyasından uygulama, kurulum ve Microsoft Store görsellerini üretir. Logo değişince elle çalıştırılır.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const root = new URL('../', import.meta.url)
const svg = readFileSync(new URL('public/icon.svg', root), 'utf8')
const mark = svg.replace(/<rect[^>]*>/, '')
mkdirSync(new URL('build/appx/', root), { recursive: true })
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' })
const p = await b.newPage()
const shot = async (w, h, body, file) => {
  await p.setViewportSize({ width: w, height: h })
  await p.setContent(`<style>body{margin:0;width:${w}px;height:${h}px;display:grid;place-items:center;overflow:hidden}svg{display:block}</style>${body}`)
  const png = await p.screenshot({ omitBackground: true })
  if (file) writeFileSync(new URL(file, root), png)
  return png
}
const at = (s, n) => s.replace('<svg ', `<svg width="${n}" height="${n}" `)
await shot(1024, 1024, at(svg, 1024), 'build/icon.png')
const sizes = [16, 24, 32, 48, 64, 128, 256]
const pngs = []
for (const n of sizes) pngs.push(await shot(n, n, at(svg, n)))
const head = Buffer.alloc(6 + 16 * sizes.length)
head.writeUInt16LE(1, 2)
head.writeUInt16LE(sizes.length, 4)
let offset = head.length
sizes.forEach((n, i) => {
  const e = 6 + i * 16
  head[e] = head[e + 1] = n % 256
  head.writeUInt16LE(1, e + 4)
  head.writeUInt16LE(32, e + 6)
  head.writeUInt32LE(pngs[i].length, e + 8)
  head.writeUInt32LE(offset, e + 12)
  offset += pngs[i].length
})
writeFileSync(new URL('build/icon.ico', root), Buffer.concat([head, ...pngs]))
// Store karoları saydam zeminli olur, rengi uygulama bildirimindeki zemin verir.
for (const [name, w, h, n] of [['StoreLogo', 50, 50, 50], ['Square44x44Logo', 44, 44, 40], ['Square150x150Logo', 150, 150, 84], ['Wide310x150Logo', 310, 150, 90], ['LargeTile', 310, 310, 170], ['SmallTile', 71, 71, 48], ['SplashScreen', 620, 300, 150]]) {
  await shot(w, h, at(mark, n), `build/appx/${name}.png`)
}
// Kurulum sihirbazının yan görseli
const side = await shot(164, 314, `<style>body{background:#1fd1c2}</style><div style="display:grid;justify-items:center;gap:14px;color:#07211e;font:900 26px 'Archivo Black',Arial">${at(mark, 120)}Makara</div><div style="position:absolute;bottom:18px;color:#07211e;font:600 11px Arial">Geliştirici: elcrezoo</div>`)
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', '-', '-pix_fmt', 'bgr24', new URL('build/yan.bmp', root).pathname], { input: side })
await b.close()
