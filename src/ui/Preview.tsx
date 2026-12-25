import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'

type Ctx = CanvasRenderingContext2D
export const THUMB: [number, number] = [160, 120]

/** Küçük canlı örnek. Üzerine gelince veya klavyeyle seçilince oynar. `still`: durunca gösterilen an. */
export function Preview({ draw, still, seconds, deps, size = THUMB }: { draw: (ctx: Ctx, t: number) => void; still: number; seconds: number; deps: unknown[]; size?: [number, number] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    const paint = (t: number) => {
      ctx.clearRect(0, 0, ...size)
      draw(ctx, t)
    }
    if (!on) return paint(still)
    const from = performance.now()
    let raf = 0
    const tick = (now: number) => {
      paint(((now - from) / 1000) % seconds)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [on, ...deps])
  useEffect(() => {
    const host = ref.current!.closest('button')
    if (!host) return
    const start = () => setOn(true)
    const stop = () => setOn(false)
    const pairs = [['pointerenter', start], ['pointerleave', stop], ['focus', start], ['blur', stop]] as const
    for (const [k, f] of pairs) host.addEventListener(k, f)
    return () => { for (const [k, f] of pairs) host.removeEventListener(k, f) }
  }, [])
  return <canvas ref={ref} width={size[0]} height={size[1]} />
}

function sample(i: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  ;[c.width, c.height] = THUMB
  const x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 0, 0, 120)
  for (const [at, color] of (i ? [[0, '#15324f'], [0.6, '#2f7f8f'], [1, '#d7e6c5']] : [[0, '#f7c873'], [0.55, '#e2673f'], [1, '#5a1f35']]) as [number, string][]) g.addColorStop(at, color)
  x.fillStyle = g
  x.fillRect(0, 0, 160, 120)
  x.fillStyle = i ? '#f3efe0' : '#fff3d6'
  x.beginPath()
  x.arc(i ? 112 : 52, i ? 40 : 58, 17, 0, 7)
  x.fill()
  x.fillStyle = i ? '#0d2233' : '#33101f'
  x.beginPath()
  x.moveTo(0, 120)
  for (let k = 0; k <= 8; k++) x.lineTo(k * 20, 92 - ((k * 37 + i * 23) % 31))
  x.lineTo(160, 120)
  x.fill()
  return c
}
const SAMPLES = [sample(0), sample(1)]

/** Kullanıcının kendi karelerinden küçük resimler; yoksa hazır örnekler. */
export function useThumbs(ids: (string | undefined)[]): HTMLCanvasElement[] {
  const media = useStore((s) => s.media)
  const urls = ids.map((id) => {
    const strip = (id && media[id]?.strip) || []
    return strip[Math.floor(strip.length / 2)] ?? ''
  })
  const [list, setList] = useState(SAMPLES)
  useEffect(() => {
    let live = true
    void Promise.all(urls.map(async (url, i) => {
      if (!url) return SAMPLES[i % 2]
      const img = new Image()
      img.src = url
      await img.decode()
      const c = document.createElement('canvas')
      const [w, h] = ([c.width, c.height] = THUMB)
      const s = Math.max(w / img.width, h / img.height)
      c.getContext('2d')!.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s)
      return c
    })).then((r) => live && setList(r), () => {})
    return () => { live = false }
  }, [urls.join('|')])
  return list
}
