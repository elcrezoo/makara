import { overlaySize } from '../engine/geometry'
import { clamp, type Overlay } from '../model'
import { setKeyed, valueAt } from '../keys'
import { editOverlay, useStore } from '../store'
import { drag } from './hooks'

/** Üst katmanların tuvaldeki seçme, taşıma ve boyutlandırma kutuları. */
export function LayerOverlay({ layers, time, width, height }: { layers: Overlay[]; time?: number; width: number; height: number }) {
  const itemId = useStore((s) => s.itemId)
  const textId = useStore((s) => s.textId)
  const media = useStore((s) => s.media)
  const scenes = useStore((s) => s.doc.video?.scenes)
  return layers.map((raw) => {
    const at = time === undefined ? 0 : time - raw.start
    const o = valueAt(raw, at)
    const m = media[o.mediaId]
    if (!m) return null
    const [w, h] = overlaySize(o, m.width, m.height, width, height)
    const on = o.id === itemId && !textId
    const select = () => useStore.setState((s) => ({ itemId: o.id, textId: null, tab: scenes?.[o.mediaId] && s.itemId !== o.id ? 'scene' : s.tab }))
    return (
      <div
        key={o.id} className="text-box" data-on={on} role="button" tabIndex={0} aria-label={`Katman: ${m.name}`}
        style={{ left: o.x * width - w / 2, top: o.y * height - h / 2, width: w, height: h, rotate: `${o.rotation}deg` }}
        onFocus={select}
        onPointerDown={(e) => {
          e.stopPropagation()
          select()
          drag(e, (dx, dy) => editOverlay(`move-${o.id}`, o.id, (x) => {
            const snap = (v: number) => (Math.abs(v - 0.5) < 0.012 ? 0.5 : clamp(v, -0.5, 1.5))
            setKeyed(x, at, { x: snap(o.x + dx / width), y: snap(o.y + dy / height) })
          }))
        }}
      >
        {on && (
          <span
            className="text-size" title="Boyutlandır"
            onPointerDown={(e) => {
              e.stopPropagation()
              const box = (e.currentTarget.closest('.frame') as HTMLElement).getBoundingClientRect()
              const cx = box.left + o.x * width
              const cy = box.top + o.y * height
              const { clientX, clientY } = e
              const from = Math.hypot(clientX - cx, clientY - cy)
              drag(e, (dx, dy) => editOverlay(`size-${o.id}`, o.id, (x) => {
                setKeyed(x, at, { scale: clamp((o.scale * Math.hypot(clientX + dx - cx, clientY + dy - cy)) / from, 0.02, 5) })
              }))
            }}
          />
        )}
      </div>
    )
  })
}
