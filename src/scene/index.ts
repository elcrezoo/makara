import type { Scene } from '../model'
import runtime from './runtime.js?raw'

const raw = import.meta.glob<string>('./templates/*.html', { query: '?raw', import: 'default', eager: true })

export type SceneVar = { id: string; label: string; type: 'text' | 'lines' | 'number' | 'color' | 'image'; default: string }
export type Template = { id: string; name: string; seconds: number; poster: number; overlay: boolean; html: string; vars: SceneVar[] }

/** Sahnenin <html> etiketinde tanımladığı, formdan doldurulan değişkenler. */
export function sceneVars(html: string): SceneVar[] {
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const list = JSON.parse(doc.documentElement.dataset.compositionVariables ?? '[]') as Partial<SceneVar>[]
    return list.filter((v) => typeof v.id === 'string').map((v) => {
      const type = v.type as string
      return {
        id: v.id!, label: v.label ?? v.id!, default: String(v.default ?? ''),
        type: type === 'color' || type === 'image' || type === 'number' || type === 'lines' ? type : 'text',
      }
    })
  } catch {
    return []
  }
}

const ORDER = ['baslik', 'kinetik', 'isim', 'abone', 'urun', 'indirim', 'liste', 'mesaj', 'konum', 'gerisayim', 'sayac', 'grafik', 'alinti', 'kapanis']
export const TEMPLATES: Template[] = Object.entries(raw).map(([path, html]) => {
  const d = new DOMParser().parseFromString(html, 'text/html').documentElement.dataset
  return {
    id: /([^/]+)\.html$/.exec(path)![1], name: d.name!, seconds: Number(d.seconds), poster: Number(d.poster), overlay: !!d.overlay, html, vars: sceneVars(html),
  }
}).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))

export const SCENE_FPS = 30

type Options = { width: number; height: number; live?: boolean; poster?: number; image: (mediaId: string) => string }

/** Sahneyi, saati uygulama tarafından yürütülen tam bir sayfaya çevirir. */
export function buildScene(s: Pick<Scene, 'html' | 'vars' | 'duration'>, o: Options): string {
  const values = { ...s.vars }
  for (const v of sceneVars(s.html)) if (v.type === 'image' && values[v.id]) values[v.id] = o.image(values[v.id])
  const cfg = { fps: SCENE_FPS, duration: s.duration, width: o.width, height: o.height, values, live: !!o.live, poster: o.poster ?? 0 }
  const json = JSON.stringify(cfg).replace(/</g, '\\u003c')
  const head = `<link rel="stylesheet" href="app://makara/fonts/fonts.css"><script>${runtime.replace('__CONFIG__', () => json)}</script>`
  const html = /<html[\s>]/i.test(s.html) ? s.html : `<!doctype html><html><body style="margin:0">${s.html}</body></html>`
  return html.replace(/<html[^>]*?(?:'[^']*'[^>]*?|"[^"]*"[^>]*?)*>/i, (m) => m + head)
}
