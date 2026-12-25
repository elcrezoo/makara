import { app, BrowserWindow, desktopCapturer, dialog, globalShortcut, ipcMain, Menu, nativeTheme, Notification, protocol, session, shell } from 'electron'
import { randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, normalize, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'
import { startUpdates, checkUpdate, installUpdate } from './updates'
import { startAgentServer } from './agentServer'
import type { AgentInfo, ProjectInfo } from './bridge'
import { captureList, guardClose, livePacket, liveSave, liveStart, liveStop, liveTargets, recClose, recOpen, recWrite } from './live'
import { chatPlace, webClose, webOpen } from './web'
import type { Packet, StreamInfo } from './rtmp'
import { closeScene, openScene, sceneFrame, sceneHtml } from './scenes'

const NAME = 'Makara'
/** Uygulamanın ilk adı; o günlerden kalan projeler burada durur. */
const OLD_NAME = 'Heimer Edit'
app.setName(NAME)
if (process.env.MAKARA_HOME) {
  app.setPath('userData', join(process.env.MAKARA_HOME, 'veri'))
  app.setPath('documents', process.env.MAKARA_HOME)
}
const DIST = join(__dirname, '../dist')
const ORIGIN = 'app://makara'
// Windows bildirimleri kısayoldaki kimlikle eşleşmeli. Store sürümünde kimliği paket verir.
if (process.platform === 'win32' && !process.windowsStore) app.setAppUserModelId('com.elcrezoo.makara')
const hidden = process.argv.includes('--hidden')

// Yapay zekâ modelleri birden çok çekirdek kullanabilsin.
app.commandLine.appendSwitch('enable-features', 'SharedArrayBuffer')

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
])

let win: BrowserWindow | null = null
let showWhenReady = !hidden

// --- Dosyalar ---------------------------------------------------------------

/** Arayüzün okumasına izin verilen dosyalar: yalnızca açılan veya projede geçenler. */
const files = new Map<string, string>()
const MIME: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mkv': 'video/x-matroska',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.flac': 'audio/flac',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.bmp': 'image/bmp',
}

async function register(path: string) {
  const full = resolve(path)
  const s = await stat(full).catch(() => null)
  if (!s?.isFile()) return null
  let token = [...files].find(([, p]) => p === full)?.[0]
  if (!token) files.set((token = randomBytes(16).toString('hex')), full)
  return { url: `${ORIGIN}/media/${token}`, name: basename(full), path: full }
}

/** Video öğesi ve çözücü dosyanın parçalarını ister; bu yüzden Range desteklenir. */
async function serveFile(path: string, req: Request): Promise<Response> {
  const s = await stat(path).catch(() => null)
  if (!s?.isFile()) return new Response('Bulunamadı', { status: 404 })
  const headers: Record<string, string> = {
    'content-type': MIME[extname(path).toLowerCase()] ?? 'application/octet-stream',
    'accept-ranges': 'bytes', 'access-control-allow-origin': '*',
  }
  let start = 0
  let end = s.size - 1
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '')
  if (m && (m[1] || m[2])) {
    if (m[1]) {
      start = Number(m[1])
      if (m[2]) end = Math.min(end, Number(m[2]))
    } else start = Math.max(0, s.size - Number(m[2]))
    if (start > end) return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${s.size}` } })
    headers['content-range'] = `bytes ${start}-${end}/${s.size}`
  }
  headers['content-length'] = String(Math.max(0, end - start + 1))
  const body = s.size && req.method !== 'HEAD' ? (Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream) : null
  return new Response(body, { status: m ? 206 : 200, headers })
}

function serve(req: Request): Promise<Response> | Response {
  const url = new URL(req.url)
  if (url.host.startsWith('scene-')) {
    const html = url.pathname === '/' ? sceneHtml(Number(url.host.slice(6))) : undefined
    return html === undefined ? new Response('', { status: 404 }) : new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })
  }
  if (url.host !== 'makara') return new Response('', { status: 404 })
  const media = /^\/media\/([0-9a-f]+)$/.exec(url.pathname)
  if (media) {
    const path = files.get(media[1])
    return path ? serveFile(path, req) : new Response('', { status: 404 })
  }
  const path = normalize(join(DIST, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)))
  return path.startsWith(DIST + sep) ? serveAsset(path) : new Response('', { status: 404 })
}

async function serveAsset(path: string): Promise<Response> {
  // Uygulama paketi (asar) içinden okur.
  const body = await readFile(path).catch(() => null)
  if (!body) return new Response('', { status: 404 })
  return new Response(new Uint8Array(body), { headers: { 'content-type': MIME[extname(path)] ?? 'application/octet-stream', 'access-control-allow-origin': '*' } })
}

// --- Projeler ---------------------------------------------------------------

const root = () => join(app.getPath('documents'), NAME)
const roots = () => [root(), join(app.getPath('documents'), OLD_NAME)]
const projectFile = (dir: string) => {
  const full = resolve(dir)
  if (!roots().some((r) => dirname(full) === resolve(r))) throw new Error('Proje klasörü Belgeler içinde olmalı.')
  return join(full, 'proje.json')
}

async function listProjects(): Promise<ProjectInfo[]> {
  const out: ProjectInfo[] = []
  for (const r of roots()) {
    for (const d of await readdir(r, { withFileTypes: true }).catch(() => [])) {
      if (!d.isDirectory()) continue
      const dir = join(r, d.name)
      const s = await stat(projectFile(dir)).catch(() => null)
      if (!s) continue
      const cover = await register(join(dir, 'kapak.jpg'))
      out.push({ dir, name: d.name, savedAt: s.mtimeMs, cover: cover ? `${cover.url}?${s.mtimeMs}` : undefined })
    }
  }
  return out.sort((a, b) => b.savedAt - a.savedAt)
}

const cleanName = (name: string) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 60)

async function createProject(name: string): Promise<ProjectInfo> {
  const clean = cleanName(name) || 'Adsız'
  await mkdir(root(), { recursive: true })
  for (let i = 1; ; i++) {
    const n = i === 1 ? clean : `${clean} ${i}`
    const dir = join(root(), n)
    try {
      await mkdir(dir)
      return { dir, name: n, savedAt: Date.now() }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    }
  }
}

let writing: Promise<unknown> = Promise.resolve()
/** Önce geçici dosyaya yazar: elektrik kesilse de eski proje bozulmaz. */
function writeProject(dir: string, data: unknown, cover: string | null) {
  const file = projectFile(dir)
  const next = writing.catch(() => {}).then(async () => {
    await writeFile(file + '.tmp', JSON.stringify(data, null, 1))
    await rename(file + '.tmp', file)
    if (cover) await writeFile(join(dirname(file), 'kapak.jpg'), Buffer.from(cover.slice(cover.indexOf(',') + 1), 'base64'))
  })
  writing = next
  return next
}

/** Kayıt, ses efekti ve çıkartma gibi uygulamanın ürettiği dosyalar projenin yanında durur. */
async function addFile(dir: string, name: string, data: ArrayBuffer) {
  const folder = join(dirname(projectFile(dir)), 'medya')
  await mkdir(folder, { recursive: true })
  const ext = extname(name)
  const base = cleanName(basename(name, ext)) || 'dosya'
  for (let i = 1; ; i++) {
    const path = join(folder, `${base}${i === 1 ? '' : ` ${i}`}${ext}`)
    try {
      await writeFile(path, new Uint8Array(data), { flag: 'wx' })
      return path
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    }
  }
}

async function renameProject(dir: string, name: string): Promise<ProjectInfo> {
  const file = projectFile(dir)
  const from = dirname(file)
  const n = cleanName(name)
  if (!n) throw new Error('Ad boş olamaz.')
  const to = join(dirname(from), n)
  if (await stat(to).catch(() => null)) throw new Error(`"${n}" adlı bir proje zaten var.`)
  await writing.catch(() => {})
  await rename(from, to)
  // Projenin kendi ürettiği dosyaların yolu da klasörle birlikte değişti.
  const data = JSON.parse(await readFile(join(to, 'proje.json'), 'utf8')) as { files?: Record<string, { path: string }> }
  for (const f of Object.values(data.files ?? {})) if (f.path.startsWith(from + sep)) f.path = join(to, f.path.slice(from.length + 1))
  await writeProject(to, data, null)
  return { dir: to, name: n, savedAt: Date.now() }
}

// --- Sahne önbelleği ve kayıt -------------------------------------------------

const cacheFile = (key: string) => {
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error('Geçersiz önbellek anahtarı')
  return join(app.getPath('userData'), 'sahneler', `${key}.webm`)
}
const bytes = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)

async function save(data: ArrayBuffer, name: string, path?: string) {
  let target = path
  if (!target) {
    const ext = extname(name).slice(1)
    const dir = app.getPath(ext === 'mp4' ? 'videos' : ext === 'wav' ? 'music' : 'pictures')
    const r = await dialog.showSaveDialog(win!, { defaultPath: join(dir, basename(name)), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
    if (r.canceled || !r.filePath) return null
    target = r.filePath
  }
  await writeFile(target, new Uint8Array(data))
  return target
}

async function saveTo(data: ArrayBuffer, folder: string, name: string) {
  const file = basename(name)
  const ext = extname(file)
  for (let i = 1; ; i++) {
    const target = join(folder, i === 1 ? file : `${file.slice(0, file.length - ext.length)} (${i})${ext}`)
    try {
      await writeFile(target, new Uint8Array(data), { flag: 'wx' })
      return target
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    }
  }
}

// --- Yapay zekâ bağlantısı ------------------------------------------------------

function agentInfo(): AgentInfo {
  const script = app.isPackaged ? join(process.resourcesPath, 'agent', 'makara.cjs') : join(__dirname, 'makara.cjs')
  return { command: process.execPath, args: [script, 'mcp'], env: { ELECTRON_RUN_AS_NODE: '1' } }
}

let calls = 0
const pending = new Map<number, (r: { ok: boolean; value?: unknown; error?: string }) => void>()
let agentReady: () => void
const whenAgentReady = new Promise<void>((ok) => { agentReady = ok })

async function callTool(tool: string, args: unknown) {
  await whenAgentReady
  if (!win) throw new Error('Uygulama penceresi kapalı.')
  if (tool === 'show_app') {
    show()
    return 'Uygulama penceresi açıldı.'
  }
  const id = ++calls
  const r = await new Promise<{ ok: boolean; value?: unknown; error?: string }>((done) => {
    pending.set(id, done)
    win!.webContents.send('agent:call', id, tool, args)
  })
  pending.delete(id)
  if (!r.ok) throw new Error(r.error)
  return r.value
}

// --- Pencere ------------------------------------------------------------------

const show = () => {
  showWhenReady = true
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

const bar = () => (nativeTheme.themeSource === 'dark' ? { color: '#0b0c0e', symbolColor: '#f1f3f6', height: 45 } : { color: '#d9dbe0', symbolColor: '#17181c', height: 45 })

// Çöp toplayıcı, tıklanmayı bekleyen bildirimi silmesin.
const notices = new Set<Notification>()
function notify(title: string, body: string, link?: string) {
  // Yapay zekâ aracının gizli açtığı uygulama bildirim göndermez.
  if (!win?.isVisible() || !Notification.isSupported()) return
  const n = new Notification({ title: String(title).slice(0, 80), body: String(body).slice(0, 240), icon: join(DIST, 'icon.png') })
  notices.add(n)
  if (notices.size > 10) notices.delete([...notices][0])
  n.on('click', () => {
    show()
    if (link?.startsWith('https://')) void shell.openExternal(link)
  })
  n.show()
}

/** Süren iş: "Yayın", "Kayıt" veya boş. Arayüz bildirir. */
let busy = ''

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, show: false, backgroundColor: '#0b0c0e', title: NAME, autoHideMenuBar: true,
    titleBarStyle: 'hidden', titleBarOverlay: bar(),
    webPreferences: { preload: join(__dirname, 'preload.cjs'), backgroundThrottling: false, sandbox: true, contextIsolation: true, spellcheck: false },
  })
  win.once('ready-to-show', () => showWhenReady && show())
  guardClose(win, () => busy)
  // Yayın sürerken sayfa yenilenir ya da çökerse sunucudaki yayın açık kalmasın.
  win.webContents.on('did-start-navigation', (d) => { if (d.isMainFrame && !d.isSameDocument) { busy = ''; liveStop(); webClose(); chatPlace(win!, '', null); globalShortcut.unregisterAll() } })
  win.webContents.on('render-process-gone', () => { busy = ''; liveStop() })
  win.on('closed', () => { win = null; webClose() })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`${ORIGIN}/`)) e.preventDefault() })
  void win.loadURL(`${ORIGIN}/`)
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_e, argv) => { if (!argv.includes('--hidden')) show() })
  app.on('window-all-closed', () => void writing.catch(() => {}).then(() => app.quit()))
  void app.whenReady().then(async () => {
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.getApplicationMenu() : null)
    protocol.handle('app', serve)
    session.defaultSession.setPermissionRequestHandler((_w, permission, done) => done(permission === 'clipboard-sanitized-write' || permission === 'media' || permission === 'display-capture'))
    // Bilgisayar sesi için: seçim penceresi açmadan ana ekranla birlikte sistem sesini verir.
    session.defaultSession.setDisplayMediaRequestHandler((_r, done) => {
      void desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }).then(([video]) => done(video ? { video, audio: 'loopback' } : {}), () => done({}))
    })

    const handlers: Record<string, (...a: never[]) => unknown> = {
      register, listProjects, createProject, writeProject, save, saveTo, notify, agentInfo, addFile, renameProject, checkUpdate, installUpdate,
      appInfo: () => ({ version: app.getVersion(), store: !!process.windowsStore }),
      chooseFolder: async () => {
        const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory', 'createDirectory'] })
        return r.canceled ? null : r.filePaths[0]
      },
      openProjects: async () => {
        await mkdir(root(), { recursive: true })
        await shell.openPath(root())
      },
      trashProject: async (dir: string) => shell.trashItem(dirname(projectFile(dir))),
      setTheme: (dark: boolean) => {
        nativeTheme.themeSource = dark ? 'dark' : 'light'
        if (process.platform !== 'darwin') win?.setTitleBarOverlay(bar())
      },
      readProject: async (dir: string) => JSON.parse(await readFile(projectFile(dir), 'utf8')),
      reveal: (p: string) => shell.showItemInFolder(p),
      cacheRead: async (k: string) => readFile(cacheFile(k)).then(bytes, () => null),
      cacheWrite: async (k: string, d: ArrayBuffer) => {
        await mkdir(join(app.getPath('userData'), 'sahneler'), { recursive: true })
        await writeFile(cacheFile(k), new Uint8Array(d))
      },
      captureList, liveTargets, liveSave, liveStop, recOpen, recWrite, recClose,
      liveStart: (ids: string[], info: StreamInfo) => liveStart(ids, info, (id, s) => win?.webContents.send('live', id, s)),
      chatPlace: (url: string, box: Parameters<typeof chatPlace>[2]) => chatPlace(win!, url, box),
      webOpen: (id: string, url: string, w: number, h: number, css: string) => webOpen(id, url, w, h, css, (fw, fh, data) => win?.webContents.send('web:frame', id, fw, fh, data)),
      webClose,
      /** Oyun gibi başka bir pencere öndeyken de çalışan kısayollar. Alınamayanları döndürür. */
      hotkeys: (keys: string[]) => {
        globalShortcut.unregisterAll()
        return keys.filter((k) => !globalShortcut.register(k, () => win?.webContents.send('hotkey', k)))
      },
      setBusy: (what: string) => { busy = String(what) },
      sceneOpen: openScene, sceneFrame, sceneClose: closeScene,
    }
    for (const [name, fn] of Object.entries(handlers)) {
      ipcMain.handle(name, (e, ...a) => {
        // Yalnızca uygulamanın kendi penceresi; sahnelerin bu kapıya erişimi yok.
        if (e.sender !== win?.webContents || e.senderFrame !== win.webContents.mainFrame) throw new Error('İzin yok')
        return (fn as (...x: unknown[]) => unknown)(...a)
      })
    }
    ipcMain.on('live:packet', (e, p: Packet) => { if (e.sender === win?.webContents && e.senderFrame === win.webContents.mainFrame) livePacket(p) })
    ipcMain.on('agent:ready', () => agentReady())
    ipcMain.on('agent:result', (_e, id: number, r) => pending.get(id)?.(r))
    createWindow()
    startUpdates((u) => win?.webContents.send('update', u))
    await startAgentServer(join(app.getPath('userData'), 'baglanti.json'), callTool)
  })
}
