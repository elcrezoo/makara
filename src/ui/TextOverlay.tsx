import { useMemo } from 'react'
import { textBounds } from '../engine/text'
import { clamp, type TextLayer } from '../model'
import { setKeyed, valueAt } from '../keys'
import { editText, useStore } from '../store'
import { drag } from './hooks'

const measure = document.createElement('canvas').getContext('2d')!

/** Tuvaldeki yazıların seçme, taşıma ve boyutlandırma kutuları. */
export function TextOverlay({ texts, width, height, fonts, time }: { texts: TextLayer[]; width: number; height: number; fonts: number; time?: number }) {
  const textId = useStore((s) => s.textId)
  const boxes = useMemo(() => texts.map((raw) => {
    const at = time === undefined ? 0 : time - raw.start
    const t = valueAt(raw, at)
    return { t, at, b: textBounds(measure, width, height, t) }
  }), [texts, width, height, fonts, time])
  const select = (id: string) => useStore.setState((s) => ({ textId: id, tab: s.textId === id ? s.tab : 'main' }))
  return (
    <>
      {boxes.map(({ t, b, at }) => (
        <div
          key={t.id} className="text-box" data-on={t.id === textId} role="button" tabIndex={0} aria-label={`Yazı: ${t.text}`}
          style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, rotate: `${t.rotation}deg` }}
          onFocus={() => select(t.id)}
          onKeyDown={(e) => {
            const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
            if (!d) return
            e.preventDefault()
            e.stopPropagation()
            editText(`nudge-${t.id}`, t.id, (x) => setKeyed(x, at, { x: clamp(t.x + d[0] * 0.01, 0, 1), y: clamp(t.y + d[1] * 0.01, 0, 1) }))
          }}
          onPointerDown={(e) => {
            e.stopPropagation()
            select(t.id)
            drag(e, (dx, dy) => editText(`move-${t.id}`, t.id, (x) => {
              const snap = (v: number) => (Math.abs(v - 0.5) < 0.012 ? 0.5 : clamp(v, 0, 1))
              setKeyed(x, at, { x: snap(t.x + dx / width), y: snap(t.y + dy / height) })
            }))
          }}
        >
          {t.id === textId && (
            <span
              className="text-size" title="Boyutlandır"
              onPointerDown={(e) => {
                e.stopPropagation()
                const half = Math.hypot(b.w * width, b.h * height) / 2
                drag(e, (dx, dy) => editText(`size-${t.id}`, t.id, (x) => {
                  setKeyed(x, at, { size: clamp(t.size * (1 + (dx * b.w * width + dy * b.h * height) / (2 * half * half)), 0.02, 0.5) })
                }))
              }}
            />
          )}
        </div>
      ))}
    </>
  )
}

