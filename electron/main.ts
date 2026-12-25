import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, session, shell } from 'electron'
import { randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { basename, extname, join, normalize, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'
import { startAgentServer } from './agentServer'
import type { AgentInfo, ProjectInfo } from './bridge'
import { closeScene, openScene, sceneFrame, sceneHtml } from './scenes'

const NAME = 'Heimer Edit'
app.setName(NAME)
if (process.env.HEIMER_HOME) {
  app.setPath('userData', join(process.env.HEIMER_HOME, 'veri'))
  app.setPath('documents', process.env.HEIMER_HOME)
}
const DIST = join(__dirname, '../dist')
const ORIGIN = 'app://heimer'
const hidden = process.argv.includes('--hidden')

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
])

let win: BrowserWindow | null = null
let showWhenReady = !hidden

// --- Dosyalar ---------------------------------------------------------------

/** Arayüzün okumasına izin verilen dosyalar: yalnızca açılan veya projede geçenler. */
const files = new Map<string, string>()
const MIME: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json',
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
  if (url.host !== 'heimer') return new Response('', { status: 404 })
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
const projectFile = (dir: string) => {
  const full = resolve(dir)
  if (!full.startsWith(resolve(root()) + sep)) throw new Error('Proje klasörü Belgeler içinde olmalı.')
  return join(full, 'proje.json')
}

async function listProjects(): Promise<ProjectInfo[]> {
  const names = await readdir(root(), { withFileTypes: true }).catch(() => [])
  const out: ProjectInfo[] = []
  for (const d of names) {
    if (!d.isDirectory()) continue
    const dir = join(root(), d.name)
    const s = await stat(projectFile(dir)).catch(() => null)
    if (s) out.push({ dir, name: d.name, savedAt: s.mtimeMs })
  }
  return out.sort((a, b) => b.savedAt - a.savedAt)
}

async function createProject(name: string): Promise<ProjectInfo> {
  const clean = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 60) || 'Adsız'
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
function writeProject(dir: string, data: unknown) {
  const file = projectFile(dir)
  const next = writing.catch(() => {}).then(async () => {
    await writeFile(file + '.tmp', JSON.stringify(data, null, 1))
    await rename(file + '.tmp', file)
  })
  writing = next
  return next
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
    const dir = app.getPath(ext === 'mp4' ? 'videos' : 'pictures')
    const r = await dialog.showSaveDialog(win!, { defaultPath: join(dir, basename(name)), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
    if (r.canceled || !r.filePath) return null
    target = r.filePath
  }
  await writeFile(target, new Uint8Array(data))
  return target
}

// --- Yapay zekâ bağlantısı ------------------------------------------------------

function agentInfo(): AgentInfo {
  const script = app.isPackaged ? join(process.resourcesPath, 'agent', 'heimer.cjs') : join(__dirname, 'heimer.cjs')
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

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, show: false, backgroundColor: '#e3e3e3', title: NAME, autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, 'preload.cjs'), backgroundThrottling: false, sandbox: true, contextIsolation: true, spellcheck: false },
  })
  win.once('ready-to-show', () => showWhenReady && show())
  win.on('closed', () => { win = null })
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
    session.defaultSession.setPermissionRequestHandler((_w, permission, done) => done(permission === 'clipboard-sanitized-write'))

    const handlers: Record<string, (...a: never[]) => unknown> = {
      register, listProjects, createProject, writeProject, save, agentInfo,
      readProject: async (dir: string) => JSON.parse(await readFile(projectFile(dir), 'utf8')),
      reveal: (p: string) => shell.showItemInFolder(p),
      cacheRead: async (k: string) => readFile(cacheFile(k)).then(bytes, () => null),
      cacheWrite: async (k: string, d: ArrayBuffer) => {
        await mkdir(join(app.getPath('userData'), 'sahneler'), { recursive: true })
        await writeFile(cacheFile(k), new Uint8Array(d))
      },
      sceneOpen: openScene, sceneFrame, sceneClose: closeScene,
    }
    for (const [name, fn] of Object.entries(handlers)) {
      ipcMain.handle(name, (e, ...a) => {
        // Yalnızca uygulamanın kendi penceresi; sahnelerin bu kapıya erişimi yok.
        if (e.sender !== win?.webContents || e.senderFrame !== win.webContents.mainFrame) throw new Error('İzin yok')
        return (fn as (...x: unknown[]) => unknown)(...a)
      })
    }
    ipcMain.on('agent:ready', () => agentReady())
    ipcMain.on('agent:result', (_e, id: number, r) => pending.get(id)?.(r))
    createWindow()
    await startAgentServer(join(app.getPath('userData'), 'baglanti.json'), callTool)
  })
}
