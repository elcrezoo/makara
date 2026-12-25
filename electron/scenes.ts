import { BrowserWindow, session, type NativeImage } from 'electron'

/**
 * HTML sahneleri görünmeyen bir pencerede kare kare çizer. Her kare için sahnenin saati elle
 * ayarlanır, bu yüzden sonuç bilgisayarın hızına bağlı değildir.
 */
type Open = { html: string; win: BrowserWindow; width: number; height: number }
const open = new Map<number, Open>()
let next = 1

export const sceneHtml = (id: number) => open.get(id)?.html

function paint(s: Open, ms: number): Promise<NativeImage | null> {
  return new Promise((done) => {
    const wc = s.win.webContents
    const timer = setTimeout(() => finish(null), ms)
    const finish = (img: NativeImage | null) => {
      clearTimeout(timer)
      wc.off('paint', on)
      done(img)
    }
    const on = (_e: unknown, _dirty: unknown, img: NativeImage) => {
      const { width, height } = img.getSize()
      if (width === s.width && height === s.height) finish(img)
    }
    wc.on('paint', on)
    wc.invalidate()
  })
}

async function grab(s: Open): Promise<NativeImage> {
  for (let i = 0; i < 20; i++) {
    const img = await paint(s, 500)
    if (img) return img
  }
  throw new Error('Sahne çizilemedi.')
}

export async function openScene(html: string, width: number, height: number): Promise<number> {
  const id = next++
  const ses = session.fromPartition('sahne')
  if (!ses.protocol.isProtocolHandled('app')) {
    ses.protocol.handle('app', (req) => session.defaultSession.fetch(req.url, { headers: req.headers }))
    ses.setPermissionRequestHandler((_w, _p, done) => done(false))
  }
  const win = new BrowserWindow({
    show: false, frame: false, transparent: true, width, height,
    webPreferences: { offscreen: { deviceScaleFactor: 1 }, session: ses, sandbox: true, contextIsolation: true, backgroundThrottling: false, spellcheck: false },
  })
  // Ekrandan büyük kareler de tam boy çizilsin.
  win.setContentSize(width, height)
  win.webContents.setFrameRate(120)
  win.webContents.setAudioMuted(true)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  const s = { html, win, width, height }
  open.set(id, s)
  try {
    const url = `app://scene-${id}/`
    await win.loadURL(url)
    win.webContents.on('will-navigate', (e) => e.preventDefault())
    await win.webContents.executeJavaScript('__heimer.ready()')
    await grab(s)
    return id
  } catch (e) {
    closeScene(id)
    throw e
  }
}

export async function sceneFrame(id: number, t: number): Promise<Uint8Array> {
  const s = open.get(id)
  if (!s) throw new Error('Sahne kapalı.')
  await s.win.webContents.executeJavaScript(`__heimer.seek(${Number(t)})`)
  return (await grab(s)).toBitmap()
}

export function closeScene(id: number) {
  open.get(id)?.win.destroy()
  open.delete(id)
}
