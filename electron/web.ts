import { BrowserWindow, session, shell, WebContentsView, type Session } from 'electron'

/** Sohbet sayfaları ve web kaynakları uygulamadan ayrı bir oturumda çalışır: Makara'nın dosyalarına ve anahtarlarına erişemez. */
const PARTITION = 'persist:web'
/** Yayın araçları bazen bu bilgisayardaki bir sayfayı verir; onun dışında yalnız güvenli bağlantı açılır. */
const allowed = (url: string) => {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname))
  } catch { return false }
}
let ready: Session | null = null
function web() {
  if (ready) return ready
  ready = session.fromPartition(PARTITION)
  ready.setPermissionRequestHandler((_w, _p, done) => done(false))
  ready.on('will-download', (e) => e.preventDefault())
  // Bazı siteler gömülü tarayıcıyı eski sayar; tarayıcının kendi adı kullanılır.
  ready.setUserAgent(ready.getUserAgent().replace(/ (makara|Makara|Electron)\/\S+/g, ''))
  return ready
}
const prefs = () => ({ session: web(), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false })
const fence = (wc: Electron.WebContents) => {
  wc.on('will-navigate', (e, url) => { if (!allowed(url)) e.preventDefault() })
  wc.on('will-redirect', (e, url) => { if (!allowed(url)) e.preventDefault() })
}

// --- Sohbet paneli ---------------------------------------------------------------

type Box = { x: number; y: number; width: number; height: number }
let view: WebContentsView | null = null
let shown = ''

/** Platformun kendi sohbet sayfasını pencerenin verilen yerine koyar. `box` yoksa gizler ama sayfa açık kalır. */
export function chatPlace(win: BrowserWindow, url: string, box: Box | null) {
  if (!url || !allowed(url)) {
    if (view) {
      win.contentView.removeChildView(view)
      view.webContents.close()
      view = null
      shown = ''
    }
    return
  }
  if (!view) {
    view = new WebContentsView({ webPreferences: prefs() })
    view.setBackgroundColor('#17181c')
    const wc = view.webContents
    fence(wc)
    // Giriş pencereleri aynı oturumda açılır, diğer bağlantılar tarayıcıya gider.
    wc.setWindowOpenHandler(({ url, features }) => {
      if (allowed(url) && features) return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 720, autoHideMenuBar: true, webPreferences: prefs() } }
      if (url.startsWith('https://')) void shell.openExternal(url)
      return { action: 'deny' }
    })
    wc.on('did-create-window', (w) => fence(w.webContents))
    win.contentView.addChildView(view)
  }
  if (shown !== url) {
    shown = url
    void view.webContents.loadURL(url).catch(() => {})
  }
  view.setVisible(!!box)
  if (box) view.setBounds({ x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) })
}

// --- Web kaynağı -----------------------------------------------------------------

const pages = new Map<string, BrowserWindow>()

/** Sayfayı görünmeyen saydam bir pencerede çizer; değişen her kareyi verir. Sesi bilgisayarın sesinden çıkar. */
export async function webOpen(id: string, url: string, width: number, height: number, css: string, frame: (w: number, h: number, data: Buffer) => void) {
  webClose(id)
  if (!allowed(url)) throw new Error('Adres https:// ile başlamalı.')
  const win = new BrowserWindow({
    show: false, frame: false, transparent: true, width, height,
    webPreferences: { ...prefs(), offscreen: { deviceScaleFactor: 1 }, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  })
  pages.set(id, win)
  win.setContentSize(width, height)
  const wc = win.webContents
  fence(wc)
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  wc.setFrameRate(30)
  const style = () => void wc.insertCSS(`html, body { background: transparent !important; overflow: hidden !important; }\n${css}`).catch(() => {})
  wc.on('dom-ready', style)
  wc.on('paint', (_e, _dirty, img) => {
    const { width: w, height: h } = img.getSize()
    if (w && h) frame(w, h, img.toBitmap())
  })
  wc.on('render-process-gone', () => { if (pages.get(id) === win && !win.isDestroyed()) wc.reload() })
  try { await win.loadURL(url) } catch (e) {
    // Yönlendirme yüklemeyi yarıda kesmiş sayılır; bu bir hata değildir.
    if ((e as { code?: string }).code !== 'ERR_ABORTED') {
      if (pages.get(id) === win) webClose(id)
      throw new Error('Sayfa açılamadı.')
    }
  }
}
export function webClose(id?: string) {
  for (const [k, w] of pages) if (!id || k === id) {
    pages.delete(k)
    if (!w.isDestroyed()) w.destroy()
  }
}
