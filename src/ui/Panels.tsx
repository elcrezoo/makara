import { FlipVertical2, FlipHorizontal2, Music2, Plus, RotateCw, Trash2 } from 'lucide-react'
import { cropForAspect, orientedSize, rotateCrop } from '../engine/geometry'
import type { Media } from '../engine/media'
import { FONTS } from '../engine/text'
import { NO_ADJUST, clamp, newGeometry, type Adjust, type Clip, type Fit, type Look, type PhotoDoc, type TextLayer, type TextStyle, type VideoDoc } from '../model'
import { addText, addToVideo, deleteSelected, editClip, editPhoto, editText, editVideo, useStore } from '../store'
import { formatTime, videoLength } from '../timeline'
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
const STYLES: { value: TextStyle; label: string }[] = [
  { value: 'plain', label: 'Düz' }, { value: 'shadow', label: 'Gölgeli' }, { value: 'box', label: 'Kutulu' }, { value: 'outline', label: 'Çerçeveli' },
]

export function TextPanel({ texts, length }: { texts: TextLayer[]; length?: number }) {
  const textId = useStore((s) => s.textId)
  const t = texts.find((x) => x.id === textId)
  return (
    <>
      <button className="btn wide" onClick={addText}><Plus />Yazı ekle</button>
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

export function ClipPanel({ clip, media }: { clip: Clip; media: Media }) {
  const upd = (key: string | null, fn: (c: Clip) => void) => editClip(key && `${key}-${clip.id}`, clip.id, fn)
  return (
    <>
      {clip.kind === 'video' ? (
        <>
          <Choice label="Hız" value={clip.speed} options={SPEEDS.map((v) => ({ value: v, label: `${v.toLocaleString('tr')}x` }))} onChange={(v) => upd(null, (c) => { c.speed = v })} />
          {media.hasAudio && <Slider label="Ses" value={Math.round(clip.volume * 100)} min={0} max={100} reset={100} format={percent} onChange={(v) => upd('volume', (c) => { c.volume = v / 100 })} />}
        </>
      ) : (
        <Slider label="Süre" value={clip.out} min={0.5} max={20} step={0.1} reset={4} format={formatTime} onChange={(v) => upd('length', (c) => { c.in = 0; c.out = v })} />
      )}
      <Choice label="Kareye yerleşim" value={clip.fit} options={FITS} onChange={(v) => upd(null, (c) => { c.fit = v })} />
      {clip.fit === 'cover' && (
        <>
          <Slider label="Yakınlaştır" value={Math.round(clip.zoom * 100)} min={100} max={300} reset={100} format={percent} onChange={(v) => upd('zoom', (c) => { c.zoom = v / 100 })} />
          <Slider label="Yatay konum" value={Math.round(clip.focusX * 100)} min={0} max={100} reset={50} onChange={(v) => upd('fx', (c) => { c.focusX = v / 100 })} />
          <Slider label="Dikey konum" value={Math.round(clip.focusY * 100)} min={0} max={100} reset={50} onChange={(v) => upd('fy', (c) => { c.focusY = v / 100 })} />
        </>
      )}
      <div className="row">
        <button className="btn" onClick={() => upd(null, (c) => { c.quarter = ((c.quarter + 1) % 4) as Clip['quarter'] })}><RotateCw />Döndür</button>
        <button className="btn" aria-pressed={clip.flipH} onClick={() => upd(null, (c) => { c.flipH = !c.flipH })}><FlipVertical2 />Yatay çevir</button>
      </div>
    </>
  )
}

export function MusicPanel({ video, media }: { video: VideoDoc; media: Media | null }) {
  const m = video.music
  return (
    <>
      <FileButton accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac" className="btn wide" onFiles={(f) => void addToVideo(f.slice(0, 1))}>
        <Music2 />{m ? 'Müziği değiştir' : 'Müzik ekle'}
      </FileButton>
      {!m && <p className="hint">MP3, WAV, M4A, OGG veya FLAC dosyası seçebilirsin.</p>}
      {m && media && (
        <>
          <p className="file-name">{media.name}</p>
          <Slider label="Müzik sesi" value={Math.round(m.volume * 100)} min={0} max={100} reset={60} format={percent} onChange={(v) => editVideo('music-vol', (d) => { d.music!.volume = v / 100 })} />
          <Slider label="Şarkının neresinden başlasın" value={m.offset} min={0} max={Math.max(0.1, media.duration - 1)} step={0.1} format={formatTime} onChange={(v) => editVideo('music-off', (d) => { d.music!.offset = v })} />
          <label className="check"><input type="checkbox" checked={m.fadeOut} onChange={(e) => editVideo(null, (d) => { d.music!.fadeOut = e.target.checked })} />Sonda yavaşça kısılsın</label>
          {media.duration - m.offset < videoLength(video) - 0.1 && <p className="hint">Müzik videodan kısa, son bölüm müziksiz kalacak.</p>}
          <button className="btn wide" onClick={() => editVideo(null, (d) => { d.music = null })}><Trash2 />Müziği kaldır</button>
        </>
      )}
    </>
  )
}
