import { clamp, type Geometry, type Rect } from '../model'
import { editPhoto } from '../store'
import { drag } from './hooks'
import { useCropAspect } from './cropAspect'

const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const
const MIN = 0.05

/** Tutamacı kaydırınca oluşan kırpma. `aspect`, piksel olarak en/boy oranı; null ise serbest. */
export function resizeCrop(c: Rect, handle: string, dx: number, dy: number, aspect: number | null, W: number, H: number): Rect {
  let x0 = c.x, y0 = c.y, x1 = c.x + c.w, y1 = c.y + c.h
  if (handle.includes('w')) x0 = clamp(x0 + dx, 0, x1 - MIN)
  if (handle.includes('e')) x1 = clamp(x1 + dx, x0 + MIN, 1)
  if (handle.includes('n')) y0 = clamp(y0 + dy, 0, y1 - MIN)
  if (handle.includes('s')) y1 = clamp(y1 + dy, y0 + MIN, 1)
  if (aspect === null) return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }

  const k = (aspect * H) / W // normalize edilmiş en / boy
  const anchorX = handle.includes('w') ? 1 : handle.includes('e') ? 0 : 0.5
  const anchorY = handle.includes('n') ? 1 : handle.includes('s') ? 0 : 0.5
  const ax = c.x + c.w * anchorX
  const ay = c.y + c.h * anchorY
  let w = handle === 'n' || handle === 's' ? (y1 - y0) * k : x1 - x0
  const roomX = anchorX === 0.5 ? 2 * Math.min(ax, 1 - ax) : anchorX ? ax : 1 - ax
  const roomY = anchorY === 0.5 ? 2 * Math.min(ay, 1 - ay) : anchorY ? ay : 1 - ay
  w = Math.min(w, roomX, roomY * k)
  const h = w / k
  return { x: ax - w * anchorX, y: ay - h * anchorY, w, h }
}

export function CropOverlay({ geometry, width, height }: { geometry: Geometry; width: number; height: number }) {
  const { crop: c } = geometry
  const aspect = useCropAspect((s) => s.aspect)
  const set = (crop: Rect) => editPhoto('crop', (p) => { p.geometry.crop = crop })
  const at = { left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` }
  return (
    <div className="crop">
      <div className="crop-shade"><div style={at} /></div>
      <div
        className="crop-rect" style={at}
        onPointerDown={(e) => drag(e, (dx, dy) =>
          set({ ...c, x: clamp(c.x + dx / width, 0, 1 - c.w), y: clamp(c.y + dy / height, 0, 1 - c.h) }))}
      >
        {HANDLES.map((h) => (
          <span
            key={h} className={`handle ${h}`}
            onPointerDown={(e) => {
              e.stopPropagation()
              drag(e, (dx, dy) => set(resizeCrop(c, h, dx / width, dy / height, aspect, width, height)))
            }}
          />
        ))}
      </div>
    </div>
  )
}
