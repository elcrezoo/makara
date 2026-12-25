import { useEffect, useRef } from 'react'
import { ASPECT_SIZE, type VideoDoc } from '../model'
import { overlaysAt } from '../engine/compose'
import { Player } from '../engine/player'
import { useStore } from '../store'
import { LayerOverlay } from './LayerOverlay'
import { TextOverlay } from './TextOverlay'
import { useFonts, useSize } from './hooks'

const PAD = 20

export function VideoStage({ video }: { video: VideoDoc }) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const player = useRef<Player | null>(null)
  const [cw, ch] = useSize(wrap)
  const fonts = useFonts(video.texts)
  const [w, h] = ASPECT_SIZE[video.aspect]
  const s = Math.min((cw - PAD * 2) / w, (ch - PAD * 2) / h)
  const vw = Math.max(1, w * s)
  const vh = Math.max(1, h * s)

  useEffect(() => {
    const p = new Player(canvas.current!, {
      doc: () => useStore.getState().doc.video,
      media: () => useStore.getState().media,
      onTime: (time) => useStore.setState({ time }),
      onStop: () => useStore.setState({ playing: false }),
    })
    player.current = p
    // Oynatıcının kendi bildirdiği zaman geri gönderilmez; sadece kullanıcının atlamaları iletilir.
    const off = useStore.subscribe((now, was) => {
      if (now.playing !== was.playing) p.setPlaying(now.playing)
      if (now.time !== was.time && !now.playing) p.seek(now.time)
      if (now.doc !== was.doc || now.media !== was.media) p.seek(Math.max(0, now.time))
    })
    p.seek(useStore.getState().time)
    return () => {
      off()
      p.destroy()
      useStore.setState({ playing: false })
    }
  }, [])

  useEffect(() => {
    const c = canvas.current
    if (!c || cw <= PAD * 2) return
    const k = Math.min(1, (vw * Math.min(2, devicePixelRatio)) / w)
    c.width = Math.round(w * k)
    c.height = Math.round(h * k)
    player.current?.invalidate()
  }, [vw, vh, cw])
  useEffect(() => player.current?.invalidate(), [fonts])

  return (
    <div className="stage" ref={wrap} onPointerDown={() => useStore.setState({ textId: null, itemId: null })}>
      <div className="frame" style={{ width: vw, height: vh }}>
        <canvas ref={canvas} aria-label="Video önizlemesi" role="img" />
        <SceneProgress />
        <VisibleTexts video={video} width={vw} height={vh} fonts={fonts} />
      </div>
    </div>
  )
}

function VisibleTexts({ video, width, height, fonts }: { video: VideoDoc; width: number; height: number; fonts: number }) {
  const time = useStore((s) => (s.playing ? -1 : s.time))
  if (time < 0) return null
  return (
    <>
      <LayerOverlay layers={overlaysAt(video, time)} time={time} width={width} height={height} />
      <TextOverlay texts={video.texts.filter((t) => time >= t.start - 0.001 && time < t.end + 0.001)} width={width} height={height} fonts={fonts} time={time} />
    </>
  )
}

/** Sahneler videoya çevrilirken ne kadar kaldığını gösterir. */
function SceneProgress() {
  const scenes = useStore((s) => s.scenes)
  const list = Object.entries(scenes)
  if (!list.length) return null
  const error = list.find(([, s]) => 'error' in s)?.[1] as { error: string } | undefined
  const running = list.find(([, s]) => 'progress' in s)?.[1] as { progress: number } | undefined
  return (
    <div className="scene-status" role="status">
      {running ? <><progress max={1} value={running.progress} />Sahne hazırlanıyor</> : `Sahne çizilemedi: ${error!.error}`}
    </div>
  )
}
