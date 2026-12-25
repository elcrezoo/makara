import { AudioLines, SlidersHorizontal, Brush, EyeOff, Undo2, Captions, CirclePlay, Clapperboard, Crop, Film, Frame, Layers, Mic, Music2, Plus, QrCode, Sparkles, Square, Sticker, Type, Wand2, Blend } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { addAdjust, addHider, addMoving, addQr, addShape, addSound, addSticker, addStyledText, cutClip, record, setEffect, setFrame, setTransition, target, transitionEverywhere, type Recording } from '../actions'
import { FRAMES, drawBorder } from '../engine/frames'
import { fx } from '../engine/fx'
import { EFFECTS, TRANSITIONS } from '../engine/glsl'
import type { Media } from '../engine/media'
import { SOUNDS, soundFile } from '../engine/sounds'
import { drawText, loadFonts } from '../engine/text'
import { TEXT_STYLES, applyStyle } from '../engine/textStyles'
import { newText, type Bar, type Border, type Effect, type Look, type PhotoDoc, type VideoDoc } from '../model'
import { addClips, addOverlay, addOverlayFiles, addToVideo, editClip, editPhoto, editVideo, useStore, type Lib } from '../store'
import { formatTime } from '../timeline'
import { editTarget } from '../actions'
import { MOVING, SHAPES, STICKERS, shapeUrl } from '../shapes'
import { CaptionDialog } from './CaptionDialog'
import { ContactSheet, Mark } from './ContactSheet'
import { Choice, FileButton, Slider, Swatches } from './controls'
import { useBrush } from './DrawOverlay'
import { CropPanel } from './Panels'
import { Preview, THUMB, useThumbs } from './Preview'
import { SceneGallery } from './ScenePanel'

const LIBS: Record<Lib, [string, typeof Crop]> = {
  media: ['Medya', Film], audio: ['Ses', Music2], text: ['Yazı', Type], sticker: ['Çıkartma', Sticker], effect: ['Efekt', Wand2],
  transition: ['Geçiş', Blend], filter: ['Filtre', Sparkles], frame: ['Çerçeve', Frame], scene: ['Sahne', Clapperboard], crop: ['Kırp', Crop], draw: ['Rötuş', Brush], layer: ['Katman', Layers],
}
const VIDEO: Lib[] = ['media', 'audio', 'text', 'sticker', 'frame', 'effect', 'transition', 'filter', ...(window.desktop ? ['scene' as const] : [])]
const PHOTO: Lib[] = ['filter', 'effect', 'crop', 'layer', 'draw', 'text', 'frame', 'sticker']

export function Library() {
  const { doc, lib, media } = useStore()
  const v = doc.mode === 'video' ? doc.video : null
  const tabs = v ? VIDEO : PHOTO
  const active = tabs.includes(lib) ? lib : tabs[0]
  return (
    <aside className="library" aria-label="Kitaplık">
      <nav role="tablist" aria-label="Kitaplık bölümleri">
        {tabs.map((t) => {
          const [label, Icon] = LIBS[t]
          return <button key={t} role="tab" aria-selected={t === active} onClick={() => useStore.setState({ lib: t, pane: 'lib' })}><Icon />{label}</button>
        })}
      </nav>
      <div className="panel" role="tabpanel" aria-label={LIBS[active][0]}>
        {active === 'media' && <MediaLib media={media} />}
        {active === 'audio' && <AudioLib />}
        {active === 'text' && <TextLib video={!!v} />}
        {active === 'sticker' && <StickerLib video={!!v} />}
        {active === 'frame' && <FrameLib frame={doc.mode === 'photo' ? doc.photo!.frame : v!.frame} />}
        {active === 'effect' && <EffectLib />}
        {active === 'transition' && <TransitionLib video={v!} />}
        {active === 'filter' && <FilterLib />}
        {active === 'scene' && <SceneGallery video={v!} />}
        {active === 'layer' && <LayerLib photo={doc.photo!} />}
        {active === 'draw' && <DrawLib photo={doc.photo!} />}
        {active === 'crop' && <CropPanel photo={doc.photo!} media={media[doc.photo!.mediaId]} />}
      </div>
    </aside>
  )
}

function MediaLib({ media }: { media: Record<string, Media> }) {
  const list = Object.values(media).filter((m) => !m.sceneKey)
  return (
    <>
      <FileButton accept="video/*,image/*,audio/*,.srt,.vtt,.json" multiple className="btn wide" onFiles={(f) => void addToVideo(f)}><Plus />Dosya ekle</FileButton>
      {!list.length && <p className="hint">Eklediğin video, fotoğraf ve sesler burada durur. Dosyaları pencereye sürükleyebilirsin.</p>}
      <ul className="media">
        {list.map((m) => (
          <li key={m.id}>
            <button onClick={() => addClips([m])} title="Sona ekle" aria-label={`${m.name} dosyasını videoya ekle`}>
              <span className="media-shot">
                {m.kind === 'audio' ? <AudioLines /> : <img src={m.strip[Math.floor(m.strip.length / 2)]} alt="" draggable={false} />}
                {m.duration > 0 && <i>{formatTime(m.duration).replace(/,\d$/, '')}</i>}
              </span>
              <span className="media-name">{m.name}</span>
            </button>
            {m.kind !== 'audio' && <button className="media-over" onClick={() => addOverlay(m)} aria-label={`${m.name} dosyasını üst katmana ekle`} title="Üst katmana ekle"><Layers /></button>}
          </li>
        ))}
      </ul>
    </>
  )
}

function AudioLib() {
  const [rec, setRec] = useState<Recording | null>(null)
  const [level, setLevel] = useState(0)
  const live = useRef<Recording | null>(null)
  live.current = rec
  useEffect(() => () => live.current?.cancel(), [])
  const player = useRef<HTMLAudioElement | null>(null)
  const play = (id: string) => {
    player.current?.pause()
    const url = URL.createObjectURL(soundFile(id))
    player.current = new Audio(url)
    player.current.onended = () => URL.revokeObjectURL(url)
    void player.current.play()
  }
  return (
    <>
      <FileButton accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac" multiple className="btn wide" onFiles={(f) => void addToVideo(f)}><Music2 />Müzik veya ses ekle</FileButton>
      {rec ? (
        <button className="btn wide recording" onClick={() => rec.stop()}><Square />Kaydı bitir<i style={{ transform: `scaleX(${Math.min(1, level * 1.6)})` }} /></button>
      ) : (
        <button className="btn wide" onClick={() => void record(setLevel, () => setRec(null)).then(setRec)}><Mic />Sesini kaydet</button>
      )}
      <h3>Ses efektleri</h3>
      <ul className="sounds">
        {SOUNDS.map((s) => (
          <li key={s.id}>
            <button className="btn icon" onClick={() => play(s.id)} aria-label={`${s.name} sesini dinle`}><CirclePlay /></button>
            <button className="sound-add" onClick={() => void addSound(s.id)} aria-label={`${s.name} sesini ekle`}><span>{s.name}</span><Plus /></button>
          </li>
        ))}
      </ul>
    </>
  )
}

const TEXT_SIZE: [number, number] = [220, 110]
function TextLib({ video }: { video: boolean }) {
  const [captions, setCaptions] = useState(false)
  const fonts = useStyleFonts()
  return (
    <>
      <button className="btn wide" onClick={() => addStyledText('golgeli')}><Plus />Yazı ekle</button>
      {video && <button className="btn wide" onClick={() => setCaptions(true)}><Captions />Otomatik altyazı</button>}
      {captions && <CaptionDialog onClose={() => setCaptions(false)} />}
      <div className="tiles two dark" role="group" aria-label="Yazı stilleri">
        {TEXT_STYLES.map((p) => (
          <button key={p.id} onClick={() => addStyledText(p.id)} aria-label={`${p.name} yazı ekle`}>
            <Preview size={TEXT_SIZE} still={0} seconds={9} deps={[fonts]} draw={(ctx) => styleSample(ctx, p.id, p.name)} />
          </button>
        ))}
      </div>
    </>
  )
}
export function styleSample(ctx: CanvasRenderingContext2D, id: string, name: string) {
  const t = { ...newText(), text: name, size: 0.3 }
  applyStyle(t, id)
  const [w, h] = [ctx.canvas.width, ctx.canvas.height]
  ctx.font = `400 ${t.size * h}px "${t.font}"`
  ctx.letterSpacing = `${t.spacing * t.size * h}px`
  t.size *= Math.min(1.1, (w * 0.76) / ctx.measureText(t.upper ? name.toLocaleUpperCase('tr') : name).width)
  drawText(ctx, w, h, t)
}
export function useStyleFonts() {
  const [n, setN] = useState(0)
  useEffect(() => {
    void loadFonts(TEXT_STYLES.map((p) => ({ font: p.font, text: p.name }))).then(() => setN(1))
  }, [])
  return n
}

function MovingStickers() {
  const job = useStore((s) => !!s.job)
  return (
    <>
      <div className="emoji">
        {MOVING.map(([code, icon, name]) => <button key={code} disabled={job} onClick={() => void addMoving(code, name)} aria-label={`Hareketli ${name} ekle`} title={name}>{icon}</button>)}
      </div>
      <FileButton accept=".json" multiple className="btn wide" onFiles={(f) => void addOverlayFiles(f)}><Plus />After Effects animasyonu (Lottie)</FileButton>
      <p className="hint">Hareketli çıkartmalar: Google Noto Animated Emoji, CC BY 4.0.</p>
    </>
  )
}

function StickerLib({ video }: { video: boolean }) {
  const [color, setColor] = useState('#d6281f')
  const [link, setLink] = useState('')
  return (
    <>
      {video && (
        <>
          <h3>Hareketli</h3>
          <MovingStickers />
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (link.trim()) void addQr(link.trim()).then(() => setLink('')) }}>
            <input type="text" aria-label="QR kodun bağlantısı veya metni" placeholder="QR kod için bağlantı" value={link} onChange={(e) => setLink(e.target.value)} />
            <button className="btn" disabled={!link.trim()}><QrCode />Ekle</button>
          </form>
          <h3>Yüz, plaka veya adres gizle</h3>
          <div className="row">
            <button className="btn" onClick={() => void addHider('daire', 'blur')}><EyeOff />Bulanık daire</button>
            <button className="btn" onClick={() => void addHider('kutu', 'pixel')}><EyeOff />Mozaik kutu</button>
          </div>
          <p className="hint">Alanı gizlenecek yerin üstüne taşı. Yer değiştiriyorsa anahtar karelerle peşinden götür.</p>
        </>
      )}
      <h3>Şekiller</h3>
      <Swatches value={color} onPick={setColor} onDrag={setColor} label="Şekil rengi" />
      <div className="tiles four" role="group" aria-label="Şekiller">
        {SHAPES.map((s) => <button key={s.id} onClick={() => void addShape(s.id, color)} aria-label={`${s.name} ekle`} title={s.name}><img src={shapeUrl(s.id, color)} alt="" draggable={false} /></button>)}
      </div>
      {STICKERS.map(([name, all]) => (
        <div key={name}>
          <h3>{name}</h3>
          <div className="emoji">
            {[...new Intl.Segmenter('tr', { granularity: 'grapheme' }).segment(all)].map(({ segment }) => <button key={segment} onClick={() => addSticker(segment)} aria-label={`${segment} ekle`}>{segment}</button>)}
          </div>
        </div>
      ))}
    </>
  )
}

function LayerLib({ photo }: { photo: PhotoDoc }) {
  const { media, itemId } = useStore()
  return (
    <>
      <FileButton accept="image/*" multiple className="btn wide" onFiles={(f) => void addOverlayFiles(f)}><Plus />Fotoğrafı katman yap</FileButton>
      <button className="btn wide" onClick={() => void addAdjust()}><SlidersHorizontal />Ayar katmanı ekle</button>
      {!photo.layers.length && <p className="hint">Katmanlar üst üste durur; her birinin karışımı, maskesi, rengi ve saydamlığı ayrıdır. Ayar katmanı altındaki her şeyin rengini değiştirir.</p>}
      <ul className="layers">
        {[...photo.layers].reverse().map((o) => (
          <li key={o.id}>
            <button aria-pressed={o.id === itemId} onClick={() => useStore.setState({ itemId: o.id, textId: null })}>
              <img src={media[o.mediaId]?.strip[0]} alt="" draggable={false} /><span>{media[o.mediaId]?.name.replace(/\.[^.]+$/, '')}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

function DrawLib({ photo }: { photo: PhotoDoc }) {
  const { kind, color, size, source } = useBrush()
  const fix = kind === 'heal' || kind === 'clone'
  const n = photo.strokes.length
  return (
    <>
      <Choice
        label="Düzeltme" value={kind} onChange={(v) => useBrush.setState({ kind: v })}
        options={[{ value: 'heal', label: 'Leke sil' }, { value: 'clone', label: 'Klonla' }]}
      />
      <Choice
        label="Çizim" value={kind} onChange={(v) => useBrush.setState({ kind: v })}
        options={[{ value: 'pen', label: 'Kalem' }, { value: 'marker', label: 'Fosforlu' }, { value: 'neon', label: 'Neon' }, { value: 'pixel', label: 'Mozaik' }]}
      />
      {fix ? <p className="hint">{kind === 'heal' ? 'Lekenin, sivilcenin veya telin üstünü boya. Yerine çevresindeki benzer doku gelir.' : source ? 'Kaynak seçildi, şimdi boya. Yeni kaynak için Alt tuşuyla tıkla.' : 'Önce Alt tuşuna basıp kopyalanacak yere tıkla, sonra boya.'}</p>
        : kind === 'pixel' ? <p className="hint">Yüz, plaka veya adresin üstünü boya, altındaki okunmaz olur.</p>
        : <Swatches label="Kalem rengi" value={color} onPick={(v) => useBrush.setState({ color: v })} onDrag={(v) => useBrush.setState({ color: v })} />}
      <Slider label="Kalınlık" value={size} min={2} max={150} reset={14} onChange={(v) => useBrush.setState({ size: v })} />
      {!fix && <p className="hint">Fotoğrafın üstünde basılı tutup çiz.</p>}
      {n > 0 && (
        <div className="row">
          <button className="btn" onClick={() => editPhoto(null, (p) => { p.strokes.pop() })}><Undo2 />Sonuncuyu sil</button>
          <button className="btn" onClick={() => editPhoto(null, (p) => { p.strokes = [] })}>Hepsini temizle</button>
        </div>
      )}
    </>
  )
}

const groups = <T extends { group: string }>(l: T[]) => [...new Set(l.map((x) => x.group))].map((g) => [g, l.filter((x) => x.group === g)] as const)

function FrameLib({ frame }: { frame: Border }) {
  const { doc } = useStore()
  const [thumb] = useThumbs([doc.mode === 'photo' ? doc.photo?.mediaId : doc.video?.clips[0]?.mediaId])
  const paint = (key: string | null) => (color: string) => frame && setFrame(key, { ...frame, color })
  return (
    <>
      {frame ? (
        <>
          <Swatches label="Çerçeve rengi" value={frame.color} onPick={paint(null)} onDrag={paint('frame-color')} />
          <button className="btn wide" onClick={() => setFrame(null, null)}>Çerçeveyi kaldır</button>
        </>
      ) : <p className="hint">Çerçeve {doc.mode === 'photo' ? 'fotoğrafın' : 'videonun'} tamamını sarar, yazılar üstünde kalır.</p>}
      {doc.mode === 'video' && doc.video && <ProgressBar bar={doc.video.bar} />}
      {groups(FRAMES).map(([g, list]) => (
        <div key={g}>
          <h3>{g}</h3>
          <div className="tiles" role="group" aria-label={g}>
            {list.map((f) => (
              <button key={f.id} aria-pressed={frame?.id === f.id} onClick={() => setFrame(null, frame?.id === f.id ? null : { id: f.id, color: f.color })}>
                <span className="shot">
                  <Preview still={0} seconds={1} deps={[thumb]} draw={(ctx) => { ctx.drawImage(thumb, 0, 0); drawBorder(ctx, f) }} />
                  {frame?.id === f.id && <Mark />}
                </span>
                <span>{f.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  )
}

function ProgressBar({ bar }: { bar: Bar }) {
  const set = (key: string | null, b: Bar) => editVideo(key, (v) => { v.bar = b })
  return (
    <>
      <Choice label="İlerleme çubuğu" value={!bar ? 'yok' : bar.top ? 'ust' : 'alt'} onChange={(v) => set(null, v === 'yok' ? null : { color: '#d6281f', size: 0.014, ...bar, top: v === 'ust' })} options={[{ value: 'yok', label: 'Yok' }, { value: 'ust', label: 'Üstte' }, { value: 'alt', label: 'Altta' }]} />
      {bar && (
        <>
          <Swatches label="Çubuk rengi" value={bar.color} onPick={(color) => set(null, { ...bar, color })} onDrag={(color) => set('bar-color', { ...bar, color })} />
          <Slider label="Çubuk kalınlığı" value={Math.round(bar.size * 1000)} min={4} max={50} reset={14} onChange={(v) => set('bar-size', { ...bar, size: v / 1000 })} />
        </>
      )}
    </>
  )
}

function EffectLib() {
  const { doc } = useStore()
  // Seçim değişince yeniden okunur.
  useStore((s) => s.itemId)
  const under = useStore(() => (doc.mode === 'video' ? target()?.id : null))
  const item = target() ?? (doc.mode === 'photo' ? doc.photo : null)
  const [thumb] = useThumbs([item?.mediaId])
  if (!item) return <p className="hint">Önce videoya bir klip ekle.</p>
  const on = (id: string): Effect | undefined => item.effects.find((e) => e.id === id)
  return (
    <div key={under} className="stack">
      {doc.mode === 'video' && <button className="btn wide" title="Altındaki bütün kliplere birden uygulanan renk ve efekt" onClick={() => void addAdjust()}><SlidersHorizontal />Ayar katmanı ekle</button>}
      {item.effects.map((e) => (
        <Slider key={e.id} label={EFFECTS.find((x) => x.id === e.id)?.name ?? e.id} value={e.amount} min={0} max={100} reset={60} format={(v) => `%${v}`} onChange={(v) => setEffect(`fx-${e.id}`, e.id, v)} />
      ))}
      {item.effects.length > 0 && <button className="btn wide" onClick={() => (doc.mode === 'photo' && !target() ? editPhoto(null, (p) => { p.effects = [] }) : editTarget(null, (c) => { c.effects = [] }))}>Efektleri kaldır</button>}
      {groups(EFFECTS).map(([g, list]) => (
        <div key={g}>
          <h3>{g}</h3>
          <div className="tiles" role="group" aria-label={g}>
            {list.map((e) => (
              <button key={e.id} aria-pressed={!!on(e.id)} onClick={() => setEffect(null, e.id, on(e.id) ? null : 60)}>
                <span className="shot">
                  <Preview still={0.73} seconds={4} deps={[thumb]} draw={(ctx, t) => ctx.drawImage(fx().apply(thumb, { effects: [{ id: e.id, amount: 65 }] }, t), 0, 0)} />
                  {on(e.id) && <Mark />}
                </span>
                <span>{e.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function TransitionLib({ video }: { video: VideoDoc }) {
  useStore((s) => s.itemId)
  useStore((s) => (s.playing ? 0 : s.time))
  const clip = cutClip()
  const i = video.clips.findIndex((c) => c.id === clip?.id)
  const [a, b] = useThumbs([video.clips[i - 1]?.mediaId, clip?.mediaId])
  if (!clip) return <p className="hint">Geçiş, iki klibin arasına konur. Videoya en az iki klip ekle.</p>
  const { kind, duration } = clip.transition
  return (
    <>
      <p className="hint">{i}. ve {i + 1}. klibin arasına konur.</p>
      {kind !== 'none' && (
        <>
          <Slider label="Geçiş süresi" value={duration} min={0.1} max={2} step={0.1} reset={0.6} format={(v) => `${v.toLocaleString('tr')} sn`} onChange={(v) => editClip(`tr-${clip.id}`, clip.id, (c) => { c.transition.duration = v })} />
          <div className="row">
            <button className="btn" onClick={() => setTransition('none')}>Geçişi kaldır</button>
            {video.clips.length > 2 && <button className="btn" onClick={transitionEverywhere}>Hepsine uygula</button>}
          </div>
        </>
      )}
      {groups(TRANSITIONS).map(([g, list]) => (
        <div key={g}>
          <h3>{g}</h3>
          <div className="tiles" role="group" aria-label={g}>
            {list.map((t) => (
              <button key={t.id} aria-pressed={kind === t.id} onClick={() => setTransition(t.id)}>
                <span className="shot">
                  <Preview still={0.62} seconds={1.6} deps={[a, b]} draw={(ctx, s) => ctx.drawImage(fx().transition(t.id, a, b, Math.min(1, Math.max(0, (s - 0.2) / 1)), ...THUMB), 0, 0)} />
                  {kind === t.id && <Mark />}
                </span>
                <span>{t.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  )
}

function FilterLib() {
  const { doc, media } = useStore()
  useStore((s) => s.itemId)
  useStore(() => (doc.mode === 'video' ? target()?.id : null))
  const item = target() ?? (doc.mode === 'photo' ? doc.photo : null)
  const m = item && media[item.mediaId]
  if (!m) return <p className="hint">{item ? 'Sahne hazırlanıyor.' : 'Önce videoya bir klip ekle.'}</p>
  const change = (key: string | null, fn: (l: Look) => void) => (doc.mode === 'photo' && !target() ? editPhoto(key, (p) => fn(p.look)) : editTarget(key, (c) => fn(c.look)))
  return (
    <>
      <ContactSheet media={m} look={item.look} onChange={change} />
      {doc.video && doc.mode === 'video' && doc.video.clips.length > 1 && (
        <button className="btn wide" onClick={() => editVideo(null, (d) => { for (const c of d.clips) c.look = structuredClone(item.look) })}>Bu görünümü tüm kliplere uygula</button>
      )}
    </>
  )
}
