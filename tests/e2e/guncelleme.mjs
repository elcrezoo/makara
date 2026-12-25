// Paketlenmiş uygulamaya yerel bir sunucudan daha yeni bir sürüm sunar; bulduğunu, indirdiğini ve haber verdiğini dener. Windows'ta, `npm run dist` sonrasında çalışır.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createReadStream, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { basename, join } from 'node:path'
import { _electron } from 'playwright-core'

const release = new URL('../../release/', import.meta.url)
const path = (p) => join(process.cwd(), 'release', p)
const config = path('win-unpacked/resources/app-update.yml')
const before = readFileSync(config, 'utf8')
const latest = readFileSync(new URL('latest.yml', release), 'utf8').replace(/^version: .*/m, 'version: 99.0.0')
let seen = 0
const server = createServer((req, res) => {
  const name = basename(decodeURIComponent(new URL(req.url, 'http://x').pathname))
  if (name === 'latest.yml') {
    seen++
    return res.end(latest)
  }
  if (!/^Makara-Kurulum-[\d.]+\.exe$/.test(name)) return res.writeHead(404).end()
  res.writeHead(200, { 'content-length': statSync(path(name)).size })
  createReadStream(path(name)).pipe(res)
}).listen(4187, '127.0.0.1')
writeFileSync(config, 'provider: generic\nurl: http://127.0.0.1:4187\nupdaterCacheDirName: makara-updater-deneme\n')

let app
let code = 0
try {
  const env = { ...process.env }
  delete env.MAKARA_HOME
  app = await _electron.launch({ executablePath: path('win-unpacked/Makara.exe'), env, timeout: 60000 })
  await app.evaluate(({ app, Notification }) => {
    globalThis.gelen = []
    Notification.isSupported = () => true
    Notification.prototype.show = function () { globalThis.gelen.push(this.title) }
    app.isReady()
  })
  const page = await app.firstWindow()
  await page.getByRole('button', { name: '99.0.0 sürümüne geç' }).waitFor({ timeout: 90000 })
  assert.ok((await app.evaluate(() => globalThis.gelen)).includes('Makara 99.0.0 hazır'))
  console.log('geçti  yeni sürüm bulunur, iner ve bildirilir')
  const asked = seen
  await page.evaluate(() => window.desktop.checkUpdate())
  await page.waitForTimeout(8000)
  assert.ok(seen > asked, 'ikinci denetim sunucuya sormalı')
  assert.equal((await app.evaluate(() => globalThis.gelen)).filter((t) => t === 'Makara 99.0.0 hazır').length, 1)
  assert.ok(await page.getByRole('button', { name: '99.0.0 sürümüne geç' }).isVisible())
  console.log('geçti  yeniden denetlemek aynı sürümü ikinci kez bildirmez')
} catch (e) {
  code = 1
  console.log('KALDI ', e.stack)
} finally {
  // Kapanırken kurulum başlamasın diye süreç doğrudan sonlandırılır.
  if (app) spawnSync('taskkill', ['/pid', String(app.process().pid), '/T', '/F'])
  server.close()
  writeFileSync(config, before)
}
process.exit(code)
