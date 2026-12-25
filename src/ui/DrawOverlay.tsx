import { create } from 'zustand'
import { clamp, type Stroke } from '../model'
import { editPhoto } from '../store'

/** Çizim kalemi. `size`, kısa kenarın binde biri. */
export const useBrush = create<Pick<Stroke, 'kind' | 'color' | 'size'>>(() => ({ kind: 'pen', color: '#d6281f', size: 14 }))

let last = 0

/** Fotoğrafın üstünde basılı tutup çizme alanı. */
export function DrawOverlay({ width, height }: { width: number; height: number }) {
  const { size, kind } = useBrush()
  const d = Math.max(4, (size / 1000) * Math.min(width, height))
  const cursor = `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${d + 4}" height="${d + 4}"><circle cx="${d / 2 + 2}" cy="${d / 2 + 2}" r="${d / 2}" fill="none" stroke="#000" stroke-width="3"/><circle cx="${d / 2 + 2}" cy="${d / 2 + 2}" r="${d / 2}" fill="none" stroke="#fff"/></svg>`)}') ${d / 2 + 2} ${d / 2 + 2}, crosshair`
  return (
    <div
      className="draw-area" style={{ cursor: d < 120 ? cursor : 'crosshair' }} role="application" aria-label={kind === 'pixel' ? 'Gizleme alanı' : 'Çizim alanı'}
      onPointerDown={(e) => {
        if (e.button) return
        e.stopPropagation()
        const el = e.currentTarget
        const key = `stroke-${++last}`
        el.setPointerCapture(e.pointerId)
        const at = (p: PointerEvent): [number, number] => {
          const r = el.getBoundingClientRect()
          return [clamp((p.clientX - r.left) / r.width, 0, 1), clamp((p.clientY - r.top) / r.height, 0, 1)]
        }
        const brush = useBrush.getState()
        let prev = at(e.nativeEvent)
        editPhoto(key, (p) => { p.strokes.push({ kind: brush.kind, color: brush.color, size: brush.size / 1000, points: [prev] }) })
        const move = (p: PointerEvent) => {
          const next = at(p)
          if (Math.hypot((next[0] - prev[0]) * width, (next[1] - prev[1]) * height) < 2) return
          prev = next
          editPhoto(key, (x) => { x.strokes.at(-1)!.points.push(next) })
        }
        const stop = () => {
          el.removeEventListener('pointermove', move)
          el.removeEventListener('lostpointercapture', stop)
        }
        el.addEventListener('pointermove', move)
        el.addEventListener('lostpointercapture', stop)
      }}
    />
  )
}
