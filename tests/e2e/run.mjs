// Uygulamayı gerçek Chrome'da baştan sona kullanır ve kaydedilen dosyaları ffprobe ile denetler.
// Gerekenler: Google Chrome (veya CHROME=yol), ffmpeg. Çalıştırma: npm run build && npm run test:e2e
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const here = fileURLToPath(new URL('.', import.meta.url))
const out = here + 'out/'
mkdirSync(out, { recursive: true })
execFileSync('sh', [here + 'media.sh', out + 'media'])
const file = (n) => `${out}media/${n}`

const server = await preview({ root: here + '../..', preview: { port: 4179 } })
const browser = await chromium.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
})
const context = await browser.newContext({ viewport: { width: 1360, height: 860 }, acceptDownloads: true })
const page = await context.newPage()
page.setDefaultTimeout(8000)
let step = ''
const problems = []
// Reklam listesi ağdan gelir; test sabit bir kopya kullanır.
await page.route('**/makara/main/reklam/**', (r) => r.fulfill({ json: [{ id: 'deneme', yer: ['ana'], baslik: 'Deneme sponsoru', metin: 'Kısa tanıtım', dugme: 'Siteye git', baglanti: 'https://example.com' }, { id: 'eski', yer: ['ana'], baslik: 'Süresi dolmuş', metin: 'x', dugme: 'x', baglanti: 'https://example.com', bitis: '2020-01-01' }] }))
page.on('pageerror', (e) => problems.push(String(e)))
page.on('console', (m) => m.type() === 'error' && step !== 'kapanan sayfa' && problems.push(`${step}: ${m.text()} ${m.location().url}`))

const btn = (name, exact = true) => page.getByRole('button', { name, exact })
const tab = (name) => page.getByRole('tab', { name, exact: true }).click()
const pick = async (name, files, how = btn(name)) => {
  const [c] = await Promise.all([page.waitForEvent('filechooser'), how.click()])
  await c.setFiles(files.map(file))
}
const slide = (name, v) => page.getByRole('slider', { name }).fill(String(v))
const pixel = (x, y) => page.locator('.frame canvas').evaluate((c, [x, y]) =>
  [...c.getContext('2d').getImageData(Math.floor(x * c.width), Math.floor(y * c.height), 1, 1).data], [x, y])
const save = async (name) => {
  await btn('Kaydet').first().click()
  const dialog = page.getByRole('dialog')
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), dialog.getByRole('button', { name: 'Kaydet' }).click()])
  await d.saveAs(out + name)
  await dialog.getByRole('button', { name: 'Tamam' }).click()
  return out + name
}
const probe = (f) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', f]))
const frameAt = (f, t) => [...execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', f, '-frames:v', '1', '-vf', 'crop=8:8:100:200,scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])]
const volume = (f, from, to) => Number(/mean_volume: (-?[\d.]+)/.exec(execFileSync('sh', ['-c', `ffmpeg -hide_banner -ss ${from} -to ${to} -i "${f}" -vn -af volumedetect -f null - 2>&1`]).toString())?.[1])

const steps = {
  async 'bozuk dosya anlaşılır hata verir'() {
    await page.goto('http://localhost:4179')
    await page.getByText('Deneme sponsoru').waitFor()
    assert.equal(await page.getByText('Süresi dolmuş').count(), 0)
    await btn('Reklamı kapat').click()
    await page.reload()
    await page.getByRole('heading', { name: 'Video şablonları' }).waitFor()
    assert.equal(await page.getByText('Deneme sponsoru').count(), 0)
    await pick('Dosya seç', ['bozuk.mp4'])
    await page.getByRole('alert').getByText('bozuk.mp4 açılamadı').waitFor()
    await btn('Kapat').click()
  },
  async 'fotoğraf: filtre, renk, kırpma, yazı'() {
    await pick('Dosya seç', ['foto.jpg'])
    await btn('Siyah beyaz').click()
    await page.waitForTimeout(200)
    const [r, g, b] = await pixel(0.3, 0.4)
    assert.ok(Math.abs(r - g) < 3 && Math.abs(g - b) < 3, `siyah beyaz değil: ${r},${g},${b}`)
    await slide('Parlaklık', 40)
    await tab('Kırp')
    await btn('1:1').click()
    await btn('Döndür').click()
    await tab('Yazı')
    await btn('Yazı ekle').click()
    await page.getByLabel('Yazı metni').fill('Merhaba ĞÜŞİÖÇ')
    await page.screenshot({ path: out + 'foto.png' })
    const s = probe(await save('foto.jpg')).streams[0]
    assert.deepEqual([s.width, s.height], [1200, 1200])
  },
  async 'geri alma her adımı çözer, yineleme geri getirir'() {
    const undo = btn('Geri al')
    let n = 0
    while (await undo.isEnabled()) { await undo.click(); n++ }
    assert.ok(n >= 5 && n < 15, `${n} adım`)
    const redo = btn('Yinele')
    while (await redo.isEnabled()) await redo.click()
    await page.getByRole('button', { name: 'Yazı: Merhaba ĞÜŞİÖÇ' }).waitFor()
  },
  async 'video: ekle, böl, sil, hızlandır, yazı ve müzik koy'() {
    await btn('Video').click()
    await pick('Dosya seç', ['yatay.mp4', 'dikey.mp4', 'foto.jpg'])
    await page.locator('.clock').getByText('/ 0:11,0').waitFor()
    await page.getByLabel('Kare oranı').selectOption('9:16')
    const ruler = await page.locator('.ruler').boundingBox()
    await page.mouse.click(ruler.x + 120, ruler.y + 10)
    await btn('Böl').click()
    await btn('Sil').click()
    await page.locator('.clock').getByText('/ 0:09,0').waitFor()
    await page.getByRole('button', { name: 'Klip 1: yatay' }).click()
    await tab('Temel')
    await btn('2x').click()
    await page.locator('.clock').getByText('/ 0:08,0').waitFor()
    await tab('Ses')
    await pick('Müzik veya ses ekle', ['muzik.mp3'])
    await page.locator('.item.audio').waitFor()
    await page.mouse.click(ruler.x + 1, ruler.y + 10)
    await tab('Yazı')
    await btn('Yazı ekle').click()
    await page.getByLabel('Yazı metni').fill('Başlık')
    await page.waitForTimeout(400)
    await page.screenshot({ path: out + 'video.png' })
  },
  async 'sürükleyerek sıralama'() {
    const names = () => page.locator('.item.clip').evaluateAll((e) => e.map((x) => x.getAttribute('aria-label')))
    const last = await page.locator('.item.clip').nth(2).boundingBox()
    await page.mouse.move(last.x + last.width / 2, last.y + 30)
    await page.mouse.down()
    await page.mouse.move(last.x - 200, last.y + 30, { steps: 6 })
    await page.mouse.move(last.x - last.width - 160, last.y + 30, { steps: 6 })
    await page.mouse.up()
    assert.deepEqual(await names(), ['Klip 1: foto', 'Klip 2: yatay', 'Klip 3: dikey'])
    await btn('Geri al').click()
    assert.deepEqual(await names(), ['Klip 1: yatay', 'Klip 2: dikey', 'Klip 3: foto'])
  },
  async 'oynatma klipten klibe geçer'() {
    const ruler = await page.locator('.ruler').boundingBox()
    await page.mouse.click(ruler.x + 1, ruler.y + 10)
    await btn('Oynat').click()
    await page.locator('.clock').getByText(/^0:02/).waitFor({ timeout: 15000 })
    await btn('Duraklat').click()
    await page.waitForTimeout(400)
    const [r, g, b] = await pixel(0.5, 0.9)
    assert.ok(b > 150 && r < 70, `ikinci klip görünmüyor: ${r},${g},${b}`)
  },
  async 'video kaydı doğru süre, boyut, görüntü ve sesle çıkar'() {
    const f = await save('video.mp4')
    const info = probe(f)
    const v = info.streams.find((s) => s.codec_type === 'video')
    const a = info.streams.find((s) => s.codec_type === 'audio')
    assert.deepEqual([v.codec_name, v.width, v.height, v.avg_frame_rate], ['h264', 1080, 1920, '30/1'])
    assert.equal(a.codec_name, 'aac')
    assert.ok(Math.abs(Number(info.format.duration) - 8) < 0.1, info.format.duration)
    const [r, , b] = frameAt(f, 2.5)
    assert.ok(b > 150 && r < 70, 'ikinci klip mavi olmalı')
    assert.ok(volume(f, 2, 4) > -40, 'müzik duyulmalı')
    assert.ok(volume(f, 7.8, 8) < volume(f, 2, 4) - 10, 'müzik sonda kısılmalı')
  },
  async 'sayfa yenilenince çalışma geri gelir'() {
    await page.waitForTimeout(800)
    step = 'kapanan sayfa'
    await page.reload()
    step = 'açılan sayfa'
    await btn('Son çalışmaya devam et').click()
    await page.locator('.clock').getByText('/ 0:08,0').waitFor()
    await page.waitForTimeout(500)
    assert.ok((await pixel(0.5, 0.5))[3] === 255)
  },
  async 'şablondan video kurulur, çerçevesi ve yazıları değişir'() {
    const other = await page.context().browser().newContext({ viewport: { width: 1440, height: 900 } })
    const p = await other.newPage()
    p.on('pageerror', (e) => problems.push(String(e)))
    await p.route('**/makara/main/reklam/**', (r) => r.fulfill({ json: [] }))
    await p.goto('http://localhost:4179')
    await p.getByRole('button', { name: 'Doğum günü şablonu' }).click()
    await p.getByLabel('1. yazı').fill('Mutlu yıllar')
    const [c] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Dosyaları seç' }).click()])
    await c.setFiles([file('foto.jpg'), file('yatay.mp4')])
    await p.locator('.item.clip').nth(5).waitFor()
    assert.equal(await p.locator('.item.clip').count(), 6)
    await p.locator('.item.text', { hasText: 'Mutlu yıllar' }).waitFor()
    const edge = () => p.locator('.frame canvas').evaluate((c) => [...c.getContext('2d').getImageData(4, Math.floor(c.height / 2), 1, 1).data].slice(0, 3))
    await p.getByRole('tab', { name: 'Çerçeve' }).click()
    await p.getByRole('button', { name: 'Kalın' }).click()
    await p.waitForTimeout(600)
    assert.deepEqual(await edge(), [255, 255, 255])
    await p.getByRole('button', { name: 'Çerçeveyi kaldır' }).click()
    await p.waitForTimeout(600)
    assert.notDeepEqual(await edge(), [255, 255, 255])
    await other.close()
  },
  async 'sessizlik kesilir, video ters oynar, müzik kısılır, yer gizlenir'() {
    await fresh(async (p, open) => {
      const b = (name) => p.getByRole('button', { name, exact: true })
      await open(['konusma.mp4'])
      const clock = (t) => p.locator('.clock').getByText(`/ ${t}`).waitFor({ timeout: 60000 })
      await b('Tersten oynat').click()
      const job = p.locator('.toast.job')
      await job.waitFor()
      await job.waitFor({ state: 'detached', timeout: 60000 })
      await clock('0:06,0')
      await p.waitForTimeout(500)
      const rgb = await p.locator('.frame canvas').evaluate((c) => [...c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data])
      assert.ok(rgb[2] > 180 && rgb[0] < 60, `ters videonun başı mavi olmalı: ${rgb}`)

      await p.getByRole('tab', { name: 'Ses', exact: true }).click()
      const [c] = await Promise.all([p.waitForEvent('filechooser'), b('Müzik veya ses ekle').click()])
      await c.setFiles(file('muzik.mp3'))
      await p.getByRole('slider', { name: 'Başka ses varken kısıl' }).fill('90')
      await b('Kaydet').click()
      const dialog = p.getByRole('dialog')
      const [d] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), dialog.getByRole('button', { name: 'Kaydet' }).click()])
      const f = out + 'kisik.mp4'
      await d.saveAs(f)
      await dialog.getByRole('button', { name: 'Tamam' }).click()
      const music = (from, to) => Number(/mean_volume: (-?[\d.]+)/.exec(execFileSync('sh', ['-c', `ffmpeg -hide_banner -ss ${from} -to ${to} -i "${f}" -vn -af "highpass=f=800,highpass=f=800,bandpass=f=880:w=60,volumedetect" -f null - 2>&1`]).toString())?.[1])
      assert.ok(music(0.5, 1.5) < music(2.8, 3.2) - 8, `müzik konuşmada kısılmalı: ${music(0.5, 1.5)} ${music(2.8, 3.2)}`)

      await p.locator('.item.clip').first().click()
      await b('Sessiz yerleri kes').click()
      await p.locator('.item.clip').nth(1).waitFor()
      const len = await p.locator('.clock').textContent()
      assert.match(len, /0:04,[2-6]/)
      await p.locator('.item.clip').nth(1).click()

      await p.getByRole('tab', { name: 'Renk', exact: true }).click()
      await p.getByRole('slider', { name: 'Doygunluk' }).fill('-100')
      await p.keyboard.press('Control+Shift+C')
      await p.locator('.item.clip').first().click()
      assert.equal(await p.getByRole('slider', { name: 'Doygunluk' }).inputValue(), '0')
      await b('Stili yapıştır').click()
      assert.equal(await p.getByRole('slider', { name: 'Doygunluk' }).inputValue(), '-100')
    })
    await fresh(async (p, open) => {
      await open(['yatay.mp4'])
      const spread = () => p.locator('.frame canvas').evaluate((c) => {
        const { data } = c.getContext('2d').getImageData(c.width * 0.72, c.height * 0.7, 60, 60)
        const seen = new Set()
        for (let i = 0; i < data.length; i += 4) seen.add(data.slice(i, i + 3).join())
        return seen.size
      })
      await p.waitForTimeout(500)
      const before = await spread()
      await p.getByRole('tab', { name: 'Çıkartma' }).click()
      await p.getByRole('button', { name: 'Mozaik kutu' }).click()
      const box = await p.locator('.frame').boundingBox()
      const at = (x, y) => [box.x + box.width * x, box.y + box.height * y]
      await p.locator('.item', { hasText: 'Gizleme kutusu' }).waitFor()
      await p.mouse.move(...at(0.5, 0.5))
      await p.mouse.down()
      await p.mouse.move(...at(0.76, 0.74), { steps: 5 })
      await p.mouse.up()
      await p.waitForTimeout(600)
      const after = await spread()
      assert.ok(after < before / 20, `mozaik ayrıntıyı silmeli: ${before} ${after}`)
      await p.screenshot({ path: `${out}gizle.png` })
    })
  },
  async 'fotoğrafın üstüne çizilir'() {
    await fresh(async (p, open) => {
      await open(['foto.jpg'])
      await p.getByRole('tab', { name: 'Rötuş' }).click()
      const area = await p.getByRole('application', { name: 'Çizim alanı' }).boundingBox()
      const at = (x, y) => [area.x + area.width * x, area.y + area.height * y]
      const draw = async (kind, y) => {
        await p.getByRole('button', { name: kind, exact: true }).click()
        await p.mouse.move(...at(0.2, y))
        await p.mouse.down()
        for (let i = 1; i <= 12; i++) await p.mouse.move(...at(0.2 + i * 0.05, y + Math.sin(i) * 0.02))
        await p.mouse.up()
      }
      await p.getByRole('slider', { name: 'Kalınlık' }).fill('40')
      for (const [i, k] of ['Kalem', 'Fosforlu', 'Neon', 'Mozaik'].entries()) await draw(k, 0.2 + i * 0.2)
      const px = await p.locator('.frame canvas').evaluate((c) => [...c.getContext('2d').getImageData(c.width * 0.201, c.height * 0.2, 1, 1).data])
      assert.deepEqual(px.slice(0, 3), [0xd6, 0x28, 0x1f])
      await p.screenshot({ path: `${out}cizim.png` })
      await p.getByRole('button', { name: 'Geri al' }).click()
      await p.getByRole('button', { name: 'Hepsini temizle' }).click()
      assert.equal(await p.getByRole('button', { name: 'Hepsini temizle' }).count(), 0)
    })
  },
  async 'katman, leke silme, eğri, takip ve hareketli çıkartma'() {
    await fresh(async (p, open) => {
      const b = (name) => p.getByRole('button', { name, exact: true })
      const px = (x, y) => p.locator('.frame canvas').evaluate((c, [x, y]) => [...c.getContext('2d').getImageData(c.width * x, c.height * y, 1, 1).data].slice(0, 3), [x, y])
      await open(['leke.png'])
      await p.waitForTimeout(300)
      assert.ok((await px(0.5, 0.5))[0] < 60, 'örnekte leke olmalı')
      await p.getByRole('tab', { name: 'Rötuş' }).click()
      await b('Leke sil').click()
      await p.getByRole('slider', { name: 'Kalınlık' }).fill('120')
      const area = await p.getByRole('application').boundingBox()
      await p.mouse.move(area.x + area.width * 0.48, area.y + area.height * 0.5)
      await p.mouse.down()
      await p.mouse.move(area.x + area.width * 0.52, area.y + area.height * 0.5, { steps: 4 })
      await p.mouse.up()
      await p.waitForTimeout(300)
      assert.ok((await px(0.5, 0.5))[0] > 150, `leke silinmeli: ${await px(0.5, 0.5)}`)

      await p.locator('summary', { hasText: 'Eğriler' }).click()
      const before = await px(0.2, 0.2)
      await p.locator('.curve').scrollIntoViewIfNeeded()
      const curve = await p.locator('.curve').boundingBox()
      await p.mouse.move(curve.x + curve.width * 0.7, curve.y + curve.height * 0.3)
      await p.mouse.down()
      await p.mouse.move(curve.x + curve.width * 0.7, curve.y + curve.height * 0.8, { steps: 4 })
      await p.mouse.up()
      await p.waitForTimeout(200)
      const after = await px(0.2, 0.2)
      assert.ok(after[0] < before[0] - 60, `eğri karartmalı: ${before} ${after}`)
      await p.screenshot({ path: `${out}egri.png` })

      await p.getByRole('tab', { name: 'Katman' }).click()
      const [c] = await Promise.all([p.waitForEvent('filechooser'), b('Fotoğrafı katman yap').click()])
      await c.setFiles(file('foto.jpg'))
      await p.locator('.layers li').waitFor()
      await p.getByLabel('Karışım').selectOption('multiply')
      await b('Ayar katmanı ekle').click()
      await p.locator('.layers li').nth(1).waitFor()
      await p.getByRole('slider', { name: 'Doygunluk' }).fill('-100')
      await p.waitForTimeout(300)
      const g = await px(0.6, 0.45)
      assert.ok(Math.max(...g) - Math.min(...g) < 6, `ayar katmanı her şeyi grileştirmeli: ${g}`)
      await p.screenshot({ path: `${out}katman.png` })
    })
    await fresh(async (p, open) => {
      const b = (name) => p.getByRole('button', { name, exact: true })
      await open(['takip.mp4'])
      await p.getByRole('tab', { name: 'Çıkartma' }).click()
      await b('Hareketli ateş ekle').click()
      await p.locator('.item', { hasText: 'Hareketli ateş' }).waitFor({ timeout: 60000 })
      await p.waitForTimeout(500)
      const box = await p.locator('.frame').boundingBox()
      const drag = async (x) => {
        const t = await p.locator('.text-box').boundingBox()
        await p.mouse.move(t.x + t.width / 2, t.y + t.height / 2)
        await p.mouse.down()
        await p.mouse.move(box.x + box.width * x, box.y + box.height * 0.5, { steps: 5 })
        await p.mouse.up()
      }
      await drag(0.25)
      await b('Altındakini takip et').click()
      await p.locator('.toast.job').waitFor()
      await p.locator('.toast.job').waitFor({ state: 'detached', timeout: 60000 })
      assert.equal(await p.locator('.toast.error').count(), 0, 'takip sonuna kadar gitmeli')
      for (let i = 0; i < 12 && await b('Sonraki anahtar kare').isEnabled(); i++) await b('Sonraki anahtar kare').click()
      await p.waitForTimeout(500)
      const t = await p.locator('.text-box').boundingBox()
      const at = (t.x + t.width / 2 - box.x) / box.width
      assert.ok(Math.abs(at - 0.75) < 0.05, `çıkartma nesnenin peşinden gitmeli: ${at}`)
      await p.waitForTimeout(400)
      await p.screenshot({ path: `${out}takip.png` })
    })
  },
}

/** Temiz bir oturumda dosya açıp dener. */
async function fresh(run) {
  const other = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
  const p = await other.newPage()
  p.setDefaultTimeout(8000)
  p.on('pageerror', (e) => problems.push(String(e)))
  await p.route('**/makara/main/reklam/**', (r) => r.fulfill({ json: [] }))
  await p.goto('http://localhost:4179')
  try {
    await run(p, async (names) => {
      const [c] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Dosya seç', exact: true }).click()])
      await c.setFiles(names.map(file))
      await p.locator('.frame canvas').waitFor()
    })
  } catch (e) {
    await p.screenshot({ path: `${out}hata-oturum.png` })
    throw e
  }
  await other.close()
}

let failed = 0
for (const [name, run] of Object.entries(steps)) {
  step = name
  try {
    await run()
    console.log('geçti ', name)
  } catch (e) {
    failed++
    console.log('KALDI ', name, '\n', e.message)
    await page.screenshot({ path: `${out}hata-${failed}.png` })
    break
  }
}
if (problems.length) console.log('Konsol hataları:', problems)
await browser.close()
await server.close()
process.exit(failed || problems.length ? 1 : 0)
