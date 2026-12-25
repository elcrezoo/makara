import { useEffect, useRef, useState } from 'react'
import { drawTexts, withEffects } from '../engine/compose'
import { drawStrokes } from '../engine/draw'
import { drawBorder } from '../engine/frames'
import { croppedSize, orientedSize } from '../engine/geometry'
import type { Media } from '../engine/media'
import { renderer } from '../engine/renderer'
import { newLook, type PhotoDoc } from '../model'
import { useStore } from '../store'
import { CropOverlay } from './CropOverlay'
import { DrawOverlay } from './DrawOverlay'
import { TextOverlay } from './TextOverlay'
import { useFonts, useSize } from './hooks'

const PAD = 24
const PLAIN = newLook()

export function PhotoStage({ photo, media }: { photo: PhotoDoc; media: Media }) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [cw, ch] = useSize(wrap)
  const cropping = useStore((s) => s.lib === 'crop')
  const drawing = useStore((s) => s.lib === 'draw')
  const [compare, setCompare] = useState(false)
  const fonts = useFonts(photo.texts)

  const [w, h] = cropping
    ? orientedSize(media.width, media.height, photo.geometry.quarter)
    : croppedSize(media.width, media.height, photo.geometry)
  const s = Math.min((cw - PAD * 2) / w, (ch - PAD * 2) / h)
  const vw = Math.max(1, w * s)
  const vh = Math.max(1, h * s)

  useEffect(() => {
    const c = canvas.current
    if (!c || cw <= PAD * 2) return
    const dpr = Math.min(2, devicePixelRatio)
    c.width = Math.round(vw * dpr)
    c.height = Math.round(vh * dpr)
    const g = cropping ? { ...photo.geometry, crop: { x: 0, y: 0, w: 1, h: 1 } } : photo.geometry
    const ctx = c.getContext('2d')!
    const img = renderer().render(media.preview!, media.width, media.height, c.width, c.height, g, compare ? PLAIN : photo.look)
    ctx.drawImage(withEffects(img, cropping || compare ? [] : photo.effects), 0, 0)
    if (!cropping && !compare) {
      drawStrokes(ctx, photo.strokes)
      drawBorder(ctx, photo.frame)
      drawTexts(ctx, photo.texts)
    }
  }, [photo, media, cropping, compare, vw, vh, cw, fonts])

  return (
    <div className="stage" ref={wrap} onPointerDown={() => useStore.setState({ textId: null })}>
      <div className="frame" style={{ width: vw, height: vh }}>
        <canvas ref={canvas} aria-label="Fotoğraf önizlemesi" role="img" />
        {cropping
          ? <CropOverlay geometry={photo.geometry} width={vw} height={vh} />
          : drawing ? <DrawOverlay width={vw} height={vh} />
          : <TextOverlay texts={photo.texts} width={vw} height={vh} fonts={fonts} />}
      </div>
      {!cropping && (
        <button
          className="compare" onPointerDown={(e) => { e.stopPropagation(); setCompare(true) }}
          onPointerUp={() => setCompare(false)} onPointerLeave={() => setCompare(false)} onPointerCancel={() => setCompare(false)}
          onKeyDown={(e) => e.key === ' ' && setCompare(true)} onKeyUp={() => setCompare(false)}
        >Öncesini görmek için basılı tut</button>
      )}
    </div>
  )
}
