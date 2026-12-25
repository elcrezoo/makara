import { useEffect, useState, type RefObject } from 'react'
import { loadFonts } from '../engine/text'
import type { TextLayer } from '../model'

export function useSize(ref: RefObject<HTMLElement | null>): [number, number] {
  const [size, setSize] = useState<[number, number]>([0, 0])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize([e.contentRect.width, e.contentRect.height]))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return size
}

/** Yazı tipleri yüklendikçe artan sayı; tuvalin yeniden çizilmesini tetikler. */
export function useFonts(texts: TextLayer[]): number {
  const [n, setN] = useState(0)
  const key = texts.map((t) => t.font + t.text).join('|')
  useEffect(() => {
    let live = true
    void loadFonts(texts).then(() => live && setN((x) => x + 1))
    return () => { live = false }
  }, [key])
  return n
}

/** Basılı tutup sürükleme. Başlangıçtan bu yana kayılan piksel verilir. */
export function drag(e: React.PointerEvent, move: (dx: number, dy: number) => void, end?: (moved: boolean) => void) {
  const { clientX: x, clientY: y, pointerId } = e
  let moved = false
  const onMove = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    if (!moved && Math.hypot(ev.clientX - x, ev.clientY - y) < 3) return
    moved = true
    move(ev.clientX - x, ev.clientY - y)
  }
  const onUp = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    removeEventListener('pointermove', onMove)
    removeEventListener('pointerup', onUp)
    removeEventListener('pointercancel', onUp)
    end?.(moved)
  }
  addEventListener('pointermove', onMove)
  addEventListener('pointerup', onUp)
  addEventListener('pointercancel', onUp)
}
