import { Captions, FlipVertical2, FlipHorizontal2, Music2, Plus, RotateCw, Trash2 } from 'lucide-react'
import { cropForAspect, orientedSize, rotateCrop } from '../engine/geometry'
import type { Media } from '../engine/media'
import { FONTS } from '../engine/text'
import {
  NO_ADJUST, clamp, newGeometry, type Adjust, type Anim, type AudioItem, type Clip, type Fit, type Look, type Motion, type Overlay, type PhotoDoc,
  type TextAnim, type TextLayer, type TextStyle, type TransitionKind, type VideoDoc,
} from '../model'
import { addText, addToVideo, deleteSelected, editAudio, editClip, editOverlay, editPhoto, editText, useStore } from '../store'
import { formatTime, itemLength, overlayEnd, videoLength } from '../timeline'
import { ContactSheet } from './ContactSheet'
import { Choice, FileButton, Slider } from './controls'
import { useCropAspect } from './cropAspect'

type LookEdit = (key: string | null, fn: (l: Look) => void) => void

export function FilterPanel({ media, look, onChange, onAll }: { media: Media; look: Look; onChange: LookEdit; onAll?: () => void }) {
  return (
    <>
      <ContactSheet media={media} look={look} onChange={onChange} />
      {onAll && <button className="btn wide" onClick={onAll}>Bu görünümü tüm kliplere uygula</button>}
    </>
  )
}

const ADJUSTS: [keyof Adjust, string, number][] = [
  ['exposure', 'Parlaklık', -100], ['contrast', 'Kontrast', -100], ['highlights', 'Açık tonlar', -100], ['shadows', 'Gölgeler', -100],
  ['saturation', 'Doygunluk', -100], ['warmth', 'Sıcaklık', -100], ['tint', 'Renk tonu', -100], ['fade', 'Solma', 0],
  ['sharpen', 'Keskinlik', 0], ['vignette', 'Köşe karartma', -100], ['grain', 'Gren', 0],
]

export function AdjustPanel({ look, onChange, onAll }: { look: Look; onChange: LookEdit; onAll?: () => void }) {
  const touched = Object.values(look.adjust).some((v) => v !== 0)
  return (
    <>
      {ADJUSTS.map(([k, label, min]) => (
        <Slider key={k} label={label} value={look.adjust[k]} min={min} max={100} onChange={(v) => onChange(k, (l) => { l.adjust[k] = v })} />
      ))}
      <button className="btn wide" disabled={!touched} onClick={() => onChange(null, (l) => { l.adjust = { ...NO_ADJUST } })}>Ayarları sıfırla</button>
      {onAll && <button className="btn wide" onClick={onAll}>Bu görünümü tüm kliplere uygula</button>}
    </>
  )
}

const CROPS: [string, string, number | null][] = [
  ['free', 'Serbest', null], ['orig', 'Orijinal', 0], ['1:1', '1:1', 1], ['4:5', '4:5', 4 / 5],
  ['9:16', '9:16', 9 / 16], ['3:2', '3:2', 3 / 2], ['16:9', '16:9', 16 / 9],
]

export function CropPanel({ photo, media }: { photo: PhotoDoc; media: Media }) {
  const key = useCropAspect((s) => s.key)
  const g = photo.geometry
  return (
    <>
      <Choice
        label="Oran" value={key} options={CROPS.map(([k, label]) => ({ value: k, label }))}
        onChange={(k) => {
          const [ow, oh] = orientedSize(media.width, media.height, g.quarter)
          const a = CROPS.find((c) => c[0] === k)![2]
          const aspect = a === 0 ? ow / oh : a
          useCropAspect.setState({ key: k, aspect })
          if (aspect) editPhoto(null, (p) => { p.geometry.crop = cropForAspect(ow, oh, aspect) })
        }}
      />
      <Slider
        label="Ufku düzelt" value={g.straighten} min={-30} max={30} step={0.5} format={(v) => `${v.toLocaleString('tr')}°`}
        onChange={(v) => editPhoto('straighten', (p) => { p.geometry.straighten = v })}
      />
      <div className="row">
        <button
          className="btn" onClick={() => {
            useCropAspect.setState({ key: 'free', aspect: null })
            editPhoto(null, ({ geometry: x }) => {
              x.quarter = ((x.quarter + 1) % 4) as typeof x.quarter
              x.crop = rotateCrop(x.crop)
              ;[x.flipH, x.flipV] = [x.flipV, x.flipH]
            })
          }}
        ><RotateCw />Döndür</button>
        <button className="btn" aria-pressed={g.flipH} onClick={() => editPhoto(null, (p) => { p.geometry.flipH = !g.flipH })}><FlipVertical2 />Yatay çevir</button>
        <button className="btn" aria-pressed={g.flipV} onClick={() => editPhoto(null, (p) => { p.geometry.flipV = !g.flipV })}><FlipHorizontal2 />Dikey çevir</button>
      </div>
      <button
        className="btn wide" onClick={() => {
          useCropAspect.setState({ key: 'free', aspect: null })
          editPhoto(null, (p) => { p.geometry = newGeometry() })
        }}
      >Kırpmayı sıfırla</button>
    </>
  )
}

const COLORS = ['#ffffff', '#000000', '#d6281f', '#ffd23f', '#2f6fde', '#2e8b57', '#ff7ab6']
const ANIMS: { value: Anim; label: string }[] = [
  { value: 'none', label: 'Yok' }, { value: 'fade', label: 'Belir' }, { value: 'rise', label: 'Yüksel' }, { value: 'pop', label: 'Zıpla' }, { value: 'slide', label: 'Kay' },
]
const TEXT_ANIMS: { value: TextAnim; label: string }[] = [...ANIMS, { value: 'words', label: 'Kelime kelime' }, { value: 'type', label: 'Daktilo' }]

const STYLES: { value: TextStyle; label: string }[] = [
  { value: 'plain', label: 'Düz' }, { value: 'shadow', label: 'Gölgeli' }, { value: 'box', label: 'Kutulu' }, { value: 'outline', label: 'Çerçeveli' },
]

export function TextPanel({ texts, length }: { texts: TextLayer[]; length?: number }) {
  const textId = useStore((s) => s.textId)
  const t = texts.find((x) => x.id === textId)
  return (
    <>
      <button className="btn wide" onClick={addText}><Plus />Yazı ekle</button>
      {length !== undefined && !t && (
        <FileButton accept=".srt,.vtt" className="btn wide" onFiles={(f) => void addToVideo(f)}><Captions />Altyazı dosyası ekle (SRT)</FileButton>
      )}
      {!t && texts.length > 0 && <p className="hint">Düzenlemek için görüntüdeki bir yazıya dokun.</p>}
      {t && (
        <>
          <textarea
            aria-label="Yazı metni" rows={2} value={t.text} autoFocus onFocus={(e) => e.target.value === 'Yazın' && e.target.select()}
            onChange={(e) => editText(`text-${t.id}`, t.id, (x) => { x.text = e.target.value })}
          />
          <Choice
            label="Yazı tipi" value={t.font} onChange={(v) => editText(null, t.id, (x) => { x.font = v })}
            options={FONTS.map((f) => ({ value: f.family, label: <span style={{ fontFamily: `"${f.family}"` }}>{f.name}</span> }))}
          />
          <Choice label="Stil" value={t.style} options={STYLES} onChange={(v) => editText(null, t.id, (x) => { x.style = v })} />
          <div className="choice" role="group" aria-label="Renk">
            <span className="choice-label">Renk</span>
            <div className="swatches">
              {COLORS.map((c) => (
                <button key={c} aria-label={c} aria-pressed={t.color === c} style={{ background: c }} onClick={() => editText(null, t.id, (x) => { x.color = c })} />
              ))}
              <input type="color" aria-label="Başka renk" value={t.color} onChange={(e) => editText(`color-${t.id}`, t.id, (x) => { x.color = e.target.value })} />
            </div>
          </div>
          <Slider label="Boyut" value={Math.round(t.size * 100)} min={2} max={50} reset={9} onChange={(v) => editText(`size-${t.id}`, t.id, (x) => { x.size = v / 100 })} />
          {length !== undefined && (
            <>
              <Choice label="Giriş" value={t.enter} options={TEXT_ANIMS} onChange={(v) => editText(null, t.id, (x) => { x.enter = v })} />
              <Choice label="Çıkış" value={t.exit} options={ANIMS} onChange={(v) => editText(null, t.id, (x) => { x.exit = v })} />
              <Slider label="Başlangıç" value={t.start} min={0} max={length} step={0.1} format={formatTime}
                onChange={(v) => editText(`start-${t.id}`, t.id, (x) => { x.start = clamp(v, 0, x.end - 0.2) })} />
              <Slider label="Bitiş" value={t.end} min={0} max={length} step={0.1} reset={length} format={formatTime}
                onChange={(v) => editText(`end-${t.id}`, t.id, (x) => { x.end = clamp(v, x.start + 0.2, length) })} />
            </>
          )}
          <button className="btn wide" onClick={deleteSelected}><Trash2 />Yazıyı sil</button>
        </>
      )}
    </>
  )
}

const SPEEDS = [0.25, 0.5, 1, 1.5, 2, 4]
const FITS: { value: Fit; label: string; title: string }[] = [
  { value: 'blur', label: 'Bulanık kenar', title: 'Tamamı görünür, boşluklar bulanık görüntüyle dolar' },
  { value: 'contain', label: 'Siyah kenar', title: 'Tamamı görünür, boşluklar siyah kalır' },
  { value: 'cover', label: 'Doldur', title: 'Kareyi doldurur, taşan kısım kesilir' },
]
const percent = (v: number) => `%${v}`

const MOTIONS: { value: Motion; label: string }[] = [
  { value: 'none', label: 'Yok' }, { value: 'in', label: 'Yakınlaş' }, { value: 'out', label: 'Uzaklaş' }, { value: 'left', label: 'Sola' }, { value: 'right', label: 'Sağa' },
]
const TRANSITIONS: { value: TransitionKind; label: string }[] = [
  { value: 'none', label: 'Kesme' }, { value: 'dissolve', label: 'Erime' }, { value: 'black', label: 'Siyah' }, { value: 'white', label: 'Beyaz' },
  { value: 'slide', label: 'Üstüne kay' }, { value: 'push', label: 'İt' }, { value: 'wipe', label: 'Sil' }, { value: 'zoom', label: 'İçine gir' },
]
const seconds = (v: number) => `${v.toLocaleString('tr')} sn`

function SpeedAndSound({ item, media, upd }: { item: Clip | Overlay; media: Media; upd: (key: string | null, fn: (c: Clip | Overlay) => void) => void }) {
  if (item.kind === 'image') {
    return <Slider label="Süre" value={itemLength(item)} min={0.5} max={20} step={0.1} reset={4} format={formatTime} onChange={(v) => upd('length', (c) => { c.in = 0; c.out = v })} />
  }
  return (
    <>
      <Choice label="Hız" value={item.speed} options={SPEEDS.map((v) => ({ value: v, label: `${v.toLocaleString('tr')}x` }))} onChange={(v) => upd(null, (c) => { c.speed = v })} />
      {media.hasAudio && <Slider label="Ses" value={Math.round(item.volume * 100)} min={0} max={100} reset={100} format={percent} onChange={(v) => upd('volume', (c) => { c.volume = v / 100 })} />}
    </>
  )
}

const Turn = ({ item, upd }: { item: Clip | Overlay; upd: (key: string | null, fn: (c: Clip | Overlay) => void) => void }) => (
  <div className="row">
    <button className="btn" onClick={() => upd(null, (c) => { c.quarter = ((c.quarter + 1) % 4) as Clip['quarter'] })}><RotateCw />Döndür</button>
    <button className="btn" aria-pressed={item.flipH} onClick={() => upd(null, (c) => { c.flipH = !c.flipH })}><FlipHorizontal2 />Yatay çevir</button>
  </div>
)

export function ClipPanel({ clip, media, first }: { clip: Clip; media: Media; first: boolean }) {
  const upd = (key: string | null, fn: (c: Clip) => void) => editClip(key && `${key}-${clip.id}`, clip.id, fn)
  return (
    <>
      <SpeedAndSound item={clip} media={media} upd={upd as never} />
      {!first && <Choice label="Önceki klipten geçiş" value={clip.transition.kind} options={TRANSITIONS} onChange={(v) => upd(null, (c) => { c.transition.kind = v })} />}
      {!first && clip.transition.kind !== 'none' && (
        <Slider label="Geçiş süresi" value={clip.transition.duration} min={0.1} max={2} step={0.1} reset={0.6} format={seconds} onChange={(v) => upd('tr', (c) => { c.transition.duration = v })} />
      )}
      <Choice label="Kamera hareketi" value={clip.motion} options={MOTIONS} onChange={(v) => upd(null, (c) => { c.motion = v })} />
      <Choice label="Kareye yerleşim" value={clip.fit} options={FITS} onChange={(v) => upd(null, (c) => { c.fit = v })} />
      {clip.fit === 'cover' && (
        <>
          <Slider label="Yakınlaştır" value={Math.round(clip.zoom * 100)} min={100} max={300} reset={100} format={percent} onChange={(v) => upd('zoom', (c) => { c.zoom = v / 100 })} />
          <Slider label="Yatay konum" value={Math.round(clip.focusX * 100)} min={0} max={100} reset={50} onChange={(v) => upd('fx', (c) => { c.focusX = v / 100 })} />
          <Slider label="Dikey konum" value={Math.round(clip.focusY * 100)} min={0} max={100} reset={50} onChange={(v) => upd('fy', (c) => { c.focusY = v / 100 })} />
        </>
      )}
      <Turn item={clip} upd={upd as never} />
    </>
  )
}

export function OverlayPanel({ item, media }: { item: Overlay; media: Media }) {
  const upd = (key: string | null, fn: (o: Overlay) => void) => editOverlay(key && `${key}-${item.id}`, item.id, fn)
  return (
    <>
      <Slider label="Boyut" value={Math.round(item.scale * 100)} min={5} max={300} reset={50} format={percent} onChange={(v) => upd('scale', (o) => { o.scale = v / 100 })} />
      <Slider label="Döndürme" value={item.rotation} min={-180} max={180} format={(v) => `${v}°`} onChange={(v) => upd('rot', (o) => { o.rotation = v })} />
      <Slider label="Saydamlık" value={Math.round((1 - item.opacity) * 100)} min={0} max={100} format={percent} onChange={(v) => upd('op', (o) => { o.opacity = 1 - v / 100 })} />
      <Choice label="Giriş" value={item.enter} options={ANIMS} onChange={(v) => upd(null, (o) => { o.enter = v })} />
      <Choice label="Çıkış" value={item.exit} options={ANIMS} onChange={(v) => upd(null, (o) => { o.exit = v })} />
      <SpeedAndSound item={item} media={media} upd={upd as never} />
      <Turn item={item} upd={upd as never} />
      <div className="row">
        <button className="btn" onClick={() => upd(null, (o) => { o.x = 0.5; o.y = 0.5 })}>Ortala</button>
        <button className="btn" onClick={() => upd(null, (o) => { o.x = 0.5; o.y = 0.5; o.scale = 1; o.rotation = 0 })}>Kareye sığdır</button>
      </div>
    </>
  )
}

export function AudioPanel({ video, media, item }: { video: VideoDoc; media: Record<string, Media>; item: AudioItem | null }) {
  const m = item && media[item.mediaId]
  const upd = (key: string | null, fn: (a: AudioItem) => void) => editAudio(key && `${key}-${item!.id}`, item!.id, fn)
  return (
    <>
      <FileButton accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac" multiple className="btn wide" onFiles={(f) => void addToVideo(f)}><Music2 />Müzik veya ses ekle</FileButton>
      {!item && <p className="hint">{video.audio.length ? 'Düzenlemek için zaman çizgisinden bir sesi seç.' : 'Müzik, anlatım ve efektleri ayrı ayrı ekleyebilirsin. MP3, WAV, M4A, OGG ve FLAC açılır.'}</p>}
      {item && m && (
        <>
          <p className="file-name">{m.name}</p>
          <Slider label="Ses düzeyi" value={Math.round(item.volume * 100)} min={0} max={100} reset={60} format={percent} onChange={(v) => upd('vol', (a) => { a.volume = v / 100 })} />
          <Slider
            label="Kaydın neresinden başlasın" value={item.in} min={0} max={Math.max(0.1, m.duration - 0.5)} step={0.1} format={formatTime}
            onChange={(v) => upd('in', (a) => { const d = a.out - a.in; a.in = v; a.out = Math.max(v + 0.1, Math.min(m.duration, v + d)) })}
          />
          <Slider label="Başta yavaşça açıl" value={item.fadeIn} min={0} max={5} step={0.1} format={seconds} onChange={(v) => upd('fi', (a) => { a.fadeIn = v })} />
          <Slider label="Sonda yavaşça kısıl" value={item.fadeOut} min={0} max={5} step={0.1} reset={1.5} format={seconds} onChange={(v) => upd('fo', (a) => { a.fadeOut = v })} />
          {overlayEnd(item) < videoLength(video) - 0.1 && <p className="hint">Bu ses videodan önce bitiyor.</p>}
          <button className="btn wide" onClick={deleteSelected}><Trash2 />Sesi sil</button>
        </>
      )}
    </>
  )
}
