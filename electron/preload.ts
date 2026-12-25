import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { Desktop } from './bridge'

const call = (name: string) => (...args: unknown[]) => ipcRenderer.invoke(name, ...args)
const names = [
  'register', 'listProjects', 'createProject', 'readProject', 'writeProject', 'save', 'reveal', 'cacheRead', 'cacheWrite',
  'sceneOpen', 'sceneFrame', 'sceneClose', 'agentInfo',
] as const

contextBridge.exposeInMainWorld('desktop', {
  ...Object.fromEntries(names.map((n) => [n, call(n)])),
  pathOf: (f: File) => webUtils.getPathForFile(f),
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
