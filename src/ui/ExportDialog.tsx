import { useEffect, useRef, useState } from 'react'
import { exportPhoto, photoExportSize, type PhotoFormat } from '../engine/exportPhoto'
import { exportAudio, exportGif, exportVideo, videoExportSize } from '../engine/exportVideo'
import { saveBlob } from '../save'
import { prepareScenes, useStore } from '../store'
import { videoLength } from '../timeline'
import { notify } from '../notices'
import { usePrefs } from '../prefs'
import { Sponsor } from './Sponsor'
import { Choice, Slider } from './controls'

const stamp = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}
const size = (b: Blob) => (b.size > 1e6 ? `${(b.size / 1e6).toLocaleString('tr', { maximumFractionDigits: 1 })} MB` : `${Math.ceil(b.size / 1e3)} KB`)

type Result = { blob: Blob; name: string; url: string }

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const { doc, media, project } = useStore()
  const ref = useRef<HTMLDialogElement>(null)
  const prefs = usePrefs.getState()
  const abort = useRef<AbortController | null>(null)
  const [format, setFormat] = useState<PhotoFormat>(prefs.format)
  const [quality, setQuality] = useState(prefs.quality)
  const [long, setLong] = useState(0)
  const [short, setShort] = useState(prefs.short)
  const [fps, setFps] = useState(prefs.fps)
  const [level, setLevel] = useState(prefs.level)
  const [kind, setKind] = useState<'mp4' | 'gif' | 'wav'>('mp4')
  const [where, setWhere] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const photo = doc.mode === 'photo' ? doc.photo : null
  const video = doc.mode === 'video' ? doc.video : null

  useEffect(() => {
    useStore.setState({ playing: false })
    ref.current?.showModal()
    return () => abort.current?.abort()
  }, [])
  // Kapanan önizleme dosyayı okumayı bitirsin.
  useEffect(() => () => { if (result) setTimeout(() => URL.revokeObjectURL(result.url), 2000) }, [result])

  const save = async (r: Result) => {
    try {
      setWhere(await saveBlob(r.blob, r.name))
    } catch (e) {
      setError(`Dosya kaydedilemedi: ${e instanceof Error ? e.message : e}`)
    }
  }

  const start = async () => {
    setError('')
    setProgress(0)
    const ac = (abort.current = new AbortController())
    try {
      await prepareScenes()
      const media = useStore.getState().media
      const blob = photo
        ? await exportPhoto(photo, media[photo.mediaId], format, quality, long || null)
        : kind === 'wav' ? await exportAudio(video!, media, ac.signal)
        : kind === 'gif' ? await exportGif(video!, media, { short: 360, fps: 15, signal: ac.signal, onProgress: setProgress })
        : await exportVideo(video!, media, { short, fps, quality: level, signal: ac.signal, onProgress: setProgress })
      const ext = photo ? { jpeg: 'jpg', png: 'png', webp: 'webp' }[format] : kind
      const r = { blob, name: `${project?.name ?? 'makara'}-${stamp()}.${ext}`, url: URL.createObjectURL(blob) }
      setResult(r)
      if (video && !document.hasFocus()) notify('Kayıt hazır', r.name)
      await save(r)
    } catch (e) {
      if (!ac.signal.aborted) {
        console.error(e)
        setError(e instanceof Error ? e.message : String(e))
      }
    } finally {
      setProgress(null)
    }
  }

  const dims = photo ? photoExportSize(photo, media[photo.mediaId], long || null) : videoExportSize(video!, kind === 'gif' ? 360 : short)
  return (
    <dialog ref={ref} className="export" onClose={onClose} onCancel={(e) => progress !== null && e.preventDefault()}>
      <h2>{photo ? 'Fotoğrafı kaydet' : 'Videoyu kaydet'}</h2>
      {result ? (
        <>
          {photo || kind === 'gif' ? <img src={result.url} alt="Kaydedilen görüntü" /> : kind === 'wav' ? <audio src={result.url} controls /> : <video src={result.url} controls playsInline />}
          <p>{result.name}, {size(result.blob)}</p>
          <Sponsor place="kayit" />
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row end">
            {where && window.desktop && <button className="btn" onClick={() => void window.desktop!.reveal(where)}>Klasörde göster</button>}
            <button className="btn" onClick={() => void save(result)}>{window.desktop ? 'Yeniden kaydet' : 'Yeniden indir'}</button>
            <button className="btn primary" onClick={() => ref.current?.close()}>Tamam</button>
          </div>
        </>
      ) : progress !== null ? (
        <>
          <progress max={1} value={photo ? undefined : progress} />
          <p role="status">{photo ? 'Kaydediliyor' : `Video hazırlanıyor, %${Math.floor(progress * 100)}. Uygulama açık kalsın.`}</p>
          {video && kind !== 'wav' && <Sponsor place="kayit" />}
          {video && <div className="row end"><button className="btn" onClick={() => abort.current?.abort()}>İptal et</button></div>}
        </>
      ) : (
        <>
          {photo ? (
            <>
              <Choice label="Biçim" value={format} onChange={setFormat} options={[{ value: 'jpeg', label: 'JPG' }, { value: 'png', label: 'PNG' }, { value: 'webp', label: 'WebP' }]} />
              <Choice label="Boyut" value={long} onChange={setLong} options={[{ value: 0, label: 'Orijinal' }, { value: 2048, label: '2048 px' }, { value: 1080, label: '1080 px' }]} />
              {format !== 'png' && <Slider label="Kalite" value={quality} min={40} max={100} reset={92} onChange={setQuality} />}
            </>
          ) : (
            <>
              <Choice label="Tür" value={kind} onChange={setKind} options={[{ value: 'mp4', label: 'Video (MP4)' }, { value: 'gif', label: 'GIF' }, { value: 'wav', label: 'Yalnızca ses' }]} />
              {kind === 'mp4' && (
                <>
                  <Choice label="Çözünürlük" value={short} onChange={setShort} options={[{ value: 720, label: '720p' }, { value: 1080, label: '1080p' }, { value: 1440, label: '2K' }, { value: 2160, label: '4K' }]} />
                  <Choice label="Saniyedeki kare" value={fps} onChange={setFps} options={[24, 30, 60].map((v) => ({ value: v, label: v }))} />
                  <Choice label="Kalite" value={level} onChange={setLevel} options={[{ value: 0.5, label: 'Küçük dosya' }, { value: 1, label: 'Normal' }, { value: 2, label: 'En yüksek' }]} />
                </>
              )}
            </>
          )}
          <p>{kind !== 'wav' && `${dims[0]} × ${dims[1]} piksel`}{video && `${kind === 'wav' ? '' : ', '}${videoLength(video).toLocaleString('tr', { maximumFractionDigits: 1 })} saniye`}</p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row end">
            <button className="btn" onClick={() => ref.current?.close()}>Vazgeç</button>
            <button className="btn primary" onClick={() => void start()}>Kaydet</button>
          </div>
        </>
      )}
    </dialog>
  )
}
