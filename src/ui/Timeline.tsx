import { Copy, Layers, Pause, Play, Plus, SplitSquareHorizontal, Trash2, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ASPECT_SIZE, clamp, type Aspect, type AudioItem, type Overlay, type VideoDoc } from '../model'
import {
  addOverlayFiles, addToVideo, deleteSelected, duplicate, editAudio, editClip, editOverlay, editText, editVideo, findItem, reorder, split, useStore, type Tab,
} from '../store'
import { clipLength, formatTime, itemLength, overlayEnd, place, splitAt, splitItem, trimClip, trimItem, videoLength } from '../timeline'
import { Choice, FileButton } from './controls'
import { drag } from './hooks'

export const togglePlay = () => {
  const { playing, time, doc } = useStore.getState()
  const total = doc.video ? videoLength(doc.video) : 0
  if (!total) return
  if (!playing && time >= total - 0.05) useStore.setState({ time: 0 })
  useStore.setState({ playing: !playing })
}

const STEPS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300]
const ROW = 30

export function Timeline({ video }: { video: VideoDoc }) {
  const { media, itemId, textId, playing } = useStore()
  const total = videoLength(video)
  const scroller = useRef<HTMLDivElement>(null)
  const [pps, setPps] = useState(60)
  const [move, setMove] = useState<{ id: string; dx: number; to: number } | null>(null)
  const placed = place(video.clips)
  const step = STEPS.find((s) => s * pps >= 64) ?? 600
  const width = Math.max(total, 1) * pps
  const nameOf = (id: string) => video.scenes[id]?.name ?? media[id]?.name ?? 'Hazırlanıyor'
  const lengthOf = (id: string) => video.scenes[id]?.duration ?? media[id]?.duration ?? 0

  const scrub = (e: React.PointerEvent<HTMLElement>) => {
    const left = e.currentTarget.getBoundingClientRect().left
    const at = (x: number) => useStore.setState({ playing: false, time: clamp((x - left) / pps, 0, total) })
    const x = e.clientX
    at(x)
    drag(e, (dx) => at(x + dx))
  }

  /** Yakındaki klip ucuna, katman ucuna veya oynatma çizgisine yapışır. */
  const snap = (t: number, skip: string) => {
    const points = [0, useStore.getState().time, ...placed.flatMap((p) => [p.start, p.end]), ...[...video.overlays, ...video.audio].filter((o) => o.id !== skip).flatMap((o) => [o.start, overlayEnd(o)])]
    const near = points.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a), Infinity)
    return Math.abs(near - t) * pps < 7 ? near : t
  }

  const free = (o: Overlay | AudioItem, tab: Tab, still: boolean, set: (key: string, fn: (x: Overlay | AudioItem) => void) => void) => ({
    start: o.start, end: overlayEnd(o), on: o.id === itemId && !textId,
    select: () => useStore.setState({ itemId: o.id, textId: null, playing: false, tab }),
    move: (d: number) => set(`tm-${o.id}`, (x) => {
      const s = Math.max(0, o.start + d)
      const len = itemLength(o)
      const a = snap(s, o.id)
      x.start = a !== s ? a : Math.max(0, snap(s + len, o.id) - len)
    }),
    trim: (edge: 'in' | 'out', d: number) => set(`tt-${o.id}-${edge}`, (x) => {
      Object.assign(x, trimItem(o, edge, d, still ? 600 : lengthOf(o.mediaId)))
    }),
  })

  return (
    <section className="timeline" aria-label="Zaman çizgisi">
      <div className="tl-bar">
        <button className="btn play" onClick={togglePlay} disabled={!total} aria-label={playing ? 'Duraklat' : 'Oynat'} title="Boşluk tuşu">{playing ? <Pause /> : <Play />}</button>
        <Clock total={total} />
        <SplitButton video={video} />
        <button className="btn" onClick={duplicate} disabled={!itemId || !!textId}><Copy /><span>Çoğalt</span></button>
        <button className="btn" onClick={deleteSelected} disabled={!itemId && !textId} title="Delete tuşu"><Trash2 /><span>Sil</span></button>
        <FileButton accept="video/*,image/*,audio/*,.srt,.vtt" multiple className="btn" onFiles={(f) => void addToVideo(f)}><Plus /><span>Dosya ekle</span></FileButton>
        <FileButton accept="video/*,image/*" multiple className="btn" onFiles={(f) => void addOverlayFiles(f)}><Layers /><span>Üste ekle</span></FileButton>
        <span className="spacer" />
        <Choice
          label="Kare oranı" hideLabel value={video.aspect} onChange={(v) => editVideo(null, (d) => { d.aspect = v })}
          options={(Object.keys(ASPECT_SIZE) as Aspect[]).map((a) => ({ value: a, label: a }))}
        />
        <button className="btn icon" aria-label="Zaman çizgisini uzaklaştır" onClick={() => setPps((v) => Math.max(4, v / 1.5))}><ZoomOut /></button>
        <button className="btn icon" aria-label="Zaman çizgisini yakınlaştır" onClick={() => setPps((v) => Math.min(400, v * 1.5))}><ZoomIn /></button>
      </div>
      <div className="tl-scroll" ref={scroller}>
        <div className="tl-body" style={{ width: width + 32 }}>
          <div className="ruler" onPointerDown={scrub} style={{ width }}>
            {Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => (
              <span key={i} style={{ left: i * step * pps }}>{formatTime(i * step).replace(/,0$/, '')}</span>
            ))}
          </div>
          <Rows
            kind="text" pps={pps} items={video.texts.map((t) => ({
              id: t.id, label: t.text || 'Boş yazı', start: t.start, end: t.end, on: t.id === textId,
              select: () => useStore.setState((s) => ({ textId: t.id, tab: 'text', playing: false, time: s.time >= t.start && s.time < t.end ? s.time : t.start })),
              move: (d) => editText(`tm-${t.id}`, t.id, (x) => {
                x.start = Math.max(0, snap(t.start + d, t.id))
                x.end = x.start + t.end - t.start
              }),
              trim: (edge, d) => editText(`tt-${t.id}-${edge}`, t.id, (x) => {
                if (edge === 'in') x.start = clamp(snap(t.start + d, t.id), 0, t.end - 0.2)
                else x.end = Math.max(t.start + 0.2, snap(t.end + d, t.id))
              }),
            }))}
          />
          <Rows
            kind="layer" pps={pps} items={video.overlays.map((o) => ({
              id: o.id, label: nameOf(o.mediaId),
              strip: <Strip urls={media[o.mediaId]?.strip ?? []} from={o.in} to={o.out} length={o.kind === 'image' ? 0 : lengthOf(o.mediaId)} width={itemLength(o) * pps} />,
              ...free(o, video.scenes[o.mediaId] ? 'scene' : 'clip', o.kind === 'image', (key, fn) => editOverlay(key, o.id, fn)),
            }))}
          />
          {!placed.length && <div className="track clips empty">Klipler buraya gelir. Dosya ekle ya da Sahne bölümünden hazır bir sahne seç.</div>}
          {placed.length > 0 && (
            <div className="track clips">
              {placed.map(({ clip, start, index, lead }) => {
                const w = clipLength(clip) * pps
                const moving = move?.id === clip.id
                const trim = (edge: 'in' | 'out') => (e: React.PointerEvent) => {
                  e.stopPropagation()
                  useStore.setState({ itemId: clip.id, textId: null, playing: false })
                  drag(e, (dx) => {
                    const next = trimClip(clip, edge, dx / pps, clip.kind === 'image' ? 600 : lengthOf(clip.mediaId))
                    editClip(`trim-${clip.id}-${edge}`, clip.id, (c) => { c.in = next.in; c.out = next.out })
                    // Kesilen kenarın karesi ekranda görünsün.
                    useStore.setState({ time: edge === 'in' ? start : start + clipLength(next) - 0.01 })
                  })
                }
                return (
                  <div
                    key={clip.id} className="item clip" data-on={clip.id === itemId && !textId} data-moving={moving} role="button" tabIndex={0}
                    aria-label={`Klip ${index + 1}: ${nameOf(clip.mediaId)}`}
                    style={{ left: start * pps, width: w, transform: moving ? `translateX(${move.dx}px)` : undefined }}
                    onKeyDown={(e) => e.key === 'Enter' && useStore.setState({ itemId: clip.id, textId: null })}
                    onPointerDown={(e) => {
                      const x = (e.clientX - e.currentTarget.getBoundingClientRect().left) / pps
                      const scene = !!video.scenes[clip.mediaId]
                      useStore.setState((s) => ({
                        itemId: clip.id, textId: null, playing: false,
                        tab: scene ? 'scene' : s.tab === 'filter' || s.tab === 'adjust' ? s.tab : 'clip',
                      }))
                      let to = index
                      if (e.pointerType === 'touch') return void drag(e, () => {}, (moved) => { if (!moved) useStore.setState({ time: start + x }) })
                      drag(e, (dx) => {
                        const mid = start + clipLength(clip) / 2 + dx / pps
                        to = placed.filter((p) => p.clip.id !== clip.id && (p.start + p.end) / 2 < mid).length
                        setMove({ id: clip.id, dx, to })
                      }, (moved) => {
                        setMove(null)
                        if (!moved) useStore.setState({ time: start + x })
                        else if (to !== index) reorder(index, to)
                      })
                    }}
                  >
                    <Strip urls={media[clip.mediaId]?.strip ?? []} from={clip.in} to={clip.out} length={clip.kind === 'image' ? 0 : lengthOf(clip.mediaId)} width={w} />
                    {lead > 0 && <span className="lead" style={{ width: lead * pps }} title="Geçiş" />}
                    {(clip.speed !== 1 || video.scenes[clip.mediaId]) && <b>{video.scenes[clip.mediaId]?.name ?? `${clip.speed.toLocaleString('tr')}x`}</b>}
                    <i className="grip l" onPointerDown={trim('in')} />
                    <i className="grip r" onPointerDown={trim('out')} />
                  </div>
                )
              })}
              {move && (() => {
                const before = placed.filter((p) => p.clip.id !== move.id)[move.to - 1]
                return <span className="drop" style={{ left: (before?.end ?? 0) * pps }} />
              })()}
            </div>
          )}
          <Rows
            kind="audio" pps={pps} items={video.audio.map((a) => ({
              id: a.id, label: nameOf(a.mediaId), ...free(a, 'audio', false, (key, fn) => editAudio(key, a.id, fn)),
            }))}
          />
          <Playhead pps={pps} scroller={scroller} />
        </div>
      </div>
    </section>
  )
}

type Bar = {
  id: string; label: string; start: number; end: number; on: boolean; strip?: ReactNode
  select: () => void; move: (seconds: number) => void; trim: (edge: 'in' | 'out', seconds: number) => void
}

/** Serbest duran öğeler. Aynı ana denk gelenler alt alta dizilir. */
function Rows({ kind, items, pps }: { kind: string; items: Bar[]; pps: number }) {
  if (!items.length) return null
  const ends: number[] = []
  const rows = new Map<string, number>()
  for (const t of [...items].sort((a, b) => a.start - b.start)) {
    let row = ends.findIndex((e) => e <= t.start + 0.001)
    if (row < 0) row = ends.length
    ends[row] = t.end
    rows.set(t.id, row)
  }
  return (
    <div className="track" style={{ height: ends.length * ROW - 4 }}>
      {items.map((t) => {
        const grip = (edge: 'in' | 'out') => (e: React.PointerEvent) => {
          e.stopPropagation()
          t.select()
          drag(e, (dx) => t.trim(edge, dx / pps))
        }
        return (
          <div
            key={t.id} className={`item ${kind}`} data-on={t.on} role="button" tabIndex={0} aria-label={t.label}
            style={{ left: t.start * pps, width: Math.max(10, (t.end - t.start) * pps), top: rows.get(t.id)! * ROW }}
            onKeyDown={(e) => e.key === 'Enter' && t.select()}
            onPointerDown={(e) => {
              t.select()
              drag(e, (dx) => t.move(dx / pps))
            }}
          >
            {t.strip}
            <i className="grip l" onPointerDown={grip('in')} />
            <span>{t.label}</span>
            <i className="grip r" onPointerDown={grip('out')} />
          </div>
        )
      })}
    </div>
  )
}

function Strip({ urls, from, to, length, width }: { urls: string[]; from: number; to: number; length: number; width: number }) {
  if (!urls.length) return null
  const n = Math.min(60, Math.max(1, Math.ceil(width / 56)))
  return (
    <div className="strip">
      {Array.from({ length: n }, (_, i) => {
        const t = from + ((i + 0.5) / n) * (to - from)
        const k = length ? clamp(Math.floor((t / length) * urls.length), 0, urls.length - 1) : 0
        return <img key={i} src={urls[k]} alt="" draggable={false} />
      })}
    </div>
  )
}

function Clock({ total }: { total: number }) {
  const time = useStore((s) => s.time)
  return <output className="clock">{formatTime(time)} / {formatTime(total)}</output>
}

function SplitButton({ video }: { video: VideoDoc }) {
  const can = useStore((s) => {
    const o = findItem(video, s.itemId)
    return o && 'start' in o ? !!splitItem(o, s.time) : !!splitAt(video.clips, s.time)
  })
  return <button className="btn" onClick={split} disabled={!can} title="S tuşu"><SplitSquareHorizontal /><span>Böl</span></button>
}

function Playhead({ pps, scroller }: { pps: number; scroller: React.RefObject<HTMLDivElement | null> }) {
  const time = useStore((s) => s.time)
  const playing = useStore((s) => s.playing)
  const x = time * pps
  useEffect(() => {
    const el = scroller.current
    if (el && playing && (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - 60)) el.scrollLeft = x - 60
  }, [x, playing])
  return <div className="playhead" style={{ transform: `translateX(${x}px)` }} />
}
