import type { Reply, Request, Word } from './worker'

export type { Word }
export const SPEECH_MODELS = [
  { id: 'onnx-community/whisper-base_timestamped', name: 'Hızlı', size: '77 MB' },
  { id: 'onnx-community/whisper-small_timestamped', name: 'Daha doğru', size: '249 MB' },
]
export const LANGUAGES = [
  { id: 'turkish', name: 'Türkçe' }, { id: 'english', name: 'İngilizce' }, { id: 'german', name: 'Almanca' }, { id: 'french', name: 'Fransızca' }, { id: 'spanish', name: 'İspanyolca' },
  { id: 'arabic', name: 'Arapça' }, { id: 'russian', name: 'Rusça' }, { id: 'azerbaijani', name: 'Azerbaycanca' },
]

let worker: Worker | null = null
let busy = false

/** Aynı anda tek iş çalışır. */
export function ask(req: Request, transfer: Transferable[], onProgress: (p: number, label: string) => void): Promise<Exclude<Reply, { progress: number } | { error: string }>> {
  if (busy) return Promise.reject(new Error('Başka bir yapay zekâ işi sürüyor. Bitince yeniden dene.'))
  busy = true
  const w = (worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
  return new Promise<Exclude<Reply, { progress: number } | { error: string }>>((ok, no) => {
    w.onmessage = (e: MessageEvent<Reply>) => {
      if ('progress' in e.data) onProgress(e.data.progress, e.data.label)
      else if ('error' in e.data) no(new Error(e.data.error))
      else ok(e.data)
    }
    w.onerror = (e) => {
      worker = null
      no(new Error(`Yapay zekâ başlatılamadı: ${e.message || 'bilinmeyen hata'}`))
    }
    w.postMessage(req, transfer)
  }).finally(() => { busy = false })
}

export type Line = { start: number; end: number; text: string; words: { t: number; d: number }[] }

/** Kelimeleri okunabilir satırlara böler: cümle sonunda, duraklamada veya satır dolunca. */
export function toLines(words: Word[], max: number): Line[] {
  const out: Line[] = []
  let cur: Word[] = []
  const flush = () => {
    if (!cur.length) return
    const start = cur[0].start
    out.push({ start, end: Math.max(cur.at(-1)!.end, start + 0.4), text: cur.map((w) => w.text).join(' '), words: cur.map((w) => ({ t: w.start - start, d: w.end - w.start })) })
    cur = []
  }
  for (const w of words) {
    const last = cur.at(-1)
    if (last && (w.start - last.end > 0.6 || cur.length >= max || cur.reduce((n, x) => n + x.text.length + 1, w.text.length) > max * 7)) flush()
    cur.push(w)
    if (/[.!?…]$/.test(w.text)) flush()
  }
  flush()
  // Satırlar üst üste binmesin, aradaki kısa boşluklar kapansın.
  out.forEach((l, i) => {
    const next = out[i + 1]
    if (next && (l.end > next.start || next.start - l.end < 0.35)) l.end = next.start
  })
  return out
}
