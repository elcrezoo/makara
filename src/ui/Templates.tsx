import { useEffect, useRef, useState } from 'react'
import { drawFrame } from '../engine/compose'
import { renderer } from '../engine/renderer'
import { ASPECT_SIZE, type VideoDoc } from '../model'
import { startTemplate } from '../store'
import { VIDEO_TEMPLATES, buildTemplate, frameOfSamples, type Template } from '../templates'
import { videoLength } from '../timeline'
import { FileButton } from './controls'
import { useFonts } from './hooks'
import { Preview } from './Preview'

const SHOTS = ['kahve', 'kedi', 'roket']
const SOURCES = SHOTS.map((_, i) => ({ id: String(i), kind: 'image' as const, duration: 4 }))
/** Yan yana duran şablonlar aynı fotoğrafla başlamasın. */
const sourcesFrom = (i: number) => SOURCES.map((_, k) => SOURCES[(i + k) % SOURCES.length])
let pending: Promise<HTMLImageElement[]> | null = null
const samples = () => (pending ??= Promise.all(SHOTS.map(async (n) => {
  const img = new Image()
  img.src = `./ornek/${n}.jpg`
  await img.decode()
  return img
})))

function Shot({ doc, images, height }: { doc: VideoDoc; images: HTMLImageElement[]; height: number }) {
  const fonts = useFonts(doc.texts)
  const [w, h] = ASPECT_SIZE[doc.aspect]
  const size: [number, number] = [Math.round(((height * w) / h) * 1.5), Math.round(height * 1.5)]
  const at = frameOfSamples(images)
  const len = videoLength(doc)
  return <Preview size={size} still={len * 0.16} seconds={len} deps={[doc, images, fonts]} draw={(ctx, t) => images.length && drawFrame(ctx, renderer(), doc, Math.min(t, len - 0.02), at)} />
}

export function Templates() {
  const [images, setImages] = useState<HTMLImageElement[]>([])
  const [open, setOpen] = useState<Template | null>(null)
  const [docs] = useState(() => VIDEO_TEMPLATES.map((t, i) => buildTemplate(t, sourcesFrom(i))))
  useEffect(() => void samples().then(setImages, () => {}), [])
  return (
    <section className="templates" aria-label="Şablonlar">
      <h3>Şablonla başla</h3>
      <ul>
        {VIDEO_TEMPLATES.map((t, i) => (
          <li key={t.id} style={{ width: Math.max(112, (188 * ASPECT_SIZE[t.aspect][0]) / ASPECT_SIZE[t.aspect][1]) }}>
            <button onClick={() => setOpen(t)} aria-label={`${t.name} şablonu`}>
              <Shot doc={docs[i]} images={images} height={188} />
              <b>{t.name}</b>
              <span>{t.about}</span>
            </button>
          </li>
        ))}
      </ul>
      {open && <TemplateDialog t={open} images={images} onClose={() => setOpen(null)} />}
    </section>
  )
}

function TemplateDialog({ t, images, onClose }: { t: Template; images: HTMLImageElement[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const from = sourcesFrom(VIDEO_TEMPLATES.indexOf(t))
  const [words, setWords] = useState(t.texts.map((x) => x[0]))
  const [doc, setDoc] = useState(() => buildTemplate(t, from))
  useEffect(() => ref.current?.showModal(), [])
  const change = (i: number, value: string) => {
    const next = words.map((w, k) => (k === i ? value : w))
    setWords(next)
    setDoc(buildTemplate(t, from, next))
  }
  return (
    <dialog ref={ref} className="template" onClose={onClose}>
      <button className="template-view" aria-label="Önizlemeyi oynat"><Shot doc={doc} images={images} height={420} /></button>
      <div className="stack">
        <h2>{t.name}</h2>
        <p>{t.about}. {t.aspect}, {videoLength(doc).toLocaleString('tr', { maximumFractionDigits: 0 })} saniye. En iyi {t.slots.length} fotoğraf veya videoyla durur; azı da çoğu da olur. Müziğini de birlikte seçebilirsin.</p>
        {words.map((w, i) => <label key={i} className="field"><span>{i + 1}. yazı</span><input type="text" value={w} onChange={(e) => change(i, e.target.value)} /></label>)}
        <div className="row end">
          <button className="btn" onClick={() => ref.current?.close()}>Vazgeç</button>
          <FileButton accept="video/*,image/*,audio/*" multiple className="btn primary" onFiles={(f) => { ref.current?.close(); void startTemplate(t, f, words) }}>Dosyaları seç</FileButton>
        </div>
      </div>
    </dialog>
  )
}
