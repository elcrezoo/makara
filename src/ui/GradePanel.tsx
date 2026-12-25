import { useState } from 'react'
import { curveTable, parseCube } from '../engine/grade'
import { HUES, clamp, newGrade, type Grade, type Look, type Point, type Wheel } from '../model'
import { useStore } from '../store'
import { Choice, FileButton, Slider } from './controls'

type LookEdit = (key: string | null, fn: (l: Look) => void) => void
type GradeEdit = (key: string | null, fn: (g: Grade) => void) => void

/** Eğriler, renk tekerlekleri, renk bazında ayar ve LUT. */
export function GradePanel({ look, onChange }: { look: Look; onChange: LookEdit }) {
  const g = look.grade ?? newGrade()
  const edit: GradeEdit = (key, fn) => onChange(key, (l) => fn((l.grade ??= newGrade())))
  return (
    <>
      <details><summary>Eğriler</summary><Curves grade={g} edit={edit} /></details>
      <details><summary>Renk tekerlekleri</summary><Wheels grade={g} edit={edit} /></details>
      <details><summary>Renk renk ayar</summary><Hues grade={g} edit={edit} /></details>
      <details open={!!g.lut || undefined}><summary>LUT</summary><Lut grade={g} edit={edit} /></details>
    </>
  )
}

const CHANNELS = [{ value: 'rgb', label: 'Hepsi', color: 'var(--ink)' }, { value: 'r', label: 'Kırmızı', color: '#ff5a52' }, { value: 'g', label: 'Yeşil', color: '#3ecf6e' }, { value: 'b', label: 'Mavi', color: '#5a9bff' }] as const
const SIZE = 240

function Curves({ grade, edit }: { grade: Grade; edit: GradeEdit }) {
  const [ch, setCh] = useState<'rgb' | 'r' | 'g' | 'b'>('rgb')
  const points = grade.curves[ch]
  const line = [...curveTable(points)].map((y, i) => `${(i / 255) * SIZE},${(1 - y) * SIZE}`).join(' ')
  const set = (key: string | null, p: Point[]) => edit(key, (g) => { g.curves[ch] = p })
  const at = (e: { clientX: number; clientY: number }, svg: Element): Point => {
    const r = svg.getBoundingClientRect()
    return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp(1 - (e.clientY - r.top) / r.height, 0, 1)]
  }
  const move = (list: Point[], i: number, [x, y]: Point): Point[] => list.map((p, k) => (k !== i ? p : [
    clamp(x, i ? list[i - 1][0] + 0.02 : 0, i < list.length - 1 ? list[i + 1][0] - 0.02 : 1), y,
  ]))
  return (
    <>
      <Choice label="Kanal" hideLabel value={ch} options={CHANNELS.map(({ value, label }) => ({ value, label }))} onChange={setCh} />
      <svg
        className="curve" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-label="Eğri" role="group"
        onPointerDown={(e) => {
          const svg = e.currentTarget
          const p = at(e, svg)
          let i = points.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.06)
          let list = points
          if (i < 0) {
            list = [...points, p].sort((a, b) => a[0] - b[0])
            i = list.indexOf(p)
          }
          const key = `curve-${ch}`
          set(key, move(list, i, p))
          svg.setPointerCapture(e.pointerId)
          const onMove = (ev: PointerEvent) => set(key, move(list, i, at(ev, svg)))
          svg.addEventListener('pointermove', onMove)
          svg.addEventListener('lostpointercapture', () => svg.removeEventListener('pointermove', onMove), { once: true })
        }}
      >
        {[1, 2, 3].map((k) => <path key={k} d={`M${(k * SIZE) / 4} 0V${SIZE}M0 ${(k * SIZE) / 4}H${SIZE}`} />)}
        <polyline points={line} style={{ stroke: CHANNELS.find((c) => c.value === ch)!.color }} />
        {points.map((p, i) => (
          <circle
            key={i} cx={p[0] * SIZE} cy={(1 - p[1]) * SIZE} r="6" tabIndex={0} role="slider" aria-label={`${i + 1}. nokta`} aria-valuenow={Math.round(p[1] * 100)}
            onDoubleClick={() => i && i < points.length - 1 && set(null, points.filter((_, k) => k !== i))}
            onKeyDown={(e) => {
              const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]
              if (e.key === 'Delete' && i && i < points.length - 1) set(null, points.filter((_, k) => k !== i))
              else if (d) set(`curve-${ch}`, move(points, i, [p[0] + d[0] * 0.02, clamp(p[1] + d[1] * 0.02, 0, 1)]))
              else return
              e.preventDefault()
              e.stopPropagation()
            }}
          />
        ))}
      </svg>
      <div className="row">
        <button className="btn" onClick={() => set(null, [[0, 0], [0.25, 0.18], [0.75, 0.83], [1, 1]])}>S eğrisi</button>
        <button className="btn" onClick={() => set(null, [[0, 0], [1, 1]])}>Düzle</button>
      </div>
      <p className="hint">Nokta eklemek için çizgiye bas, silmek için noktaya çift tıkla.</p>
    </>
  )
}

const WHEELS = [['low', 'Gölgeler'], ['mid', 'Orta tonlar'], ['high', 'Açık tonlar']] as const

function Wheels({ grade, edit }: { grade: Grade; edit: GradeEdit }) {
  return WHEELS.map(([id, name]) => {
    const [x, y, l] = grade.wheels[id]
    const set = (key: string | null, w: Wheel) => edit(key, (g) => { g.wheels[id] = w })
    return (
      <div key={id} className="wheel-row">
        <div
          className="wheel" role="application" aria-label={`${name} rengi`} tabIndex={0} title="Sıfırlamak için çift tıkla"
          onDoubleClick={() => set(null, [0, 0, l])}
          onKeyDown={(e) => {
            const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]
            if (!d) return
            e.preventDefault()
            e.stopPropagation()
            set(`wheel-${id}`, [clamp(x + d[0] * 0.04, -1, 1), clamp(y + d[1] * 0.04, -1, 1), l])
          }}
          onPointerDown={(e) => {
            const el = e.currentTarget
            const { clientX, clientY } = e
            const r = el.getBoundingClientRect()
            el.setPointerCapture(e.pointerId)
            const onMove = (ev: PointerEvent) => {
              let nx = x + ((ev.clientX - clientX) / r.width) * 2
              let ny = y - ((ev.clientY - clientY) / r.height) * 2
              const len = Math.max(1, Math.hypot(nx, ny))
              nx /= len
              ny /= len
              set(`wheel-${id}`, [nx, ny, l])
            }
            el.addEventListener('pointermove', onMove)
            el.addEventListener('lostpointercapture', () => el.removeEventListener('pointermove', onMove), { once: true })
          }}
        ><i style={{ left: `${50 + x * 50}%`, top: `${50 - y * 50}%` }} /></div>
        <Slider label={name} value={Math.round(l * 100)} min={-100} max={100} onChange={(v) => set(`wheel-l-${id}`, [x, y, v / 100])} />
      </div>
    )
  })
}

function Hues({ grade, edit }: { grade: Grade; edit: GradeEdit }) {
  const [id, setId] = useState<(typeof HUES)[number]['id']>('red')
  const v = grade.hsl[id] ?? [0, 0, 0]
  const set = (i: number) => (n: number) => edit(`hsl-${id}-${i}`, (g) => { const next = [...(g.hsl[id] ?? [0, 0, 0])] as [number, number, number]; next[i] = n; g.hsl[id] = next })
  return (
    <>
      <div className="hues" role="group" aria-label="Ayarlanacak renk">
        {HUES.map((h) => <button key={h.id} aria-pressed={h.id === id} aria-label={h.name} title={h.name} style={{ background: `hsl(${h.at} 85% 55%)` }} onClick={() => setId(h.id)} />)}
      </div>
      <Slider label="Ton" value={v[0]} min={-100} max={100} onChange={set(0)} />
      <Slider label="Canlılık" value={v[1]} min={-100} max={100} onChange={set(1)} />
      <Slider label="Aydınlık" value={v[2]} min={-100} max={100} onChange={set(2)} />
    </>
  )
}

function Lut({ grade, edit }: { grade: Grade; edit: GradeEdit }) {
  return (
    <>
      <FileButton
        accept=".cube" className="btn wide" onFiles={async ([f]) => {
          try {
            const lut = parseCube(await f.text(), f.name)
            edit(null, (g) => { g.lut = lut; g.lutAmount = 100 })
          } catch (e) {
            useStore.setState({ error: (e as Error).message })
          }
        }}
      >LUT dosyası seç (.cube)</FileButton>
      {grade.lut ? (
        <>
          <p>{grade.lut.name}</p>
          <Slider label="LUT gücü" value={grade.lutAmount} min={0} max={100} reset={100} onChange={(v) => edit('lut', (g) => { g.lutAmount = v })} />
          <button className="btn wide" onClick={() => edit(null, (g) => { g.lut = null })}>LUT'u kaldır</button>
        </>
      ) : <p className="hint">Premiere, DaVinci ve Photoshop için hazırlanmış renk dosyaları burada da çalışır.</p>}
    </>
  )
}
