import { create } from 'zustand'
import { SPEECH_MODELS } from './ai'

/** Kullanıcının tercihleri; bu cihazda saklanır, projelere yazılmaz. */
export type Prefs = {
  short: number
  fps: number
  level: number
  format: 'jpeg' | 'png' | 'webp'
  quality: number
  /** Boşsa her kayıtta sorulur. */
  folder: string
  photoSeconds: number
  language: string
  model: string
  adsClosed: number
  /** Windows bildirimleri. */
  notify: boolean
}
const KEY = 'tercihler'
const DEFAULTS: Prefs = { short: 1080, fps: 30, level: 1, format: 'jpeg', quality: 92, folder: '', photoSeconds: 4, language: 'turkish', model: SPEECH_MODELS[1].id, adsClosed: 0, notify: true }

const read = (): Partial<Prefs> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}')
  } catch {
    return {}
  }
}
export const usePrefs = create<Prefs>(() => ({ ...DEFAULTS, ...read() }))
export function setPrefs(p: Partial<Prefs>) {
  usePrefs.setState(p)
  try { localStorage.setItem(KEY, JSON.stringify(usePrefs.getState())) } catch { /* depolama kapalıysa yalnızca bu oturumda geçerli */ }
}
export const resetPrefs = () => setPrefs({ ...DEFAULTS, adsClosed: usePrefs.getState().adsClosed })
