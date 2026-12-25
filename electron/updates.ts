import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateState } from './bridge'

/** Yeni sürümler GitHub Releases üzerinden iner. Microsoft Store kendi güncellemesini yaptığı için orada kapalıdır. */
let tell: (u: UpdateState) => void = () => {}
const enabled = () => app.isPackaged && !process.windowsStore && !process.env.MAKARA_HOME

const EVERY = 15 * 60_000

export function startUpdates(fn: (u: UpdateState) => void) {
  tell = fn
  if (!enabled()) return
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('checking-for-update', () => tell({ state: 'checking' }))
  autoUpdater.on('update-not-available', () => tell({ state: 'none' }))
  // Sonraki denetimler inmiş sürümü yeniden bulur; aynı sürüm ikinci kez haber verilmez.
  let ready = ''
  let found = ''
  autoUpdater.on('update-available', (i) => {
    found = i.version
    if (found !== ready) tell({ state: 'downloading', version: found })
  })
  autoUpdater.on('download-progress', (p) => { if (found !== ready) tell({ state: 'downloading', progress: p.percent }) })
  autoUpdater.on('update-downloaded', (i) => {
    if (i.version === ready) return
    ready = i.version
    tell({ state: 'ready', version: ready })
  })
  autoUpdater.on('error', () => tell({ state: 'error' }))
  // İnen sürüm hazırken yeniden bakmak onu baştan indirmez; daha yenisi çıktıysa o iner.
  let last = Date.now()
  const check = () => {
    last = Date.now()
    void autoUpdater.checkForUpdates().catch(() => {})
  }
  setTimeout(check, 4000)
  setInterval(check, EVERY)
  app.on('browser-window-focus', () => { if (Date.now() - last > 3 * 60_000) check() })
}

export async function checkUpdate() {
  if (!enabled()) return tell({ state: 'none' })
  await autoUpdater.checkForUpdates().catch(() => {})
}
export const installUpdate = () => { if (enabled()) autoUpdater.quitAndInstall() }
