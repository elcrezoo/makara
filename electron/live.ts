import { app, desktopCapturer, dialog, safeStorage, type BrowserWindow } from 'electron'
import { mkdir, open, readFile, stat, writeFile, type FileHandle } from 'node:fs/promises'
import { join } from 'node:path'
import type { CaptureItem, LiveTarget } from './bridge'
import { parseServer, Publisher, type LiveState, type Packet, type StreamInfo } from './rtmp'

// --- Yayın hesapları ---------------------------------------------------------------

type Saved = { name: string; server: string; on: boolean; key?: string }
const DEFAULTS: Record<string, Saved> = {
  youtube: { name: 'YouTube', server: 'rtmps://a.rtmps.youtube.com/live2', on: false },
  twitch: { name: 'Twitch', server: 'rtmps://ingest.global-contribute.live-video.net:443/app', on: false },
  kick: { name: 'Kick', server: 'rtmps://fa723fc1b171.global-contribute.live-video.net:443/app', on: false },
  ozel: { name: 'Başka sunucu', server: '', on: false },
}
const file = () => join(app.getPath('userData'), 'yayin.json')
/** Anahtarlar diske yalnızca Windows'un kullanıcıya bağlı şifrelemesiyle yazılır; şifreleme yoksa kapanınca unutulur. */
const memory = new Map<string, string>()
const canSeal = () => safeStorage.isEncryptionAvailable() && (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text')

async function readAll(): Promise<Record<string, Saved>> {
  const saved = await readFile(file(), 'utf8').then((s) => JSON.parse(s) as Record<string, Partial<Saved>>, () => ({} as Record<string, Partial<Saved>>))
  return Object.fromEntries(Object.entries(DEFAULTS).map(([id, d]) => [id, { ...d, ...saved[id], name: d.name }]))
}
function keyOf(id: string, s: Saved) {
  if (memory.has(id)) return memory.get(id)!
  if (!s.key) return ''
  try { return safeStorage.decryptString(Buffer.from(s.key, 'base64')) } catch { return '' }
}
/** Arayüz anahtarın kendisini görmez, yalnızca olup olmadığını bilir. */
export async function liveTargets(): Promise<LiveTarget[]> {
  return Object.entries(await readAll()).map(([id, s]) => ({ id, name: s.name, server: s.server, on: s.on, hasKey: !!keyOf(id, s) }))
}
let last: Promise<unknown> = Promise.resolve()
/** Kayıtlar sıraya girer: adres ve anahtar art arda değişince biri diğerini ezmesin. */
export function liveSave(...a: Parameters<typeof change>) {
  const next = last.catch(() => {}).then(() => change(...a))
  last = next
  return next
}
async function change(id: string, to: { server?: string; on?: boolean; key?: string }) {
  const all = await readAll()
  const s = all[id]
  if (!s) throw new Error('Böyle bir platform yok.')
  if (to.server !== undefined) s.server = to.server.trim() || DEFAULTS[id].server
  if (to.on !== undefined) s.on = to.on
  if (to.key !== undefined) {
    const key = to.key.trim()
    memory.delete(id)
    delete s.key
    if (key && canSeal()) s.key = safeStorage.encryptString(key).toString('base64')
    else if (key) memory.set(id, key)
  }
  await writeFile(file(), JSON.stringify(all, null, 1))
  return liveTargets()
}

// --- Yayın --------------------------------------------------------------------------

const publishers = new Map<string, Publisher>()

export async function liveStart(ids: string[], info: StreamInfo, report: (id: string, s: LiveState) => void) {
  const all = await readAll()
  const list = ids.map((id) => {
    const s = all[id]
    const key = s && keyOf(id, s)
    if (!key) throw new Error(`${s?.name ?? id} için yayın anahtarı yok.`)
    parseServer(s.server)
    return { id, server: s.server, key }
  })
  for (const { id, server, key } of list) {
    publishers.get(id)?.stop()
    publishers.set(id, new Publisher(server, key, info, (s) => report(id, s)))
  }
}
export const livePacket = (p: Packet) => { for (const x of publishers.values()) x.push(p) }
export function liveStop(id?: string) {
  for (const [k, p] of publishers) if (!id || k === id) {
    publishers.delete(k)
    p.stop()
  }
}

// --- Ekran ve pencereler --------------------------------------------------------------

export async function captureList(): Promise<CaptureItem[]> {
  const list = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 180 } })
  let n = 0
  const screens = list.filter((s) => s.id.startsWith('screen:')).length
  return list.map((s) => {
    const screen = s.id.startsWith('screen:')
    return { id: s.id, kind: screen ? 'screen' : 'window', name: screen ? (screens > 1 ? `Ekran ${++n}` : 'Ekran') : s.name, thumb: s.thumbnail.isEmpty() ? '' : s.thumbnail.toDataURL() }
  })
}

// --- Kayıt dosyası ---------------------------------------------------------------------

let files = 0
const open_ = new Map<number, { h: FileHandle; path: string }>()

export async function recOpen(folder: string) {
  const dir = folder || join(app.getPath('videos'), 'Makara')
  await mkdir(dir, { recursive: true })
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  const base = `Makara ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`
  for (let i = 1; ; i++) {
    const path = join(dir, `${base}${i > 1 ? ` (${i})` : ''}.mp4`)
    if (await stat(path).catch(() => null)) continue
    open_.set(++files, { h: await open(path, 'wx'), path })
    return { id: files, path }
  }
}
export async function recWrite(id: number, position: number, data: Uint8Array) {
  const f = open_.get(id)
  if (!f) throw new Error('Kayıt dosyası kapalı.')
  await f.h.write(data, 0, data.length, position)
}
export async function recClose(id: number) {
  const f = open_.get(id)
  open_.delete(id)
  await f?.h.close()
}

/** Yayın veya kayıt sürerken pencerenin yanlışlıkla kapanmasını önler. */
export function guardClose(win: BrowserWindow, busy: () => string) {
  win.on('close', (e) => {
    const what = busy()
    if (!what) return
    const r = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Kapatma', 'Bitir ve kapat'], defaultId: 0, cancelId: 0, title: 'Makara', message: `${what} sürüyor.`, detail: 'Uygulamayı kapatırsan biter. Kaydedilen bölüm dosyada kalır.' })
    if (r === 0) e.preventDefault()
    else liveStop()
  })
}
