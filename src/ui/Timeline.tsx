import { Copy, Pause, Play, Plus, SplitSquareHorizontal, Trash2, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ASPECT_SIZE, clamp, type Aspect, type VideoDoc } from '../model'
import { addToVideo, deleteSelected, duplicateClip, editClip, editText, editVideo, reorder, split, useStore } from '../store'
import { clipLength, formatTime, place, splitAt, trimClip, videoLength } from '../timeline'
import { Choice, FileButton } from './controls'
import { drag } from './hooks'

export const togglePlay = () => {
  const { playing, time, doc } = useStore.getState()
  if (!doc.video?.clips.length) return
  if (!playing && time >= videoLength(doc.video) - 0.05) useStore.setState({ time: 0 })
  useStore.setState({ playing: !playing })
}

const STEPS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300]

export function Timeline({ video }: { video: VideoDoc }) {
  const { media, clipId, textId, playing } = useStore()
  const total = videoLength(video)
  const scroller = useRef<HTMLDivElement>(null)
  const [pps, setPps] = useState(60)
  const [move, setMove] = useState<{ id: string; dx: number; to: number } | null>(null)
  const placed = place(video.clips)
  const step = STEPS.find((s) => s * pps >= 64) ?? 600
  const width = total * pps

  const scrub = (e: React.PointerEvent<HTMLElement>) => {
    const left = e.currentTarget.getBoundingClientRect().left
    const at = (x: number) => useStore.setState({ playing: false, time: clamp((x - left) / pps, 0, total) })
    const x = e.clientX
    at(x)
    drag(e, (dx) => at(x + dx))
  }

  return (
    <section className="timeline" aria-label="Zaman çizgisi">
      <div className="tl-bar">
        <button className="btn play" onClick={togglePlay} disabled={!total} aria-label={playing ? 'Duraklat' : 'Oynat'} title="Boşluk tuşu">{playing ? <Pause /> : <Play />}</button>
        <Clock total={total} />
        <SplitButton video={video} />
        <button className="btn" onClick={duplicateClip} disabled={!clipId || !!textId}><Copy /><span>Çoğalt</span></button>
        <button className="btn" onClick={deleteSelected} disabled={!clipId && !textId} title="Delete tuşu"><Trash2 /><span>Sil</span></button>
        <FileButton accept="video/*,image/*,audio/*" multiple className="btn" onFiles={(f) => void addToVideo(f)}><Plus /><span>Dosya ekle</span></FileButton>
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
          {video.texts.length > 0 && (
            <div className="track texts" style={{ height: textRows(video).rows * 26 }}>
              {textRows(video).items.map(({ t, row }) => (
                <div
                  key={t.id} className="item text" data-on={t.id === textId} style={{ left: t.start * pps, width: Math.max(8, (Math.min(t.end, total) - t.start) * pps), top: row * 26 }}
                  onPointerDown={(e) => {
                    useStore.setState((s) => ({ textId: t.id, tab: 'text', playing: false, time: s.time >= t.start && s.time < t.end ? s.time : t.start }))
                    drag(e, (dx) => editText(`tm-${t.id}`, t.id, (x) => {
                      const len = t.end - t.start
                      x.start = clamp(t.start + dx / pps, 0, Math.max(0, total - len))
                      x.end = x.start + len
                    }))
                  }}
                >
                  <i className="grip l" onPointerDown={(e) => { e.stopPropagation(); drag(e, (dx) => editText(`tl-${t.id}`, t.id, (x) => { x.start = clamp(t.start + dx / pps, 0, t.end - 0.2) })) }} />
                  <span>{t.text || 'Boş yazı'}</span>
                  <i className="grip r" onPointerDown={(e) => { e.stopPropagation(); drag(e, (dx) => editText(`tr-${t.id}`, t.id, (x) => { x.end = clamp(t.end + dx / pps, t.start + 0.2, total) })) }} />
                </div>
              ))}
            </div>
          )}
          <div className="track clips">
            {placed.map(({ clip, start, index }) => {
              const m = media[clip.mediaId]
              const w = clipLength(clip) * pps
              const moving = move?.id === clip.id
              const trim = (edge: 'in' | 'out') => (e: React.PointerEvent) => {
                e.stopPropagation()
                useStore.setState({ clipId: clip.id, textId: null, playing: false })
                drag(e, (dx) => {
                  const next = trimClip(clip, edge, dx / pps, clip.kind === 'image' ? 600 : m.duration)
                  editClip(`trim-${clip.id}-${edge}`, clip.id, (c) => { c.in = next.in; c.out = next.out })
                  // Kesilen kenarın karesi ekranda görünsün.
                  useStore.setState({ time: edge === 'in' ? start : start + clipLength(next) - 0.01 })
                })
              }
              return (
                <div
                  key={clip.id} className="item clip" data-on={clip.id === clipId && !textId} data-moving={moving} role="button" tabIndex={0}
                  aria-label={`Klip ${index + 1}: ${m?.name}`}
                  style={{ left: start * pps, width: w, transform: moving ? `translateX(${move.dx}px)` : undefined }}
                  onKeyDown={(e) => e.key === 'Enter' && useStore.setState({ clipId: clip.id, textId: null })}
                  onPointerDown={(e) => {
                    const x = (e.clientX - e.currentTarget.getBoundingClientRect().left) / pps
                    useStore.setState((s) => ({ clipId: clip.id, textId: null, playing: false, tab: s.tab === 'text' || s.tab === 'music' ? 'clip' : s.tab }))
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
                  <Strip urls={m?.strip ?? []} from={clip.in} to={clip.out} length={clip.kind === 'image' ? 0 : m?.duration ?? 0} width={w} />
                  {clip.speed !== 1 && <b>{clip.speed.toLocaleString('tr')}x</b>}
                  <i className="grip l" onPointerDown={trim('in')} />
                  <i className="grip r" onPointerDown={trim('out')} />
                </div>
              )
            })}
            {move && (() => {
              const others = placed.filter((p) => p.clip.id !== move.id)
              const before = others[move.to - 1]
              const at = before ? before.end : 0
              return <span className="drop" style={{ left: at * pps }} />
            })()}
          </div>
          {video.music && media[video.music.mediaId] && (
            <div className="track">
              <button className="item music" style={{ left: 0, width: Math.min(total, media[video.music.mediaId].duration - video.music.offset) * pps }} onClick={() => useStore.setState({ tab: 'music', textId: null })}>
                <span>{media[video.music.mediaId].name}</span>
              </button>
            </div>
          )}
          <Playhead pps={pps} scroller={scroller} />
        </div>
      </div>
    </section>
  )
}

/** Çakışan yazılar alt alta dizilir. */
function textRows(video: VideoDoc) {
  const ends: number[] = []
  const items = [...video.texts].sort((a, b) => a.start - b.start).map((t) => {
    let row = ends.findIndex((e) => e <= t.start)
    if (row < 0) row = ends.length
    ends[row] = t.end
    return { t, row }
  })
  return { items, rows: ends.length }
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
  const can = useStore((s) => !!splitAt(video.clips, s.time))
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
