// Yayındaki son sürümü kurar, yerel sunucudan yeni sürümü sunar, uygulamayı kapatır ve gerçekten yenisinin kurulduğuna bakar. Yalnız Windows'ta.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createReadStream, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { basename, join } from 'node:path'
import { _electron } from 'playwright-core'

const cwd = process.cwd()
const old = readdirSync('onceki').find((f) => f.endsWith('.exe'))
const folder = join(process.env.LOCALAPPDATA, 'Programs', 'makara')
const exe = join(folder, 'Makara.exe')
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const version = () => {
  try { return execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Item '${exe}').VersionInfo.ProductVersion`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().replace(/^(\d+\.\d+\.\d+)\.0$/, '$1') } catch { return '' }
}
const want = /^version: (.+)$/m.exec(readFileSync('release/latest.yml', 'utf8'))[1].trim()
const server = createServer((req, res) => {
  const file = join(cwd, 'release', basename(decodeURIComponent(new URL(req.url, 'http://x').pathname)))
  if (!existsSync(file) || !/\.(yml|exe|blockmap)$/.test(file)) return res.writeHead(404).end()
  res.writeHead(200, { 'content-length': statSync(file).size })
  createReadStream(file).pipe(res)
}).listen(4188, '127.0.0.1')

let code = 0
try {
  assert.equal(spawnSync(join(cwd, 'onceki', old), ['/S'], { timeout: 180000 }).status, 0, 'eski sürüm kurulmalı')
  const before = version()
  console.log(`      kurulu sürüm ${before}, sunulan ${want}`)
  assert.ok(before && before !== want)
  writeFileSync(join(folder, 'resources/app-update.yml'), 'provider: generic\nurl: http://127.0.0.1:4188\nupdaterCacheDirName: makara-updater\n')
  const env = { ...process.env }
  delete env.MAKARA_HOME
  const app = await _electron.launch({ executablePath: exe, env, timeout: 60000 })
  const page = await app.firstWindow()
  await page.getByRole('button', { name: `${want} sürümüne geç` }).waitFor({ timeout: 120000 })
  // Kullanıcının yaptığı gibi pencere kapatılır; düğmeye basılmaz.
  await app.evaluate(({ BrowserWindow }) => { setTimeout(() => BrowserWindow.getAllWindows()[0].close(), 200) })
  let now = ''
  for (let i = 0; i < 90 && now !== want; i++) {
    await sleep(2000)
    now = version()
  }
  assert.equal(now, want, 'kapanınca yeni sürüm kurulmalı')
  console.log(`geçti  ${before} kapanınca ${want} oldu`)
} catch (e) {
  code = 1
  console.log('KALDI ', e.stack)
} finally {
  spawnSync('taskkill', ['/im', 'Makara.exe', '/T', '/F'])
  server.close()
}
process.exit(code)
