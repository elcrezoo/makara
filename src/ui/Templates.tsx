import { useEffect, useMemo, useRef, useState } from 'react'
import { drawFrame, drawTexts, withEffects } from '../engine/compose'
import { drawBorder } from '../engine/frames'
import { renderer } from '../engine/renderer'
import { ASPECT_SIZE, type VideoDoc } from '../model'
import { startPhotoTemplate, startTemplate } from '../store'
import { PHOTO_TEMPLATES, VIDEO_TEMPLATES, buildPhoto, buildTemplate, frameOfSamples, type PhotoTemplate, type Template } from '../templates'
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

/** Fotoğraf şablonunun duran örneği. */
function Still({ t, image, words, height }: { t: PhotoTemplate; image?: HTMLImageElement; words?: string[]; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [aw, ah] = ASPECT_SIZE[t.aspect]
  const [W, H] = [Math.round(((height * aw) / ah) * 1.5), Math.round(height * 1.5)]
  const doc = useMemo(() => image && buildPhoto(t, { id: '', width: image.naturalWidth, height: image.naturalHeight }, words), [t, image, words])
  const fonts = useFonts(doc?.texts ?? [])
  useEffect(() => {
    if (!doc || !image) return
    const ctx = ref.current!.getContext('2d')!
    ctx.drawImage(withEffects(renderer().render(image, image.naturalWidth, image.naturalHeight, W, H, doc.geometry, doc.look), doc.effects), 0, 0)
    drawBorder(ctx, doc.frame)
    drawTexts(ctx, doc.texts)
  }, [doc, fonts])
  return <canvas ref={ref} width={W} height={H} />
}

const shotFor = (images: HTMLImageElement[], i: number) => images[[2, 0, 0, 1, 0, 2, 2, 0][i] ?? 0]

export function PhotoTemplates() {
  const [images, setImages] = useState<HTMLImageElement[]>([])
  const [open, setOpen] = useState<number | null>(null)
  useEffect(() => void samples().then(setImages, () => {}), [])
  return (
    <section className="templates" aria-label="Fotoğraf şablonları">
      <h3>Fotoğraf ve tasarım</h3>
      <ul>
        {PHOTO_TEMPLATES.map((t, i) => (
          <li key={t.id} style={{ width: Math.max(112, (188 * ASPECT_SIZE[t.aspect][0]) / ASPECT_SIZE[t.aspect][1]) }}>
            <button onClick={() => setOpen(i)} aria-label={`${t.name} şablonu`}><Still t={t} image={shotFor(images, i)} height={188} /><b>{t.name}</b><span>{t.about}</span></button>
          </li>
        ))}
      </ul>
      {open !== null && <PhotoDialog t={PHOTO_TEMPLATES[open]} image={shotFor(images, open)} onClose={() => setOpen(null)} />}
    </section>
  )
}

function PhotoDialog({ t, image, onClose }: { t: PhotoTemplate; image?: HTMLImageElement; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [words, setWords] = useState(t.texts.map((x) => x[0]))
  useEffect(() => ref.current?.showModal(), [])
  return (
    <dialog ref={ref} className="template" onClose={onClose}>
      <div className="template-view"><Still t={t} image={image} words={words} height={t.aspect === '16:9' ? 214 : 380} /></div>
      <div className="stack">
        <h2>{t.name}</h2>
        <p>{t.about}. {t.aspect} ölçüsünde. Fotoğrafı seçtikten sonra her şeyi değiştirebilirsin.</p>
        <Words words={words} onChange={setWords} />
        <div className="row end">
          <button className="btn" onClick={() => ref.current?.close()}>Vazgeç</button>
          <FileButton accept="image/*" className="btn primary" onFiles={([f]) => { ref.current?.close(); void startPhotoTemplate(t, f, words) }}>Fotoğrafı seç</FileButton>
        </div>
      </div>
    </dialog>
  )
}

const Words = ({ words, onChange }: { words: string[]; onChange: (w: string[]) => void }) => words.map((w, i) => (
  <label key={i} className="field"><span>{i + 1}. yazı</span><textarea rows={1} value={w} onChange={(e) => onChange(words.map((x, k) => (k === i ? e.target.value : x)))} /></label>
))

export function Templates() {
  const [images, setImages] = useState<HTMLImageElement[]>([])
  const [open, setOpen] = useState<Template | null>(null)
  const [docs] = useState(() => VIDEO_TEMPLATES.map((t, i) => buildTemplate(t, sourcesFrom(i))))
  useEffect(() => void samples().then(setImages, () => {}), [])
  return (
    <section className="templates" aria-label="Şablonlar">
      <h3>Video şablonları</h3>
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
  const change = (next: string[]) => {
    setWords(next)
    setDoc(buildTemplate(t, from, next))
  }
  return (
    <dialog ref={ref} className="template" onClose={onClose}>
      <button className="template-view" aria-label="Önizlemeyi oynat"><Shot doc={doc} images={images} height={420} /></button>
      <div className="stack">
        <h2>{t.name}</h2>
        <p>{t.about}. {t.aspect}, {videoLength(doc).toLocaleString('tr', { maximumFractionDigits: 0 })} saniye. En iyi {t.slots.length} fotoğraf veya videoyla durur; azı da çoğu da olur. Müziğini de birlikte seçebilirsin.</p>
        <Words words={words} onChange={change} />
        <div className="row end">
          <button className="btn" onClick={() => ref.current?.close()}>Vazgeç</button>
          <FileButton accept="video/*,image/*,audio/*" multiple className="btn primary" onFiles={(f) => { ref.current?.close(); void startTemplate(t, f, words) }}>Dosyaları seç</FileButton>
        </div>
      </div>
    </dialog>
  )
}
