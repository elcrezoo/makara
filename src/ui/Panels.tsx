import { FlipHorizontal2, FlipVertical2, RotateCw } from 'lucide-react'
import { cropForAspect, orientedSize, rotateCrop } from '../engine/geometry'
import type { Media } from '../engine/media'
import { NO_ADJUST, newGeometry, type Adjust, type Look, type PhotoDoc } from '../model'
import { editPhoto } from '../store'
import { Choice, Slider } from './controls'
import { GradePanel } from './GradePanel'
import { useCropAspect } from './cropAspect'

type LookEdit = (key: string | null, fn: (l: Look) => void) => void

const ADJUSTS: [keyof Adjust, string, number][] = [
  ['exposure', 'Parlaklık', -100], ['contrast', 'Kontrast', -100], ['highlights', 'Açık tonlar', -100], ['shadows', 'Gölgeler', -100],
  ['saturation', 'Doygunluk', -100], ['warmth', 'Sıcaklık', -100], ['tint', 'Renk tonu', -100], ['fade', 'Solma', 0],
  ['sharpen', 'Keskinlik', 0], ['vignette', 'Köşe karartma', -100], ['grain', 'Gren', 0],
]

export function AdjustPanel({ look, onChange, onAll }: { look: Look; onChange: LookEdit; onAll?: () => void }) {
  const touched = !!look.grade || Object.values(look.adjust).some((v) => v !== 0)
  return (
    <>
      {ADJUSTS.map(([k, label, min]) => (
        <Slider key={k} label={label} value={look.adjust[k]} min={min} max={100} onChange={(v) => onChange(k, (l) => { l.adjust[k] = v })} />
      ))}
      <GradePanel look={look} onChange={onChange} />
      <button className="btn wide" disabled={!touched} onClick={() => onChange(null, (l) => { l.adjust = { ...NO_ADJUST }; delete l.grade })}>Ayarları sıfırla</button>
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
