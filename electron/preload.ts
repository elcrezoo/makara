import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { Desktop } from './bridge'

const call = (name: string) => (...args: unknown[]) => ipcRenderer.invoke(name, ...args)
const names = [
  'register', 'listProjects', 'createProject', 'readProject', 'writeProject', 'save', 'reveal', 'cacheRead', 'cacheWrite',
  'sceneOpen', 'sceneFrame', 'sceneClose', 'agentInfo', 'addFile', 'renameProject', 'trashProject', 'appInfo', 'setTheme', 'checkUpdate', 'saveTo', 'notify', 'chooseFolder', 'openProjects', 'installUpdate',
  'captureList', 'liveTargets', 'liveSave', 'liveStart', 'liveStop', 'recOpen', 'recWrite', 'recClose', 'setBusy', 'chatPlace', 'webOpen', 'webClose', 'hotkeys',
] as const

contextBridge.exposeInMainWorld('desktop', {
  ...Object.fromEntries(names.map((n) => [n, call(n)])),
  pathOf: (f: File) => webUtils.getPathForFile(f),
  onUpdate: (fn: Parameters<Desktop['onUpdate']>[0]) => { ipcRenderer.on('update', (_e, u) => fn(u)) },
  livePacket: (p: unknown) => ipcRenderer.send('live:packet', p),
  onWebFrame: (fn: Parameters<Desktop['onWebFrame']>[0]) => { ipcRenderer.on('web:frame', (_e, id, w, h, data) => fn(id, w, h, data)) },
  onHotkey: (fn: (key: string) => void) => { ipcRenderer.on('hotkey', (_e, k) => fn(k)) },
  onLive: (fn: Parameters<Desktop['onLive']>[0]) => { ipcRenderer.on('live', (_e, id, s) => fn(id, s)) },
  onAgentCall(fn: Parameters<Desktop['onAgentCall']>[0]) {
    ipcRenderer.on('agent:call', async (_e, id: number, tool: string, args: Record<string, unknown>) => {
      try {
        ipcRenderer.send('agent:result', id, { ok: true, value: await fn(tool, args) })
      } catch (e) {
        ipcRenderer.send('agent:result', id, { ok: false, error: e instanceof Error ? e.message : String(e) })
      }
    })
    ipcRenderer.send('agent:ready')
  },
})
