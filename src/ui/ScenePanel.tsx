import { Code, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ASPECT_SIZE, type Scene, type VideoDoc } from '../model'
import { TEMPLATES, buildScene, sceneVars, type SceneVar } from '../scene'
import { addScene, addTemplate, editScene, importOne, useStore } from '../store'
import { FileButton, Slider } from './controls'

const BLANK = `<html data-composition-variables='[
 {"id":"yazi","type":"text","label":"Yazı","default":"Merhaba"},
 {"id":"zemin","type":"color","label":"Zemin","default":"#2f6fde"}]'>
<style>
body { margin: 0; height: 100vh; display: grid; place-content: center; background: var(--zemin); }
h1 { margin: 0; color: #fff; font: 400 16vmin/1 'Archivo Black'; }
</style>
<body>
<h1 data-var="yazi"></h1>
<script>
const h = document.querySelector('h1')
makara.onFrame(({ time }) => {
  h.style.transform = \`scale(\${makara.spring(time)})\`
})
</script>
</body>
</html>`

const imageUrl = (id: string) => useStore.getState().media[id]?.url ?? ''

/** Sahnenin küçük, canlı kopyası. Dosyalara ve uygulamaya erişemeyen kapalı bir çerçevede çalışır. */
function Live({ scene, video, poster, play }: { scene: Pick<Scene, 'html' | 'vars' | 'duration'>; video: VideoDoc; poster: number; play: boolean }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLSpanElement>(null)
  const [w, h] = ASPECT_SIZE[video.aspect]
  const [scale, setScale] = useState(0)
  const html = useMemo(() => buildScene(scene, { width: w, height: h, live: true, poster, image: imageUrl }), [scene.html, scene.vars, scene.duration, w, h, poster])
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / w))
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [w])
  const send = () => ref.current?.contentWindow?.postMessage(play ? 'play' : 'stop', '*')
  useEffect(send, [play])
  return (
    <span className="live" ref={box} style={{ aspectRatio: `${w} / ${h}` }}>
      <iframe ref={ref} sandbox="allow-scripts" srcDoc={html} title="" tabIndex={-1} style={{ width: w, height: h, scale: String(scale) }} onLoad={() => play && send()} />
    </span>
  )
}

export function ScenePanel({ video, sceneId }: { video: VideoDoc; sceneId: string | null }) {
  const scene = sceneId ? video.scenes[sceneId] : undefined
  const [over, setOver] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  if (scene) {
    return (
      <>
        <button className="btn wide" onClick={() => useStore.setState({ itemId: null })}><Plus />Başka sahne ekle</button>
        <SceneForm key={scene.id} scene={scene} />
        <button className="btn wide" onClick={() => setEditing(true)}><Code />HTML kodunu düzenle</button>
        {editing && <CodeDialog scene={scene} video={video} onClose={() => setEditing(false)} />}
      </>
    )
  }
  return (
    <>
      <div className="sheet scenes" role="group" aria-label="Sahne şablonları">
        {TEMPLATES.map((t) => (
          <button key={t.id} onClick={() => addTemplate(t.id)} onPointerEnter={() => setOver(t.id)} onPointerLeave={() => setOver(null)} onFocus={() => setOver(t.id)} onBlur={() => setOver(null)}>
            <Live scene={{ html: t.html, vars: NONE, duration: t.seconds }} video={video} poster={t.poster} play={over === t.id} />
            <span>{t.name}</span>
          </button>
        ))}
      </div>
      <button className="btn wide" onClick={() => addScene({ name: 'Kendi sahnem', html: BLANK, vars: {}, duration: 3 }, 'main')}><Code />HTML ile kendi sahneni yaz</button>
    </>
  )
}
const NONE = {}

function SceneForm({ scene }: { scene: Scene }) {
  const set = (v: SceneVar, value: string) => editScene(`var-${scene.id}-${v.id}`, scene.id, (s) => { s.vars[v.id] = value })
  const media = useStore((s) => s.media)
  return (
    <>
      {sceneVars(scene.html).map((v) => {
        const value = scene.vars[v.id] ?? v.default
        if (v.type === 'image') {
          return (
            <div key={v.id} className="field">
              <span>{v.label}</span>
              <div className="row">
                <FileButton accept="image/*" className="btn" onFiles={(f) => void importOne(f[0]).then((m) => m?.kind === 'image' && set(v, m.id))}>{media[value]?.name ?? 'Fotoğraf seç'}</FileButton>
                {value && <button className="btn" onClick={() => set(v, '')}>Kaldır</button>}
              </div>
            </div>
          )
        }
        return (
          <label key={v.id} className={v.type === 'color' ? 'field color' : 'field'}>
            <span>{v.label}</span>
            {v.type === 'lines'
              ? <textarea rows={4} value={value} onChange={(e) => set(v, e.target.value)} />
              : <input type={v.type === 'color' ? 'color' : 'text'} inputMode={v.type === 'number' ? 'decimal' : undefined} value={value} onChange={(e) => set(v, e.target.value)} />}
          </label>
        )
      })}
      <Slider label="Sahne süresi" value={scene.duration} min={1} max={20} step={0.5} reset={4} format={(v) => `${v.toLocaleString('tr')} sn`} onChange={(v) => editScene(`dur-${scene.id}`, scene.id, (s) => { s.duration = v })} />
    </>
  )
}

function CodeDialog({ scene, video, onClose }: { scene: Scene; video: VideoDoc; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [html, setHtml] = useState(scene.html)
  const [shown, setShown] = useState(scene.html)
  useEffect(() => ref.current?.showModal(), [])
  useEffect(() => {
    const t = setTimeout(() => setShown(html), 400)
    return () => clearTimeout(t)
  }, [html])
  return (
    <dialog ref={ref} className="code" onClose={onClose}>
      <h2>{scene.name}</h2>
      <div className="code-body">
        <textarea
          aria-label="Sahnenin HTML kodu" spellCheck={false} value={html} onChange={(e) => setHtml(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Tab') return
            e.preventDefault()
            e.currentTarget.setRangeText('  ', e.currentTarget.selectionStart, e.currentTarget.selectionEnd, 'end')
            setHtml(e.currentTarget.value)
          }}
        />
        <Live scene={{ ...scene, html: shown }} video={video} poster={0} play />
      </div>
      <div className="row end">
        <button className="btn" onClick={() => ref.current?.close()}>Vazgeç</button>
        <button className="btn primary" onClick={() => { editScene(null, scene.id, (s) => { s.html = html }); ref.current?.close() }}>Uygula</button>
      </div>
    </dialog>
  )
}
