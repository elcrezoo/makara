import { AutoModel, AutoProcessor, RawImage, env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'

/** Yapay zekâ modelleri arayüzü dondurmasın diye ayrı iş parçacığında çalışır. Model bir kez indirilir, sonra cihazdan okunur. */
export type Request =
  | { kind: 'speech'; audio: Float32Array; model: string; language: string | null }
  | { kind: 'cutout'; image: ImageBitmap }
export type Word = { text: string; start: number; end: number }
export type Reply = { progress: number; label: string } | { words: Word[] } | { image: Blob } | { error: string }

env.allowLocalModels = false
env.backends.onnx.wasm!.wasmPaths = new URL('ort/', self.location.origin + self.location.pathname.replace(/assets\/[^/]*$/, '')).href
env.backends.onnx.wasm!.numThreads = Math.min(8, Math.max(1, navigator.hardwareConcurrency - 1))

const send = (r: Reply) => postMessage(r)
const sizes = new Map<string, [number, number]>()
const progress_callback = (e: { status: string; file?: string; loaded?: number; total?: number }) => {
  if (e.status !== 'progress' || !e.file || !e.total) return
  sizes.set(e.file, [e.loaded!, e.total])
  const all = [...sizes.values()]
  const total = all.reduce((a, b) => a + b[1], 0)
  if (total > 2e6) send({ progress: all.reduce((a, b) => a + b[0], 0) / total, label: 'Model indiriliyor (yalnızca ilk sefer)' })
}

const CHUNK = 28
const RATE = 16000

/** Sesi, en sessiz yerlerinden en çok 28 saniyelik parçalara böler ki kelimeler ortadan kesilmesin. */
function pieces(a: Float32Array): [number, number][] {
  const out: [number, number][] = []
  let from = 0
  while (a.length - from > CHUNK * RATE) {
    let cut = from + CHUNK * RATE
    let quiet = Infinity
    for (let x = from + (CHUNK - 8) * RATE; x < from + CHUNK * RATE; x += RATE / 10) {
      let s = 0
      for (let i = x; i < x + RATE / 5 && i < a.length; i++) s += a[i] * a[i]
      if (s < quiet) { quiet = s; cut = x + RATE / 10 }
    }
    out.push([from, cut])
    from = cut
  }
  if (a.length - from > RATE / 4) out.push([from, a.length])
  return out
}

let speech: { model: string; pipe: AutomaticSpeechRecognitionPipeline } | null = null
async function transcribe({ audio, model, language }: Extract<Request, { kind: 'speech' }>) {
  if (speech?.model !== model) {
    sizes.clear()
    speech = { model, pipe: await pipeline('automatic-speech-recognition', model, { dtype: 'q8', device: 'wasm', progress_callback: progress_callback as never }) }
  }
  const words: Word[] = []
  const parts = pieces(audio)
  for (const [i, [from, to]] of parts.entries()) {
    send({ progress: i / parts.length, label: 'Konuşma yazıya dökülüyor' })
    const part = audio.subarray(from, to)
    let loud = 0
    for (let k = 0; k < part.length; k++) loud += part[k] * part[k]
    // Sessizlikte model olmayan sözler uydurabiliyor.
    if (Math.sqrt(loud / part.length) < 0.002) continue
    const r = await speech.pipe(part, { return_timestamps: 'word', ...(language ? { language } : {}), task: 'transcribe' } as never) as unknown as { chunks: { text: string; timestamp: [number, number | null] }[] }
    const base = from / RATE
    for (const c of r.chunks ?? []) {
      const text = c.text.trim()
      const start = base + c.timestamp[0]
      // Parçanın son kelimesi bazen sessizliğin sonuna kadar uzuyor.
      if (text) words.push({ text, start, end: Math.min(base + (c.timestamp[1] ?? c.timestamp[0] + 0.3), start + 1.5, to / RATE) })
    }
  }
  send({ words })
}

type Cutter = { model: (x: unknown) => Promise<Record<string, { dims: number[]; data: Float32Array }>>; processor: (i: RawImage) => Promise<{ pixel_values: unknown }> }
let cutter: Cutter | null = null
async function cutout({ image }: Extract<Request, { kind: 'cutout' }>) {
  const id = 'onnx-community/ormbg-ONNX'
  if (!cutter) {
    sizes.clear()
    const model = await AutoModel.from_pretrained(id, { dtype: 'q8', device: 'wasm', progress_callback: progress_callback as never })
    cutter = { model: model as never, processor: (await AutoProcessor.from_pretrained(id, {})) as never }
  }
  send({ progress: 0.5, label: 'Arka plan ayrılıyor' })
  const c = new OffscreenCanvas(image.width, image.height)
  const ctx = c.getContext('2d')!
  ctx.drawImage(image, 0, 0)
  const rgba = ctx.getImageData(0, 0, c.width, c.height)
  const { pixel_values } = await cutter.processor(new RawImage(rgba.data, c.width, c.height, 4).rgb())
  const alpha = Object.values(await cutter.model({ input: pixel_values, input_image: pixel_values, pixel_values }))[0]
  const [h, w] = alpha.dims.slice(-2)
  let lo = Infinity, hi = -Infinity
  for (const v of alpha.data) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
  const mask = new OffscreenCanvas(w, h)
  const px = new ImageData(w, h)
  for (let i = 0; i < w * h; i++) px.data[i * 4 + 3] = ((alpha.data[i] - lo) / (hi - lo || 1)) * 255
  mask.getContext('2d')!.putImageData(px, 0, 0)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(mask, 0, 0, c.width, c.height)
  send({ image: await c.convertToBlob({ type: 'image/png' }) })
}

self.onmessage = async (e: MessageEvent<Request>) => {
  try {
    if (e.data.kind === 'speech') await transcribe(e.data)
    else await cutout(e.data)
  } catch (err) {
    const text = err instanceof Error ? err.message : String(err)
    send({ error: /fetch|network/i.test(text) ? 'Model indirilemedi. İnternet bağlantını denetleyip yeniden dene.' : text })
  }
}
