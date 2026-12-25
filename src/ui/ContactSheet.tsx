import { useEffect, useRef, useState } from 'react'
import { FILTERS } from '../engine/looks'
import type { Media } from '../engine/media'
import { renderer } from '../engine/renderer'
import { NO_ADJUST, newGeometry, type Look } from '../model'
import { Slider } from './controls'

/** Filtreler, kullanıcının kendi karesi üzerinde bir kontakt baskı gibi gösterilir. */
export function ContactSheet({ media, look, onChange }: { media: Media; look: Look; onChange: (key: string | null, fn: (l: Look) => void) => void }) {
  const [thumb, setThumb] = useState<ImageBitmap | null>(null)
  useEffect(() => {
    let live = true
    const make = async () => {
      let src: ImageBitmapSource = media.preview!
      if (media.kind === 'video') {
        const img = new Image()
        img.src = media.strip[Math.floor(media.strip.length / 2)]
        await img.decode()
        src = img
      }
      const w = 'naturalWidth' in src ? (src as HTMLImageElement).naturalWidth : (src as ImageBitmap).width
      const h = 'naturalHeight' in src ? (src as HTMLImageElement).naturalHeight : (src as ImageBitmap).height
      const side = Math.min(w, h)
      const b = await createImageBitmap(src, (w - side) / 2, (h - side) / 2, side, side, { resizeWidth: 168, resizeHeight: 168, resizeQuality: 'high' })
      if (live) setThumb(b)
    }
    make().catch(console.warn)
    return () => { live = false }
  }, [media])

  return (
    <>
      <div className="sheet" role="group" aria-label="Filtreler">
        {FILTERS.map((f) => (
          <button key={f.id} aria-pressed={look.filter === f.id} onClick={() => onChange(null, (l) => { l.filter = f.id; l.amount = 100 })}>
            <span className="shot">
              <Thumb bitmap={thumb} filter={f.id} />
              {look.filter === f.id && <Mark />}
            </span>
            <span>{f.name}</span>
          </button>
        ))}
      </div>
      {look.filter !== 'none' && (
        <Slider label="Filtre gücü" value={look.amount} min={0} max={100} reset={100} onChange={(v) => onChange('amount', (l) => { l.amount = v })} />
      )}
    </>
  )
}

function Thumb({ bitmap, filter }: { bitmap: ImageBitmap | null; filter: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!bitmap || !ref.current) return
    const look: Look = { filter, amount: 100, adjust: NO_ADJUST }
    ref.current.getContext('2d')!.drawImage(renderer().render(bitmap, 168, 168, 168, 168, newGeometry(), look), 0, 0)
  }, [bitmap, filter])
  return <canvas ref={ref} width={168} height={168} />
}

/** Seçilen kareyi yağlı kalemle daire içine alır. */
export const Mark = () => (
  <svg className="mark" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <path pathLength="1" d="M10 58C3 30 18 7 52 5s46 20 44 47-19 44-50 43S5 74 7 44c1-14 8-26 22-34" />
  </svg>
)
