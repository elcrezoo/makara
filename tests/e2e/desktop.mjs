// Masaüstü uygulamasını açar; komut bağlantısı ve arayüzle bir video hazırlayıp kaydeder.
// Dış araç istemez: kullandığı dosyaları kendisi üretir. MAKARA_EXE verilirse paketlenmiş uygulamayı dener.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron } from 'playwright-core'
import { rtmpServer } from './rtmp-sunucu.mjs'

const root = fileURLToPath(new URL('../..', import.meta.url))
// MAKARA_ADIM verilirse yalnız adı uyan adımlar çalışır; MAKARA_CIKTI ile aynı anda birkaç parça koşabilir.
const only = process.env.MAKARA_ADIM && new RegExp(process.env.MAKARA_ADIM)
const out = join(root, 'tests/e2e/out', process.env.MAKARA_CIKTI ?? 'masaustu')
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
const exe = process.env.MAKARA_EXE ?? createRequire(import.meta.url)('electron')
// Sahte kamera ve mikrofon: test bilgisayarında aygıt olmayabilir.
const flags = ['--use-fake-device-for-media-stream', ...(process.platform === 'linux' ? ['--no-sandbox', '--enable-unsafe-swiftshader'] : [])]
const args = process.env.MAKARA_EXE ? flags : [root, ...flags]
const cli = process.env.MAKARA_EXE ? join(dirname(exe), 'resources/agent/makara.cjs') : join(root, 'dist-electron/makara.cjs')
const env = { ...process.env, MAKARA_HOME: out, MAKARA_APP: exe, MAKARA_APP_ARGS: args.join(' ') }

const wav = (file, hz, seconds) => {
  const n = 48000 * seconds
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.sin((i / 48000) * hz * 6.2832) * 9000, 44 + i * 2)
  writeFileSync(file, b)
}

/** MCP üzerinden, gerçek bir yapay zekâ aracının bağlandığı gibi konuşur. */
function connect() {
  const p = spawn(exe, [cli, 'mcp'], { env: { ...env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['pipe', 'pipe', 'inherit'] })
  const wait = new Map()
  let id = 0
  let buf = ''
  p.stdout.on('data', (d) => {
    buf += d
    for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) {
      const m = JSON.parse(buf.slice(0, i))
      wait.get(m.id)?.(m)
    }
  })
  const request = (method, params) => new Promise((ok) => {
    wait.set(++id, ok)
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  })
  return {
    async start() {
      await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })
      p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
      return (await request('tools/list', {})).result.tools
    },
    async raw(name, a = {}) { return (await request('tools/call', { name, arguments: a })).result },
    async call(name, a) {
      const r = await this.raw(name, a)
      if (r.isError) throw new Error(`${name}: ${r.content[0].text}`)
      return r.content[0].type === 'text' && r.content.length === 1 ? JSON.parse(r.content[0].text) : r.content
    },
    stop: () => p.kill(),
  }
}

let app, page
const open = async () => {
  app = await _electron.launch({ executablePath: exe, args, env, timeout: 60000 })
  page = await app.firstWindow()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => problems.push(String(e)))
}
const problems = []
const ai = connect()
/** Kaydedilen karenin ortalama rengi, sayfanın içinde ölçülür. */
const color = (jpeg, x, y) => page.evaluate(async ([jpeg, x, y]) => {
  const i = new Image()
  i.src = `data:image/jpeg;base64,${jpeg}`
  await i.decode()
  const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d')
  c.drawImage(i, 0, 0)
  return [...c.getImageData(i.width * x, i.height * y, 1, 1).data.slice(0, 3)]
}, [jpeg, x, y])
const frames = async (times, tag) => {
  const r = (await ai.call('preview_frames', { times })).filter((c) => c.type === 'image').map((c) => c.data)
  r.forEach((d, i) => writeFileSync(join(out, `${tag}-${i}.jpg`), Buffer.from(d, 'base64')))
  return r
}
const near = (a, b, m) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 26), `${m}: ${a} beklenen ${b}`)

let title, solid, photo
const RED = '<style>body{margin:0;background:#e02020}</style>'
const steps = {
  async 'uygulama açılır, araçlar listelenir'() {
    await open()
    assert.ok((await ai.start()).length >= 18)
    assert.match((await ai.raw('add_text', { text: 'x', start: 0, end: 1 })).content[0].text, /Açık proje yok/)
  },
  async 'sahnelerle video kurulur, kareler doğru çizilir'() {
    await ai.call('new_project', { name: 'Deneme: 1', aspect: '9:16' })
    solid = await ai.call('add_scene', { name: 'Kırmızı', html: RED, duration: 2 })
    title = await ai.call('add_scene', { template: 'baslik', vars: { baslik: 'Çığ gibi büyüdük', zemin: '#1040c0' }, duration: 2 })
    const [a, b] = await frames([1, 3.5], 'sahne')
    near(await color(a, 0.5, 0.5), [224, 32, 32], 'kırmızı sahne')
    near(await color(b, 0.5, 0.1), [16, 64, 192], 'başlık sahnesi')
  },
  async 'sahne saati kareye bağlıdır'() {
    const s = await ai.call('add_scene', {
      name: 'Saat', duration: 2, to: 'overlay', start: 0,
      html: '<style>body{margin:0}div{position:absolute;left:0;top:0;height:20vh;background:#00ff00}</style><div></div><script>const d=document.querySelector("div");const t0=performance.now();(function f(){d.style.width=(performance.now()-t0)/2000*100+"vw";requestAnimationFrame(f)})()</script>',
    })
    const [a] = await frames([1], 'saat')
    near(await color(a, 0.45, 0.1), [0, 255, 0], 'yarıya kadar dolu')
    near(await color(a, 0.55, 0.1), [224, 32, 32], 'gerisi saydam')
    await ai.call('remove_item', { id: s.itemId })
  },
  async 'geçiş, renk ve hatalı alan'() {
    await ai.call('update_item', { id: title.itemId, changes: { transition: { kind: 'dissolve', duration: 1 } } })
    const p = await ai.call('get_project')
    assert.equal(p.duration, 3)
    const [mid] = await frames([1.5], 'gecis')
    near(await color(mid, 0.5, 0.1), [120, 48, 112], 'geçişin ortası')
    const bad = await ai.raw('update_item', { id: title.itemId, changes: { speed: 2, zoom: 99 } })
    assert.ok(bad.isError && /zoom/.test(bad.content[0].text))
    assert.equal((await ai.call('get_project')).clips[1].speed, 1, 'hatalı istek yarım kalmamalı')
  },
  async 'efekt, maske, anahtar kare, stil ve ses efekti'() {
    const o = await ai.call('add_scene', { name: 'Yeşil', html: '<style>body{margin:0;background:#00d040}</style>', duration: 2, to: 'overlay', start: 0 })
    await ai.call('update_item', { id: o.itemId, changes: { scale: 0.5, keys: [{ t: 0, x: 0.25, ease: 'linear' }, { t: 1, x: 0.75 }] } })
    const [a, b] = await frames([0, 0.99], 'hareket')
    near(await color(a, 0.25, 0.5), [0, 208, 64], 'katman solda başlar')
    near(await color(a, 0.75, 0.5), [224, 32, 32], 'sağ boş')
    near(await color(b, 0.75, 0.5), [0, 208, 64], 'katman sağa gider')
    await ai.call('update_item', { id: o.itemId, changes: { keys: [], x: 0.5, scale: 1, chroma: { color: '#00d040' } } })
    near(await color((await frames([0.5], 'perde'))[0], 0.5, 0.5), [224, 32, 32], 'yeşil silinir')
    await ai.call('update_item', { id: o.itemId, changes: { chroma: { on: false }, mask: { kind: 'circle', size: 0.5 }, effects: [{ id: 'negative', amount: 100 }] } })
    const [m] = await frames([0.5], 'maske')
    near(await color(m, 0.5, 0.5), [255, 47, 191], 'maske içinde negatif')
    near(await color(m, 0.05, 0.05), [224, 32, 32], 'maske dışı saydam')
    await ai.call('remove_item', { id: o.itemId })
    const looks = await ai.call('list_looks')
    for (const kind of Object.keys(looks.transitions)) await ai.call('update_item', { id: title.itemId, changes: { transition: { kind, duration: 1 } } })
    await ai.call('add_text', { text: 'Çok iyi', start: 0, end: 2, options: { preset: 'neon', enter: 'letters', loop: 'wave', y: 0.7 } })
    await ai.call('add_sound', { sound: 'patlama', start: 1 })
    await frames([0.15, 1.6], 'stil')
  },
  async 'video, ses ve fotoğraf eklenir, kaydedilir'() {
    wav(join(out, 'ses.wav'), 440, 5)
    await ai.call('add_media', { paths: [join(out, 'ses.wav')] })
    await ai.call('add_captions', { srt: '1\n00:00:00,200 --> 00:00:01,500\nİlk altyazı satırı' })
    const r = await ai.call('export_video', { path: join(out, 'bir.mp4'), resolution: 720 })
    assert.deepEqual([r.size, r.duration], [[720, 1280], 3])
    assert.ok(statSync(join(out, 'bir.mp4')).size > 20000)
    photo = join(out, 'sahne-0.jpg')
    const m = await ai.call('add_media', { paths: [join(out, 'bir.mp4'), photo] })
    assert.ok(Math.abs(m.media[0].duration - 3) < 0.1, `kaydın süresi ${m.media[0].duration}`)
    const lib = (await ai.call('get_project')).library.find((x) => x.name === 'bir.mp4')
    assert.deepEqual([lib.width, lib.height, lib.hasAudio], [720, 1280, true])
    const o = await ai.call('add_media', { paths: [photo], to: 'overlay', start: 3.2 })
    await ai.call('update_item', { id: o.added[0], changes: { scale: 0.4, x: 0.7, y: 0.25, enter: 'pop' } })
    const [f] = await frames([3.5, 4.5], 'dosya')
    near(await color(f, 0.1, 0.9), [224, 32, 32], 'yeniden açılan kayıt')
    const u = await ai.call('add_scene', { template: 'urun', vars: { resim: m.media[1].media, ad: 'Kupa' } })
    assert.ok(u.sceneId)
  },
  async 'arayüzde görünür, oynar ve geri alınır'() {
    await page.locator('.item.clip').nth(4).waitFor()
    const ruler = await page.locator('.ruler').boundingBox()
    await page.mouse.click(ruler.x + 1, ruler.y + 8)
    await page.waitForTimeout(500)
    await page.getByRole('button', { name: 'Oynat', exact: true }).click()
    await page.locator('.clock').getByText(/^0:04/).waitFor({ timeout: 25000 })
    await page.getByRole('button', { name: 'Duraklat' }).click()
    await page.waitForTimeout(500)
    await page.screenshot({ path: join(out, 'ekran-1.png') })
    const n = await page.locator('.item.clip').count()
    await page.getByRole('button', { name: 'Geri al' }).click()
    assert.equal(await page.locator('.item.clip').count(), n - 1)
    await page.getByRole('button', { name: 'Yinele' }).click()
  },
  async 'sahne formu ve şablon galerisi çalışır'() {
    await page.locator('.item.clip').last().click()
    await page.getByRole('tablist', { name: 'Ayar sekmeleri' }).getByRole('tab', { name: 'Sahne' }).click()
    await page.getByLabel('Ürün adı').fill('Seramik kupa')
    await page.locator('.scene-status').waitFor()
    await page.locator('.scene-status').waitFor({ state: 'detached', timeout: 60000 })
    await page.screenshot({ path: join(out, 'ekran-2.png') })
    await page.getByRole('button', { name: 'HTML kodunu düzenle' }).click()
    await page.waitForTimeout(1200)
    await page.screenshot({ path: join(out, 'ekran-3.png') })
    await page.getByRole('button', { name: 'Vazgeç' }).click()
    await page.getByRole('tablist', { name: 'Kitaplık bölümleri' }).getByRole('tab', { name: 'Sahne' }).click()
    await page.waitForTimeout(1500)
    await page.screenshot({ path: join(out, 'ekran-4.png') })
  },
  async 'aynı anda kayıt ve yayın, kopunca yeniden bağlanma'() {
    const server = await rtmpServer(out)
    const until = async (what, ok, ms = 20000) => {
      for (const t = Date.now(); !(await ok());) {
        assert.ok(Date.now() - t < ms, `beklenen olmadı: ${what}`)
        await page.waitForTimeout(100)
      }
    }
    const b = (name) => page.getByRole('button', { name, exact: true })
    const px = (x, y) => page.locator('.stage canvas').evaluate((c, [x, y]) => [...c.getContext('2d').getImageData(c.width * x, c.height * y, 1, 1).data].slice(0, 3), [x, y])
    const folder = join(out, 'kayitlar')
    await page.evaluate((folder) => localStorage.setItem('tercihler', JSON.stringify({ ...JSON.parse(localStorage.getItem('tercihler') ?? '{}'), folder })), folder)
    await page.reload()
    await page.getByRole('group', { name: 'Bölüm' }).getByRole('button', { name: 'Yayın' }).click()
    await page.locator('label.field', { hasText: /^Görüntü4K/ }).locator('select').selectOption('1280x720')
    // Kamera, zemin ve yazı.
    await b('Kamera').click()
    await page.getByRole('dialog').locator('li button').first().click()
    await until('kamera görüntüsü', async () => Math.max(...(await px(0.5, 0.5))) > 20)
    await b('Yazı').click()
    await page.getByLabel('Metin').fill('CANLI')
    await page.screenshot({ path: join(out, 'yayin-1.png') })
    // Ekran: test bilgisayarında ekran yakalama olmayabilir, listenin açılması yeter.
    await b('Ekran').click()
    await page.getByText('Aranıyor').waitFor({ state: 'detached' })
    const screens = page.getByRole('dialog').locator('li button')
    if (await screens.count()) {
      await screens.first().click()
      await page.waitForTimeout(2500)
      const bad = await page.getByText('Ekran alınamadı').count()
      console.log(`      ekran yakalama: ${bad ? 'açılamadı' : `çalışıyor, ortadaki renk ${await px(0.5, 0.3)}`}`)
      await page.screenshot({ path: join(out, 'yayin-ekran.png') })
      await b('Kaynağı sil').click()
    } else {
      console.log('      ekran yakalama: bu bilgisayarda ekran yok')
      await page.getByRole('button', { name: 'Vazgeç' }).click()
    }
    console.log(`      bilgisayar sesi: ${(await page.getByText('Bilgisayar sesi alınamadı').count()) ? 'alınamadı' : 'hata yok'}`)

    const setTarget = async (key) => {
      if (!(await page.getByLabel('Yayın anahtarı').count())) await page.getByRole('button', { name: /^Başka sunucu/ }).click()
      await page.getByLabel('Sunucu adresi').fill(server.url)
      await page.getByLabel('Yayın anahtarı').fill(key)
      await b('Anahtarı kaydet').click()
      await page.getByRole('button', { name: /^Başka sunucu.*Anahtar kayıtlı/ }).waitFor()
    }
    await setTarget('yanlis')
    await b('Yayını başlat').click()
    await page.getByText('Yayın anahtarı kabul edilmedi').waitFor({ timeout: 30000 })
    await b('Yayını başlat').waitFor()
    await setTarget('gizli-anahtar')
    assert.ok(!readFileSync(join(out, 'veri/yayin.json'), 'utf8').includes('gizli-anahtar'), 'anahtar diske açık yazılmamalı')

    await b('Yayını başlat').click()
    await until('yayın başlar', () => server.sessions[0]?.video.length > 10)
    await b('Kaydı başlat').click()
    await page.getByRole('button', { name: /^Kaydı bitir/ }).waitFor()
    await page.waitForTimeout(2500)
    // Sahne değişince görüntü değişir, yayın sürer.
    await b('Sahne ekle').click()
    await page.getByRole('button', { name: /^Mola/ }).click()
    await page.waitForTimeout(800)
    assert.deepEqual(await px(0.02, 0.02), [42, 22, 54], 'mola sahnesinin zemini')
    await page.screenshot({ path: join(out, 'yayin-2.png') })
    const s = server.sessions[0]
    assert.equal(s.key, 'gizli-anahtar')
    assert.equal(s.app, 'app')
    assert.deepEqual([s.header.video, s.header.audio, s.firstKey], [true, true, true])
    assert.deepEqual([s.meta.width, s.meta.height], [1280, 720])
    assert.ok(s.audio.length > 40, `ses gitmeli: ${s.audio.length}`)
    s.cut()
    await until('koparsa yeniden bağlanır', () => server.sessions[1]?.video.length > 10)
    // Başka bölüme geçince yayın sürer.
    await page.getByRole('group', { name: 'Bölüm' }).getByRole('button', { name: 'Düzenle' }).click()
    const n = server.sessions[1].video.length
    await until('arkada da sürer', () => server.sessions[1].video.length > n + 20)
    await page.getByRole('group', { name: 'Bölüm' }).getByRole('button', { name: 'Kayıt' }).click()
    await b('Kaydı duraklat').click()
    await page.waitForTimeout(1500)
    await b('Kaydı sürdür').click()
    await page.waitForTimeout(2500)
    const shown = await page.locator('.go time').first().textContent()
    await page.getByRole('button', { name: /^Kaydı bitir/ }).click()
    await b('Videoda düzenle').waitFor()
    await page.getByRole('button', { name: /^Yayını bitir/ }).click()
    await b('Evet, bitir').click()
    await until('sunucuya bitti denir', () => server.sessions[1].ended)
    await b('Yayını başlat').waitFor()
    server.close()
    await page.screenshot({ path: join(out, 'kayit.png') })
    const file = readdirSync(folder).filter((f) => f.endsWith('.mp4'))
    assert.equal(file.length, 1)
    assert.ok(statSync(join(folder, file[0])).size > 50_000)
    const before = (await ai.call('list_projects')).length
    await b('Videoda düzenle').click()
    await page.locator('.item.clip').first().waitFor()
    assert.ok(before > 0)
    const clip = (await ai.call('get_project')).clips.at(-1)
    const [m, sec] = shown.split(':').slice(1).map(Number)
    assert.ok(Math.abs(clip.out - clip.in - (m * 60 + sec)) < 1.6, `kaydın süresi ${JSON.stringify(clip)} beklenen ${shown}`)
  },
  async 'stüdyo modu, sohbet, bildirim ve web sayfası'() {
    const b = (name) => page.getByRole('button', { name, exact: true })
    const px = (n, x, y) => page.locator('.studio-views canvas').nth(n).evaluate((c, [x, y]) => [...c.getContext('2d').getImageData(c.width * x, c.height * y, 1, 1).data].slice(0, 3), [x, y])
    const until = async (what, ok, ms = 15000) => {
      for (const t = Date.now(); !(await ok());) {
        assert.ok(Date.now() - t < ms, `beklenen olmadı: ${what}`)
        await page.waitForTimeout(100)
      }
    }
    const web = createServer((_q, r) => { r.setHeader('content-type', 'text/html'); r.end('<style>div{position:absolute;inset:0 50% 0 0;background:#00c8ff}</style><div></div>') })
    await new Promise((ok) => web.listen(0, '127.0.0.1', ok))
    const url = `http://127.0.0.1:${web.address().port}/`
    let irc
    const sent = []
    await page.routeWebSocket('wss://irc-ws.chat.twitch.tv:443', (ws) => { irc = ws; ws.onMessage((m) => sent.push(m)) })
    await page.evaluate(() => localStorage.removeItem('studyo'))
    await page.reload()
    await page.getByRole('group', { name: 'Bölüm' }).getByRole('button', { name: 'Yayın' }).click()
    await page.locator('label.field', { hasText: /^Görüntü4K/ }).locator('select').selectOption('1280x720')
    await b('Sahne ekle').click()
    await page.getByRole('button', { name: /^Mola/ }).click()
    await until('mola sahnesi', async () => (await px(0, 0.02, 0.02))[0] === 42)
    // Stüdyo modu: hazırlıkta değişen, geçiş yapılmadan yayına çıkmaz.
    await b('Stüdyo modu').click()
    await b('Sahne ekle').click()
    await page.getByRole('button', { name: /^Kapanış/ }).click()
    await until('hazırlık kapanış olur', async () => (await px(0, 0.02, 0.02))[0] === 16)
    await page.waitForTimeout(700)
    assert.deepEqual(await px(1, 0.02, 0.02), [42, 22, 54], 'yayında hâlâ mola olmalı')
    await page.screenshot({ path: join(out, 'studyo-modu.png') })
    await page.getByLabel('Sahne geçişi').selectOption('glDoorway')
    await b('Geçiş yap').click()
    await until('yayın kapanışa geçer', async () => String(await px(1, 0.02, 0.02)) === '16,19,28')
    assert.ok(await b('Geçiş yap').isDisabled())

    await b('Sohbet').click()
    const d = page.getByRole('dialog')
    await d.getByRole('button', { name: 'Twitch' }).click()
    await d.getByLabel('Kanal adı').fill('https://twitch.tv/Deneme_Kanal')
    await d.getByRole('button', { name: 'Sohbeti ekle' }).click()
    await until('kanala katılır', () => sent.includes('JOIN #deneme_kanal'))
    irc.send(':tmi.twitch.tv 001\r\n@room-id=1 :tmi.twitch.tv ROOMSTATE #deneme_kanal\r\nPING :tmi.twitch.tv\r\n')
    for (let i = 0; i < 6; i++) irc.send(`@id=m${i};color=#1E90FF;display-name=İzleyici${i};emotes= :i${i}!i@i PRIVMSG #deneme_kanal :Selam, yayın çok güzel olmuş! Ses de görüntü de tertemiz geliyor ${i}\r\n`)
    await until('PONG yanıtı', () => sent.includes('PONG :tmi.twitch.tv'))
    await b('Bildirim').click()
    await d.getByRole('button', { name: 'Hazır bildirimi ekle' }).click()
    assert.ok((await px(0, 0.02, 0.18)) !== null)
    irc.send('@msg-id=resub;msg-param-cumulative-months=7;display-name=Ayşe :tmi.twitch.tv USERNOTICE #deneme_kanal :İyi yayınlar!\r\n')
    await until('bildirim kutusu görünür', async () => String(await px(0, 0.33, 0.18)) === '31,209,194')
    await page.waitForTimeout(500)
    await page.screenshot({ path: join(out, 'studyo-bildirim.png') })
    // Karede sohbet kutusu: koyu ve yarı saydam, zeminden farklı.
    await until('sohbet görünür', async () => String(await px(0, 0.2, 0.86)) !== '16,19,28')

    await b('Web sayfası').click()
    await d.getByLabel('Adres').fill(url)
    await d.getByRole('button', { name: 'Sayfayı ekle' }).click()
    await until('web sayfası çizilir', async () => String(await px(0, 0.4, 0.5)) === '0,200,255')
    assert.notEqual(String(await px(0, 0.7, 0.75)), '255,255,255', 'sayfanın boş yeri saydam olmalı')
    // Sohbet sayfası pencerede kendi yerine oturur, kapanınca gider.
    const views = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().flatMap((w) => w.contentView.children.map((v) => [v.webContents?.getURL(), v.getBounds().width, v.getVisible()])))
    const had = (await views()).length
    await page.evaluate((u) => window.desktop.chatPlace(u, { x: 10, y: 10, width: 222, height: 200 }), url)
    await until('sohbet sayfası açılır', async () => (await views()).some(([u, w, v]) => u === url && w === 222 && v))
    await page.evaluate(() => window.desktop.chatPlace('file:///etc/passwd', null))
    assert.equal((await views()).length, had, 'izin verilmeyen adres açılmamalı')
    await page.getByRole('tab', { name: 'Sohbet' }).click()
    await page.getByRole('button', { name: 'Olaylar' }).click()
    await page.getByText('7 aydır abone').waitFor()
    await page.screenshot({ path: join(out, 'studyo-sohbet.png') })
    await b('Stüdyo modu').click()
    await until('tek görüntü kalır', async () => (await page.locator('.studio-views canvas').count()) === 1)
    web.close()
  },
  async 'duyuru Windows bildirimi olur ve zilde görünür'() {
    await app.evaluate(({ BrowserWindow, Notification }) => {
      globalThis.gelen = []
      Notification.isSupported = () => true
      Notification.prototype.show = function () { globalThis.gelen.push(this.title) }
      BrowserWindow.getAllWindows()[0].show()
    })
    await page.route('**/bildirim/bildirimler.json', (r) => r.fulfill({ json: [{ id: 'd1', baslik: 'Deneme duyurusu', metin: 'Merhaba', tarih: new Date(Date.now() - 1000).toISOString() }] }))
    await page.evaluate(() => localStorage.setItem('duyurular', JSON.stringify({ since: Date.now() - 60000, told: [], read: [] })))
    await page.reload()
    await page.getByRole('button', { name: 'Duyurular, 1 yeni' }).click()
    await page.getByRole('dialog').getByText('Deneme duyurusu').waitFor()
    await page.getByRole('dialog').getByRole('button', { name: 'Tamam' }).click()
    await page.getByRole('button', { name: 'Duyurular', exact: true }).waitFor()
    assert.deepEqual(await app.evaluate(() => globalThis.gelen), ['Deneme duyurusu'])
    await ai.call('open_project', { name: (await ai.call('list_projects'))[0].name })
  },
  async 'uygulama kapanıp kendiliğinden açılınca proje yerinde'() {
    const before = await ai.call('get_project')
    await app.close()
    const saved = JSON.parse(readFileSync(join(out, 'Makara', before.project, 'proje.json'), 'utf8'))
    assert.equal(saved.doc.video.clips.length, before.clips.length)
    // Uygulama kapalı: köprü onu gizli olarak açmalı.
    const list = await ai.call('list_projects')
    assert.ok(list.some((p) => p.name === before.project))
    const after = await ai.call('open_project', { name: before.project })
    assert.deepEqual(after.clips.map((c) => c.id), before.clips.map((c) => c.id))
    assert.equal(after.duration, before.duration)
    const { pid } = JSON.parse(readFileSync(join(out, 'veri/baglanti.json'), 'utf8'))
    await ai.call('preview_frames', { times: [1] })
    process.kill(pid)
  },
}

let failed = false
for (const [name, run] of Object.entries(steps)) {
  if (only && !only.test(name)) continue
  const t = Date.now()
  try {
    await run()
    console.log('geçti ', name, `${((Date.now() - t) / 1000).toFixed(1)} sn`)
  } catch (e) {
    failed = true
    console.log('KALDI ', name, '\n', e.stack)
    await page?.screenshot({ path: join(out, 'hata.png') }).catch(() => {})
    break
  }
}
if (problems.length) console.log('Hatalar:', problems)
ai.stop()
await app?.close().catch(() => {})
process.exit(failed || problems.length ? 1 : 0)
