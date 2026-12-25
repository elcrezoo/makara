import { Activity, Crosshair, AudioWaveform, ClipboardPaste, Copy, Rewind, ArrowDown, ArrowUp, Diamond, Eraser, Ear, FlipHorizontal2, Layers, RotateCw, Scissors, Snowflake, SkipBack, SkipForward, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import {
  beatTimes, clipToOverlay, cutToBeats, detachAudio, editTarget, freeze, isOverlay, markBeats, overlayToClip, removeBackground, reorderOverlay, startOfItem, target, speedRamp, copyStyle, pasteStyle, removeSilence, reverseItem, styleAllTexts, useCopied, trackItem } from '../actions'
import { ANIMS, LOOPS } from '../engine/anim'
import { TRANSITIONS } from '../engine/glsl'
import type { Media } from '../engine/media'
import { FONTS } from '../engine/text'
import { TEXT_STYLES, applyStyle } from '../engine/textStyles'
import { VOICES } from '../engine/voices'
import { addKey, keyAt, kindOfItem, lengthOfItem, removeKey, setKeyed, valueAt, type Keyed } from '../keys'
import {
  clamp, type AudioItem, type Backdrop, type Blend, type Eq, type PhotoDoc, type Clip, type Ease, type Fit, type Look, type Mask, type Motion, type Overlay, type TextLayer, type VideoDoc,
} from '../model'
import { deleteSelected, editAudio, editClip, editOverlay, editPhoto, editText, editVideo, findItem, importOne, layersOf, textsOf, useStore, type Tab } from '../store'
import { formatTime, itemLength, overlayEnd, videoLength, RAMPS } from '../timeline'
import { Choice, FileButton, Select, Slider, Swatches } from './controls'
import { AdjustPanel } from './Panels'
import { SceneSettings } from './ScenePanel'

const NAMES: Record<Tab, string> = { main: 'Temel', color: 'Renk', motion: 'Animasyon', cutout: 'Kesme', style: 'Stil', scene: 'Sahne' }
const percent = (v: number) => `%${v}`
const seconds = (v: number) => `${v.toLocaleString('tr')} sn`

export function Inspector() {
  const { doc, tab, itemId, textId, media } = useStore()
  const v = doc.mode === 'video' ? doc.video! : null
  const text = textsOf(doc).find((t) => t.id === textId)
  const audio = v?.audio.find((a) => a.id === itemId)
  const item = !audio && (doc.mode === 'photo' ? layersOf(doc).some((o) => o.id === itemId) : findItem(v, itemId)) ? target() : null
  const scene = item && v?.scenes[item.mediaId]
  const m = item && media[item.mediaId]

  let title = 'Fotoğraf'
  let tabs: Tab[] = []
  if (text) { title = 'Yazı'; tabs = v ? ['main', 'style', 'motion'] : ['main', 'style'] }
  else if (audio) title = media[audio.mediaId]?.name ?? 'Ses'
  else if (item) {
    title = scene?.name ?? m?.name.replace(/\.\w{2,4}$/, '') ?? 'Klip'
    tabs = [...(scene ? ['scene' as const] : []), 'main', 'color', ...(v ? ['motion' as const] : []), 'cutout']
  } else if (v) title = 'Video'
  else tabs = ['main', 'cutout']
  const active = tabs.includes(tab) ? tab : tabs[0]

  let body: ReactNode
  if (text) body = <TextSettings key={text.id} t={text} video={v} tab={active} />
  else if (audio) body = <AudioSettings item={audio} media={media[audio.mediaId]} video={v!} />
  else if (item && active === 'scene') body = <SceneSettings video={v!} scene={scene!} />
  else if (item && !m) body = <p className="hint">Sahne hazırlanıyor.</p>
  else if (item && active === 'color') body = <Color look={item.look} video={v} />
  else if (item && active === 'motion') body = <MotionSettings item={item} first={item.id === v!.clips[0]?.id} />
  else if (item && active === 'cutout') body = <Cutout item={item} image={item.kind === 'image'} />
  else if (item) body = isOverlay(item) ? <OverlaySettings item={item} media={m!} video={v} /> : <ClipSettings clip={item} media={m!} many={v!.clips.length > 1} />
  else if (v) body = <VideoSettings video={v} />
  else if (active === 'cutout') body = <PhotoCutout photo={doc.photo!} />
  else body = <AdjustPanel look={doc.photo!.look} onChange={(key, fn) => editPhoto(key, (p) => fn(p.look))} />

  return (
    <aside className="inspector" aria-label="Ayarlar">
      <h2>{title}</h2>
      {tabs.length > 1 && (
        <nav role="tablist" aria-label="Ayar sekmeleri">
          {tabs.map((t) => <button key={t} role="tab" aria-selected={t === active} onClick={() => useStore.setState({ tab: t })}>{NAMES[t]}</button>)}
        </nav>
      )}
      <div className="panel" role="tabpanel" aria-label={active ? NAMES[active] : title}>{body}</div>
    </aside>
  )
}

function VideoSettings({ video }: { video: VideoDoc }) {
  return (
    <>
<p>{video.clips.length + video.overlays.length} görüntü, {video.texts.length} yazı, {video.audio.length} ses. Süre {formatTime(videoLength(video))}.</p>
      <p className="hint">Soldaki kitaplıktan dosya, yazı veya sahne ekle. Bir öğeye dokununca ayarları burada açılır.</p>
    </>
  )
}

const StyleCopy = ({ kind }: { kind: 'text' | 'item' }) => {
  const has = useCopied((s) => !!s[kind])
  return (
    <div className="row">
      <button className="btn" title="Ctrl+Shift+C" onClick={copyStyle}><Copy />Stili kopyala</button>
      <button className="btn" title="Ctrl+Shift+V" disabled={!has} onClick={pasteStyle}><ClipboardPaste />Stili yapıştır</button>
    </div>
  )
}

function Color({ look, video }: { look: Look; video: VideoDoc | null }) {
  return (
    <>
      <StyleCopy kind="item" />
      {look.filter !== 'none' && <Slider label="Filtre gücü" value={look.amount} min={0} max={100} reset={100} onChange={(v) => editTarget('amount', (c) => { c.look.amount = v })} />}
      <AdjustPanel
        look={look} onChange={(key, fn) => editTarget(key, (c) => fn(c.look))}
        onAll={video && video.clips.length > 1 ? () => editVideo(null, (d) => { for (const c of d.clips) c.look = structuredClone(look) }) : undefined}
      />
    </>
  )
}

// --- Anahtar kareler --------------------------------------------------------------

const EASES: { id: Ease; name: string }[] = [{ id: 'smooth', name: 'Yumuşak' }, { id: 'linear', name: 'Sabit hız' }, { id: 'out', name: 'Yavaşlayarak' }, { id: 'in', name: 'Hızlanarak' }, { id: 'back', name: 'Hafif taşarak' }, { id: 'elastic', name: 'Yaylanarak' }, { id: 'bounce', name: 'Zıplayarak' }, { id: 'hold', name: 'Bekleyip atla' }]

/** Öğenin oynatma çizgisindeki değerleri ve onları değiştiren işlev. */
function useKeyed<T extends Keyed>(item: T, change: (key: string | null, fn: (x: T) => void) => void) {
  const start = startOfItem(item.id)
  const at = useStore((s) => clamp((item.keys.length || !s.playing ? s.time : 0) - start, 0, lengthOfItem(item)))
  return {
    at, now: valueAt(item, at),
    set: (name: string, props: Record<string, number>) => change(`${name}-${item.keys.length ? Math.round(at * 50) : ''}`, (x) => setKeyed(x, at, props)),
    change,
  }
}

function KeyBar<T extends Keyed>({ item, at, change }: { item: T; at: number; change: (key: string | null, fn: (x: T) => void) => void }) {
  const here = keyAt(item, at)
  const start = startOfItem(item.id)
  const go = (t: number | undefined) => t !== undefined && useStore.setState({ playing: false, time: start + t })
  const before = item.keys.findLast((k) => k.t < at - 0.02)
  const after = item.keys.find((k) => k.t > at + 0.02)
  const active = item.keys.findLast((k) => k.t <= at + 0.02)
  return (
    <div className="keys" role="group" aria-label="Anahtar kareler">
      <div className="row">
        <button className="btn icon" disabled={!before} onClick={() => go(before?.t)} aria-label="Önceki anahtar kare"><SkipBack /></button>
        <button className="btn" aria-pressed={!!here} title="K tuşu" onClick={() => change(null, (x) => (here ? removeKey(x, at) : addKey(x, at)))}><Diamond />{here ? 'Kareyi kaldır' : 'Anahtar kare ekle'}</button>
        <button className="btn icon" disabled={!after} onClick={() => go(after?.t)} aria-label="Sonraki anahtar kare"><SkipForward /></button>
      </div>
      {!item.keys.length ? <p className="hint">Hareket için bir kare ekle, zamanı ilerlet ve değerleri değiştir. Aradaki hareket kendiliğinden oluşur.</p>
        : active && after && <Select label="Sonraki kareye geçiş" value={active.ease} options={EASES} onChange={(v) => change(null, (x) => { const k = x.keys.find((q) => q.t === active.t); if (k) k.ease = v })} />}
    </div>
  )
}

/** Klavyedeki K tuşu: seçili öğeye anahtar kare koyar veya kaldırır. */
export function toggleKey() {
  const { doc, textId, time } = useStore.getState()
  if (doc.mode !== 'video') return
  const run = (x: Keyed) => {
    const at = clamp(time - startOfItem(x.id), 0, lengthOfItem(x))
    if (keyAt(x, at)) removeKey(x, at)
    else {
      if (kindOfItem(x) === 'clip') (x as Clip).fit = 'cover'
      addKey(x, at)
    }
  }
  if (textId) editText(null, textId, run)
  else editTarget(null, run)
}

const BANDS = ['Kalın sesler', 'Orta sesler', 'İnce sesler']
const Equalizer = ({ eq = [0, 0, 0], onChange }: { eq?: Eq; onChange: (key: string, eq: Eq) => void }) => (
  <details>
    <summary>Dengeleyici</summary>
    {BANDS.map((name, i) => <Slider key={name} label={name} value={eq[i]} min={-18} max={18} format={(v) => `${v > 0 ? '+' : ''}${v} dB`} onChange={(v) => onChange(`eq-${i}`, eq.map((x, k) => (k === i ? v : x)) as Eq)} />)}
  </details>
)

/** Fotoğrafın arka planını silme ve yerine başka bir şey koyma. */
function PhotoCutout({ photo }: { photo: PhotoDoc }) {
  const job = useStore((s) => !!s.job)
  const b = photo.backdrop
  const set = (key: string | null, v: Backdrop) => editPhoto(key, (p) => { p.backdrop = v })
  const kind = !b ? 'yok' : b.mediaId ? (b.blur ? 'bulanik' : 'foto') : b.colors.length > 1 ? 'gecis' : 'renk'
  const kinds = [{ value: 'yok', label: 'Saydam' }, { value: 'renk', label: 'Renk' }, { value: 'gecis', label: 'Geçişli' }, ...(photo.original ? [{ value: 'bulanik', label: 'Kendi arkası, bulanık' }] : []), ...(kind === 'foto' ? [{ value: 'foto', label: 'Fotoğraf' }] : [])]
  return (
    <>
      <button className="btn wide" disabled={job} onClick={() => void removeBackground()}><Eraser />Arka planı sil</button>
      <p className="hint">Fotoğraf bu cihazda işlenir. 44 MB'lık model ilk kullanımda indirilir.</p>
      <Choice
        label="Yeni arka plan" value={kind} options={kinds}
        onChange={(v) => set(null, v === 'yok' ? null : v === 'renk' ? { colors: ['#ffffff'] } : v === 'gecis' ? { colors: ['#1fd1c2', '#2b3a8c'] } : v === 'bulanik' ? { colors: [], mediaId: photo.original, blur: 1 } : b)}
      />
      {(kind === 'renk' || kind === 'gecis') && b!.colors.map((c, i) => {
        const put = (key: string | null) => (v: string) => set(key, { colors: b!.colors.map((x, k) => (k === i ? v : x)) })
        return <Swatches key={i} label={kind === 'renk' ? 'Renk' : i ? 'Alttaki renk' : 'Üstteki renk'} value={c} onPick={put(null)} onDrag={put(`back-${i}`)} />
      })}
      <FileButton accept="image/*" className="btn wide" onFiles={async ([f]) => { const m = await importOne(f); if (m?.kind === 'image') set(null, { colors: [], mediaId: m.id }) }}>Arkaya fotoğraf koy</FileButton>
    </>
  )
}

// --- Klip ve katman -----------------------------------------------------------------

type Edit<T> = (key: string | null, fn: (x: T) => void) => void
const SPEEDS = [0.25, 0.5, 1, 1.5, 2, 4]

function Playback({ item, media, upd }: { item: Clip | Overlay; media: Media; upd: Edit<Clip | Overlay> }) {
  const job = useStore((s) => !!s.job)
  if (item.kind === 'image') return <Slider label="Süre" value={itemLength(item)} min={0.5} max={20} step={0.1} reset={4} format={formatTime} onChange={(v) => upd('length', (c) => { c.in = 0; c.out = v })} />
  return (
    <>
      <Choice label="Hız" value={item.speed} options={SPEEDS.map((v) => ({ value: v, label: `${v.toLocaleString('tr')}x` }))} onChange={(v) => upd(null, (c) => { c.speed = v })} />
      {'fit' in item && (
        <div className="choice" role="group" aria-label="Hız eğrisi">
          <span className="choice-label">Hız eğrisi, klibi hızları farklı parçalara böler</span>
          <div className="segments">{RAMPS.map((r) => <button key={r.id} onClick={() => speedRamp(item.id, r.id)}>{r.name}</button>)}</div>
        </div>
      )}
      {!media.sceneKey && <button className="btn wide" disabled={job} onClick={() => void reverseItem(item.id)}><Rewind />Tersten oynat</button>}
      {media.hasAudio && (
        <>
          {'fit' in item && <button className="btn wide" onClick={() => void removeSilence(item.id)}><AudioWaveform />Sessiz yerleri kes</button>}
          <Slider label="Ses" value={Math.round(item.volume * 100)} min={0} max={200} reset={100} format={percent} onChange={(v) => upd('volume', (c) => { c.volume = v / 100 })} />
          <Select label="Ses efekti" value={item.voice} options={VOICES} onChange={(v) => upd(null, (c) => { c.voice = v })} />
          <Equalizer eq={item.eq} onChange={(key, eq) => upd(key, (c) => { c.eq = eq })} />
          <button className="btn wide" disabled={!item.volume} onClick={() => detachAudio(item.id)}><Ear />Sesi ayır</button>
        </>
      )}
    </>
  )
}

const Turn = ({ item, upd }: { item: Clip | Overlay; upd: Edit<Clip | Overlay> }) => (
  <div className="row">
    <button className="btn" onClick={() => upd(null, (c) => { c.quarter = ((c.quarter + 1) % 4) as Clip['quarter'] })}><RotateCw />Döndür</button>
    <button className="btn" aria-pressed={item.flipH} onClick={() => upd(null, (c) => { c.flipH = !c.flipH })}><FlipHorizontal2 />Yatay çevir</button>
  </div>
)

const FITS: { value: Fit; label: string; title: string }[] = [
  { value: 'blur', label: 'Bulanık kenar', title: 'Tamamı görünür, boşluklar bulanık görüntüyle dolar' },
  { value: 'contain', label: 'Siyah kenar', title: 'Tamamı görünür, boşluklar siyah kalır' },
  { value: 'cover', label: 'Doldur', title: 'Kareyi doldurur, taşan kısım kesilir' },
]

function ClipSettings({ clip, media, many }: { clip: Clip; media: Media; many: boolean }) {
  const upd: Edit<Clip> = (key, fn) => editClip(key && `${key}-${clip.id}`, clip.id, fn)
  const k = useKeyed(clip, upd)
  return (
    <>
      <Playback item={clip} media={media} upd={upd as never} />
      <Choice label="Kareye yerleşim" value={clip.fit} options={FITS} onChange={(v) => upd(null, (c) => { c.fit = v; if (v !== 'cover') c.keys = [] })} />
      {clip.fit === 'cover' && (
        <>
          <Slider label="Yakınlaştır" value={Math.round(k.now.zoom * 100)} min={100} max={400} reset={100} format={percent} onChange={(v) => k.set('zoom', { zoom: v / 100 })} />
          <Slider label="Yatay konum" value={Math.round(k.now.focusX * 100)} min={0} max={100} reset={50} onChange={(v) => k.set('fx', { focusX: v / 100 })} />
          <Slider label="Dikey konum" value={Math.round(k.now.focusY * 100)} min={0} max={100} reset={50} onChange={(v) => k.set('fy', { focusY: v / 100 })} />
          <KeyBar item={clip} at={k.at} change={upd} />
        </>
      )}
      <Turn item={clip} upd={upd as never} />
      <div className="row">
        {clip.kind === 'video' && <button className="btn" onClick={() => void freeze()}><Snowflake />Kareyi dondur</button>}
        {many && <button className="btn" onClick={() => clipToOverlay(clip.id)}><Layers />Üst katmana al</button>}
      </div>
    </>
  )
}

const BLENDS: { id: Blend; name: string }[] = [
  { id: 'normal', name: 'Normal' }, { id: 'screen', name: 'Ekran' }, { id: 'multiply', name: 'Çarpma' }, { id: 'overlay', name: 'Kaplama' }, { id: 'lighten', name: 'Açık olan' },
  { id: 'darken', name: 'Koyu olan' }, { id: 'add', name: 'Topla' }, { id: 'difference', name: 'Fark' }, { id: 'blur', name: 'Altını bulanıklaştır' }, { id: 'pixel', name: 'Altını mozaikle' }, { id: 'adjust', name: 'Ayar katmanı' },
]

function OverlaySettings({ item, media, video }: { item: Overlay; media: Media; video: VideoDoc | null }) {
  const upd: Edit<Overlay> = (key, fn) => editOverlay(key && `${key}-${item.id}`, item.id, fn)
  const k = useKeyed(item, upd)
  const job = useStore((s) => !!s.job)
  const layers = useStore((s) => layersOf(s.doc))
  const i = layers.indexOf(item)
  return (
    <>
      <Slider label="Boyut" value={Math.round(k.now.scale * 100)} min={5} max={300} reset={50} format={percent} onChange={(v) => k.set('scale', { scale: v / 100 })} />
      <Slider label="Döndürme" value={Math.round(k.now.rotation)} min={-180} max={180} format={(v) => `${v}°`} onChange={(v) => k.set('rot', { rotation: v })} />
      <Slider label="Saydamlık" value={Math.round((1 - k.now.opacity) * 100)} min={0} max={100} format={percent} onChange={(v) => k.set('op', { opacity: 1 - v / 100 })} />
      {video && <KeyBar item={item} at={k.at} change={upd} />}
      {video && <TrackButton id={item.id} disabled={job} />}
      <Select label="Karışım" value={item.blend} options={BLENDS} onChange={(v) => upd(null, (o) => { o.blend = v })} />
      {video && <Playback item={item} media={media} upd={upd as never} />}
      <Turn item={item} upd={upd as never} />
      <div className="row">
        <button className="btn" onClick={() => k.set('center', { x: 0.5, y: 0.5 })}>Ortala</button>
        <button className="btn" onClick={() => k.set('fill', { x: 0.5, y: 0.5, scale: 1, rotation: 0 })}>Kareye sığdır</button>
      </div>
      <div className="row">
        <button className="btn" disabled={i === layers.length - 1} onClick={() => reorderOverlay(item.id, 1)}><ArrowUp />Öne al</button>
        <button className="btn" disabled={i === 0} onClick={() => reorderOverlay(item.id, -1)}><ArrowDown />Arkaya al</button>
      </div>
      {video ? <button className="btn wide" onClick={() => overlayToClip(item.id)}>Ana sıraya al</button>
        : <button className="btn wide" onClick={deleteSelected}><Trash2 />Katmanı sil</button>}
    </>
  )
}

const TrackButton = ({ id, disabled }: { id: string; disabled: boolean }) => (
  <button className="btn wide" disabled={disabled} title="Oynatma çizgisinden başlayarak, altında duran nesnenin peşinden gider" onClick={() => void trackItem(id)}><Crosshair />Altındakini takip et</button>
)

const MOTIONS: { value: Motion; label: string }[] = [
  { value: 'none', label: 'Yok' }, { value: 'in', label: 'Yakınlaş' }, { value: 'out', label: 'Uzaklaş' }, { value: 'left', label: 'Sola' }, { value: 'right', label: 'Sağa' },
]
const VISUAL_ANIMS = ANIMS.filter((a) => !a.text).map((a) => ({ value: a.id, label: a.name }))

function MotionSettings({ item, first }: { item: Clip | Overlay; first: boolean }) {
  if (isOverlay(item)) {
    const upd = (fn: (o: Overlay) => void) => editOverlay(null, item.id, fn)
    return (
      <>
        <Choice label="Giriş" value={item.enter} options={VISUAL_ANIMS} onChange={(v) => { upd((o) => { o.enter = v }); replay(item.start) }} />
        <Choice label="Çıkış" value={item.exit} options={VISUAL_ANIMS} onChange={(v) => { upd((o) => { o.exit = v }); replay(overlayEnd(item) - 0.8) }} />
      </>
    )
  }
  const name = TRANSITIONS.find((t) => t.id === item.transition.kind)?.name
  return (
    <>
      <Choice label="Kamera hareketi" value={item.motion} options={MOTIONS} onChange={(v) => editClip(null, item.id, (c) => { c.motion = v })} />
      {!first && <button className="btn wide" onClick={() => useStore.setState({ lib: 'transition', pane: 'lib' })}>{name ? `Geçiş: ${name}` : 'Geçiş seç'}</button>}
    </>
  )
}
const replay = (time: number) => useStore.setState({ time: Math.max(0, time), playing: true })

// --- Yeşil perde, maske, arka plan ---------------------------------------------------

const MASKS: { value: Mask['kind']; label: string }[] = [
  { value: 'none', label: 'Yok' }, { value: 'circle', label: 'Daire' }, { value: 'rect', label: 'Dikdörtgen' }, { value: 'split', label: 'Yarım' }, { value: 'band', label: 'Şerit' }, { value: 'heart', label: 'Kalp' }, { value: 'star', label: 'Yıldız' },
]
const KEYS = [['#00d040', 'Yeşil'], ['#0050ff', 'Mavi']] as const

function Cutout({ item, image }: { item: Clip | Overlay; image: boolean }) {
  const { chroma: c, mask: m } = item
  const job = useStore((s) => !!s.job)
  const chroma = (key: string | null, p: Partial<Clip['chroma']>) => editTarget(key, (x) => { Object.assign(x.chroma, p) })
  const mask = (key: string | null, p: Partial<Mask>) => editTarget(key, (x) => { Object.assign(x.mask, p) })
  return (
    <>
      {image && (
        <>
          <button className="btn wide" disabled={job} onClick={() => void removeBackground()}><Eraser />Arka planı sil</button>
          <p className="hint">Fotoğraf bu cihazda işlenir. 44 MB'lık model ilk kullanımda indirilir.</p>
        </>
      )}
      <Choice
        label="Renkli perdeyi sil" value={c.on ? c.color : ''} options={[{ value: '', label: 'Kapalı' }, ...KEYS.map(([value, label]) => ({ value: value as string, label }))]}
        onChange={(v) => chroma(null, v ? { on: true, color: v } : { on: false })}
      />
      {c.on && (
        <>
          <Swatches label="Silinecek renk" value={c.color} onPick={(v) => chroma(null, { color: v })} onDrag={(v) => chroma('chroma', { color: v })} />
          <Slider label="Güç" value={Math.round(c.similarity * 100)} min={0} max={100} reset={35} format={percent} onChange={(v) => chroma('sim', { similarity: v / 100 })} />
          <Slider label="Kenar yumuşaklığı" value={Math.round(c.smooth * 100)} min={0} max={100} reset={20} format={percent} onChange={(v) => chroma('smooth', { smooth: v / 100 })} />
        </>
      )}
      <Choice label="Maske" value={m.kind} options={MASKS} onChange={(kind) => mask(null, { kind })} />
      {m.kind !== 'none' && (
        <>
          <Slider label="Maske boyutu" value={Math.round(m.size * 100)} min={5} max={200} reset={90} format={percent} onChange={(v) => mask('msize', { size: v / 100 })} />
          <Slider label="Yumuşak kenar" value={Math.round(m.feather * 100)} min={0} max={100} format={percent} onChange={(v) => mask('mf', { feather: v / 100 })} />
          {m.kind === 'rect' && <Slider label="Köşe yuvarlaklığı" value={Math.round(m.round * 100)} min={0} max={100} reset={20} format={percent} onChange={(v) => mask('mr', { round: v / 100 })} />}
          {m.kind !== 'circle' && <Slider label="Maske açısı" value={m.rotation} min={-180} max={180} format={(v) => `${v}°`} onChange={(v) => mask('ma', { rotation: v })} />}
          <button className="btn wide" aria-pressed={m.invert} onClick={() => mask(null, { invert: !m.invert })}>Maskeyi ters çevir</button>
        </>
      )}
    </>
  )
}

// --- Ses ------------------------------------------------------------------------------

function AudioSettings({ item, media: m, video }: { item: AudioItem; media?: Media; video: VideoDoc }) {
  const upd = (key: string | null, fn: (a: AudioItem) => void) => editAudio(key && `${key}-${item.id}`, item.id, fn)
  if (!m) return null
  const beats = beatTimes(item).length
  return (
    <>
      <Slider label="Ses düzeyi" value={Math.round(item.volume * 100)} min={0} max={200} reset={60} format={percent} onChange={(v) => upd('vol', (a) => { a.volume = v / 100 })} />
      <Slider label="Başka ses varken kısıl" value={Math.round(item.duck * 100)} min={0} max={100} format={percent} onChange={(v) => upd('duck', (a) => { a.duck = v / 100 })} />
      <Select label="Ses efekti" value={item.voice} options={VOICES} onChange={(v) => upd(null, (a) => { a.voice = v })} />
      <Equalizer eq={item.eq} onChange={(key, eq) => upd(key, (a) => { a.eq = eq })} />
      {m.duration > 1 && (
        <Slider
          label="Kaydın neresinden başlasın" value={item.in} min={0} max={m.duration - 0.5} step={0.1} format={formatTime}
          onChange={(v) => upd('in', (a) => { const d = a.out - a.in; a.in = v; a.out = Math.max(v + 0.1, Math.min(m.duration, v + d)) })}
        />
      )}
      <Slider label="Başta yavaşça açıl" value={item.fadeIn} min={0} max={5} step={0.1} format={seconds} onChange={(v) => upd('fi', (a) => { a.fadeIn = v })} />
      <Slider label="Sonda yavaşça kısıl" value={item.fadeOut} min={0} max={5} step={0.1} reset={1.5} format={seconds} onChange={(v) => upd('fo', (a) => { a.fadeOut = v })} />
      {m.duration > 3 && (
        <div className="row">
          <button className="btn" onClick={() => void markBeats(item)}><Activity />{beats ? 'Ritmi yeniden bul' : 'Ritmi bul'}</button>
          {beats > 0 && video.clips.length > 1 && <button className="btn" onClick={() => cutToBeats(item)}><Scissors />Klipleri ritme uydur</button>}
        </div>
      )}
      {beats > 0 && <p className="hint">{beats} vuruş bulundu. Zaman çizgisinde sürüklediğin öğeler vuruşlara yapışır.</p>}
      {overlayEnd(item) < videoLength(video) - 0.1 && m.duration > 10 && <p className="hint">Bu ses videodan önce bitiyor.</p>}
      <button className="btn wide" onClick={deleteSelected}><Trash2 />Sesi sil</button>
    </>
  )
}

// --- Yazı -----------------------------------------------------------------------------

function TextSettings({ t, video, tab }: { t: TextLayer; video: VideoDoc | null; tab: Tab }) {
  const upd: Edit<TextLayer> = (key, fn) => editText(key && `${key}-${t.id}`, t.id, fn)
  const k = useKeyed(t, upd)
  const length = video ? videoLength(video) : 0
  const job = useStore((x) => !!x.job)
  const many = useStore((x) => textsOf(x.doc).length > 1)
  const { style: s } = t
  if (tab === 'motion') {
    const anims = (loop = false) => (loop ? LOOPS : ANIMS).map((a) => ({ value: a.id, label: a.name }))
    return (
      <>
        <Choice label="Giriş" value={t.enter} options={anims()} onChange={(v) => { upd(null, (x) => { x.enter = v }); replay(t.start) }} />
        <Choice label="Sürekli" value={t.loop} options={anims(true)} onChange={(v) => { upd(null, (x) => { x.loop = v }); replay(t.start) }} />
        <Choice label="Çıkış" value={t.exit} options={anims()} onChange={(v) => { upd(null, (x) => { x.exit = v }); replay(t.end - 1) }} />
        <Swatches label="Söylenen kelimenin rengi" none="Vurgu yok" value={t.highlight} onPick={(c) => upd(null, (x) => { x.highlight = c })} onDrag={(c) => upd('hl', (x) => { x.highlight = c })} />
      </>
    )
  }
  if (tab === 'style') {
    return (
      <>
        <StyleCopy kind="text" />
        {many && <button className="btn wide" onClick={() => styleAllTexts(t)}>Bu stili bütün yazılara uygula</button>}
        <Choice label="Hazır stil" value="" options={TEXT_STYLES.map((p) => ({ value: p.id, label: p.name }))} onChange={(id) => upd(null, (x) => applyStyle(x, id))} />
        <Swatches label="Renk" value={s.gradient.length ? '' : t.color} onPick={(c) => upd(null, (x) => { x.color = c; x.style.gradient = [] })} onDrag={(c) => upd('color', (x) => { x.color = c; x.style.gradient = [] })} />
        <Swatches
          label="İkinci renk (geçişli)" none="Tek renk" value={s.gradient.at(-1) ?? ''}
          onPick={(c) => upd(null, (x) => { x.style.gradient = c ? [x.color, c] : [] })} onDrag={(c) => upd('grad', (x) => { x.style.gradient = [x.color, c] })}
        />
        <Swatches
          label="Çerçeve" none="Çerçeve yok" value={s.strokes[0]?.color ?? ''}
          onPick={(c) => upd(null, (x) => { x.style.strokes = c ? [{ color: c, width: x.style.strokes[0]?.width ?? 0.06 }, ...x.style.strokes.slice(1)] : [] })}
          onDrag={(c) => upd('stroke', (x) => { x.style.strokes = [{ color: c, width: x.style.strokes[0]?.width ?? 0.06 }, ...x.style.strokes.slice(1)] })}
        />
        {s.strokes[0] && <Slider label="Çerçeve kalınlığı" value={Math.round(s.strokes[0].width * 100)} min={1} max={25} reset={6} onChange={(v) => upd('sw', (x) => { x.style.strokes[0].width = v / 100 })} />}
        <Swatches
          label="Zemin" none="Zemin yok" value={s.box?.color ?? ''}
          onPick={(c) => upd(null, (x) => { x.style.box = c ? { opacity: 1, round: 0.3, pad: 0.35, ...x.style.box, color: c } : null })}
          onDrag={(c) => upd('box', (x) => { x.style.box = { opacity: 1, round: 0.3, pad: 0.35, ...x.style.box, color: c } })}
        />
        {s.box && (
          <>
            <Slider label="Zemin yuvarlaklığı" value={Math.round(s.box.round * 100)} min={0} max={100} reset={30} format={percent} onChange={(v) => upd('br', (x) => { x.style.box!.round = v / 100 })} />
            <Slider label="Zemin yoğunluğu" value={Math.round(s.box.opacity * 100)} min={10} max={100} reset={100} format={percent} onChange={(v) => upd('bo', (x) => { x.style.box!.opacity = v / 100 })} />
          </>
        )}
        <Swatches
          label="Işıma" none="Işıma yok" value={s.glow?.color ?? ''}
          onPick={(c) => upd(null, (x) => { x.style.glow = c ? { size: 0.4, ...x.style.glow, color: c } : null })} onDrag={(c) => upd('glow', (x) => { x.style.glow = { size: 0.4, ...x.style.glow, color: c } })}
        />
        <Swatches
          label="Kabartma" none="Kabartma yok" value={s.depth?.color ?? ''}
          onPick={(c) => upd(null, (x) => { x.style.depth = c ? { size: 0.1, ...x.style.depth, color: c } : null })} onDrag={(c) => upd('depth', (x) => { x.style.depth = { size: 0.1, ...x.style.depth, color: c } })}
        />
        <button className="btn wide" aria-pressed={!!s.shadow} onClick={() => upd(null, (x) => { x.style.shadow = s.shadow ? null : { color: '#000000', blur: 0.22, x: 0, y: 0.04 } })}>Gölge</button>
      </>
    )
  }
  return (
    <>
      <textarea
        aria-label="Yazı metni" rows={2} value={t.text} autoFocus onFocus={(e) => e.target.value === 'Yazın' && e.target.select()}
        onChange={(e) => upd('text', (x) => { x.text = e.target.value; x.words = [] })}
      />
      <Choice
        label="Yazı tipi" value={t.font} onChange={(v) => upd(null, (x) => { x.font = v })}
        options={FONTS.map((f) => ({ value: f.family, label: <span style={{ fontFamily: `"${f.family}"`, fontWeight: f.weight }}>{f.name}</span> }))}
      />
      <Slider label="Boyut" value={Math.round(k.now.size * 100)} min={2} max={50} reset={9} onChange={(v) => k.set('size', { size: v / 100 })} />
      <Slider label="Döndürme" value={Math.round(k.now.rotation)} min={-180} max={180} format={(v) => `${v}°`} onChange={(v) => k.set('rot', { rotation: v })} />
      <Slider label="Saydamlık" value={Math.round((1 - k.now.opacity) * 100)} min={0} max={100} format={percent} onChange={(v) => k.set('op', { opacity: 1 - v / 100 })} />
      {video && <KeyBar item={t} at={k.at} change={upd} />}
      {video && video.clips.length > 0 && <TrackButton id={t.id} disabled={job} />}
      <Choice label="Hizalama" value={t.align} options={[{ value: 'left', label: 'Sola' }, { value: 'center', label: 'Ortaya' }, { value: 'right', label: 'Sağa' }]} onChange={(v) => upd(null, (x) => { x.align = v })} />
      <Slider label="Harf arası" value={Math.round(t.spacing * 100)} min={-10} max={60} onChange={(v) => upd('ls', (x) => { x.spacing = v / 100 })} />
      <Slider label="Satır arası" value={Math.round(t.lineHeight * 100)} min={80} max={220} reset={115} onChange={(v) => upd('lh', (x) => { x.lineHeight = v / 100 })} />
      <Slider label="Eğri" value={t.curve} min={-100} max={100} onChange={(v) => upd('curve', (x) => { x.curve = v })} />
      <button className="btn wide" aria-pressed={t.upper} onClick={() => upd(null, (x) => { x.upper = !t.upper })}>Büyük harf</button>
      {video && length > 0.4 && (
        <>
          <Slider label="Başlangıç" value={t.start} min={0} max={length} step={0.1} format={formatTime} onChange={(v) => upd('start', (x) => { x.start = clamp(v, 0, x.end - 0.2) })} />
          <Slider label="Bitiş" value={t.end} min={0} max={length} step={0.1} reset={length} format={formatTime} onChange={(v) => upd('end', (x) => { x.end = clamp(v, x.start + 0.2, length) })} />
        </>
      )}
      <button className="btn wide" onClick={deleteSelected}><Trash2 />Yazıyı sil</button>
    </>
  )
}
