import { useEffect, useRef, useState } from 'react'
import { COLLAGES, drawCollage, type Collage } from '../engine/collage'
import { ASPECT_SIZE, type Aspect } from '../model'
import { openImage, useStore } from '../store'
import { Choice, FileButton, Slider, Swatches } from './controls'

export function CollageDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [photos, setPhotos] = useState<ImageBitmap[]>([])
  const [layout, setLayout] = useState('dort')
  const [aspect, setAspect] = useState<Aspect>('4:5')
  const [look, setLook] = useState<Omit<Collage, 'cells'>>({ gap: 0.02, round: 0, color: '#ffffff' })
  const [moving, setMoving] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const { cells } = COLLAGES.find((c) => c.id === layout)!
  const [W, H] = ASPECT_SIZE[aspect]
  useEffect(() => ref.current?.showModal(), [])
  useEffect(() => { drawCollage(canvas.current!.getContext('2d')!, photos, { ...look, cells }) }, [photos, layout, aspect, look])

  const add = async (files: File[]) => {
    const list = await Promise.allSettled(files.map((f) => createImageBitmap(f, { imageOrientation: 'from-image' })))
    const ok = list.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : []))
    if (ok.length < files.length) useStore.setState({ error: 'Bazı fotoğraflar açılamadı.' })
    const next = [...photos, ...ok].slice(0, 9)
    setPhotos(next)
    // Fotoğraf sayısına uyan ilk düzen seçilir.
    const fit = COLLAGES.find((c) => c.cells.length >= next.length) ?? COLLAGES.at(-1)!
    if (cells.length < next.length || !photos.length) setLayout(fit.id)
  }
  const swap = (i: number) => {
    const at = i % photos.length
    if (moving === null) return setMoving(at)
    setPhotos(photos.map((p, k) => (k === at ? photos[moving] : k === moving ? photos[at] : p)))
    setMoving(null)
  }
  const done = async () => {
    setBusy(true)
    const c = document.createElement('canvas')
    ;[c.width, c.height] = [W * 2, H * 2]
    drawCollage(c.getContext('2d')!, photos, { ...look, cells })
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.95))
    ref.current?.close()
    if (blob) await openImage(blob, 'Kolaj')
  }
  return (
    <dialog ref={ref} className="collage" onClose={onClose}>
      <div className="collage-view" style={{ aspectRatio: `${W} / ${H}` }}>
        <canvas ref={canvas} width={W} height={H} role="img" aria-label="Kolaj önizlemesi" />
        {photos.length ? cells.map((c, i) => (
          <button key={i} aria-pressed={moving === i % photos.length} aria-label={`${i + 1}. fotoğrafın yerini değiştir`} onClick={() => swap(i)} style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` }} />
        )) : <p>2 ile 9 arası fotoğraf seç</p>}
      </div>
      <div className="stack">
        <h2>Kolaj</h2>
        <div className="tiles four" role="group" aria-label="Düzen">
          {COLLAGES.map((c) => (
            <button key={c.id} aria-pressed={layout === c.id} aria-label={c.name} title={c.name} onClick={() => setLayout(c.id)}>
              <svg viewBox="0 0 40 40">{c.cells.map((r, i) => <rect key={i} x={r.x * 38 + 2} y={r.y * 38 + 2} width={r.w * 38 - 2} height={r.h * 38 - 2} />)}</svg>
            </button>
          ))}
        </div>
        <Choice label="Kare oranı" value={aspect} onChange={setAspect} options={(Object.keys(ASPECT_SIZE) as Aspect[]).map((a) => ({ value: a, label: a }))} />
        <Slider label="Boşluk" value={Math.round(look.gap * 100)} min={0} max={10} reset={2} onChange={(v) => setLook({ ...look, gap: v / 100 })} />
        <Slider label="Köşe yuvarlaklığı" value={Math.round(look.round * 100)} min={0} max={100} format={(v) => `%${v}`} onChange={(v) => setLook({ ...look, round: v / 100 })} />
        <Swatches label="Zemin rengi" value={look.color} onPick={(color) => setLook({ ...look, color })} onDrag={(color) => setLook({ ...look, color })} />
        {photos.length > 1 && <p className="hint">{moving === null ? 'Yer değiştirmek için iki fotoğrafa sırayla dokun.' : 'Şimdi yerine geçeceği fotoğrafa dokun.'}</p>}
        <div className="row end">
          <button className="btn" onClick={() => ref.current?.close()}>Vazgeç</button>
          <FileButton accept="image/*" multiple className={photos.length ? 'btn' : 'btn primary'} onFiles={(f) => void add(f)}>Fotoğraf ekle</FileButton>
          {photos.length > 0 && <button className="btn primary" disabled={busy} onClick={() => void done()}>Kolajı aç</button>}
        </div>
      </div>
    </dialog>
  )
}
