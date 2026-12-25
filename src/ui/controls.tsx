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
