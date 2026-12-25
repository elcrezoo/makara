import { resizeCrop } from '../engine/geometry'
import { clamp, type Geometry, type Rect } from '../model'
import { editPhoto } from '../store'
import { drag } from './hooks'
import { useCropAspect } from './cropAspect'

const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const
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
