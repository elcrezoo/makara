import { useRef, type ReactNode } from 'react'

export function Slider(p: {
  label: string; value: number; min: number; max: number; step?: number; reset?: number
  format?: (v: number) => string; onChange: (v: number) => void
}) {
  const reset = p.reset ?? 0
  const pct = (v: number) => ((v - p.min) / (p.max - p.min)) * 100
  const from = pct(Math.min(Math.max(reset, p.min), p.max))
  const at = pct(p.value)
  const text = p.format ? p.format(p.value) : String(p.value)
  return (
    <div className="slider">
      <label>
        <span>{p.label}</span>
        <input
          type="range" min={p.min} max={p.max} step={p.step ?? 1} value={p.value} aria-valuetext={text}
          style={{ '--a': `${Math.min(from, at)}%`, '--b': `${Math.max(from, at)}%` } as React.CSSProperties}
          onChange={(e) => p.onChange(Number(e.target.value))}
        />
      </label>
      <button
        className="value" disabled={p.value === reset} onClick={() => p.onChange(reset)}
        title="Başlangıç değerine dön" aria-label={`${p.label} ${text}, sıfırla`}
      >{text}</button>
    </div>
  )
}

export function Choice<T extends string | number>(p: {
  label: string; value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; hideLabel?: boolean
}) {
  return (
    <div className="choice" role="group" aria-label={p.label}>
      {!p.hideLabel && <span className="choice-label">{p.label}</span>}
      <div className="segments">
        {p.options.map((o) => (
          <button key={o.value} aria-pressed={o.value === p.value} title={o.title} onClick={() => p.onChange(o.value)}>{o.label}</button>
        ))}
      </div>
    </div>
  )
}

export function FileButton(p: {
  accept: string; multiple?: boolean; className?: string; children: ReactNode; onFiles: (f: File[]) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button className={p.className} onClick={() => ref.current?.click()}>{p.children}</button>
      <input
        ref={ref} type="file" hidden accept={p.accept} multiple={p.multiple}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) p.onFiles(files)
        }}
      />
    </>
  )
}

const COLORS = ['#ffffff', '#000000', '#d6281f', '#ffd23f', '#2f6fde', '#2e8b57', '#ff7ab6']

/** `none` verilirse renksiz seçeneği de olur; seçilince boş metin döner. */
export function Swatches(p: { label: string; value: string; none?: string; onPick: (c: string) => void; onDrag: (c: string) => void }) {
  return (
    <div className="choice" role="group" aria-label={p.label}>
      <span className="choice-label">{p.label}</span>
      <div className="swatches">
        {p.none && <button className="no-color" aria-label={p.none} title={p.none} aria-pressed={!p.value} onClick={() => p.onPick('')} />}
        {COLORS.map((c) => <button key={c} aria-label={c} aria-pressed={p.value === c} style={{ background: c }} onClick={() => p.onPick(c)} />)}
        <input type="color" aria-label="Başka renk" value={p.value || '#ffffff'} onChange={(e) => p.onDrag(e.target.value)} />
      </div>
    </div>
  )
}

/** Çok seçenekli alanlar için açılır liste. */
export function Select<T extends string>(p: { label: string; value: T; options: { id: T; name: string }[]; onChange: (v: T) => void }) {
  return (
    <label className="field inline"><span>{p.label}</span>
      <select value={p.value} onChange={(e) => p.onChange(e.target.value as T)}>{p.options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
    </label>
  )
}
