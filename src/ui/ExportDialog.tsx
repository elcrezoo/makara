import { useEffect, useRef, useState } from 'react'
import { exportPhoto, photoExportSize, type PhotoFormat } from '../engine/exportPhoto'
import { exportVideo, videoExportSize } from '../engine/exportVideo'
import { saveBlob } from '../save'
import { prepareScenes, useStore } from '../store'
import { videoLength } from '../timeline'
import { Choice, Slider } from './controls'

const stamp = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}
const size = (b: Blob) => (b.size > 1e6 ? `${(b.size / 1e6).toLocaleString('tr', { maximumFractionDigits: 1 })} MB` : `${Math.ceil(b.size / 1e3)} KB`)

type Result = { blob: Blob; name: string; url: string }

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const { doc, media } = useStore()
  const ref = useRef<HTMLDialogElement>(null)
  const abort = useRef<AbortController | null>(null)
  const [format, setFormat] = useState<PhotoFormat>('jpeg')
  const [quality, setQuality] = useState(92)
  const [long, setLong] = useState(0)
  const [short, setShort] = useState<720 | 1080>(1080)
  const [fps, setFps] = useState<30 | 60>(30)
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
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url) }, [result])

  const save = async (r: Result) => {
    try {
      await saveBlob(r.blob, r.name)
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
        : await exportVideo(video!, media, { short, fps, signal: ac.signal, onProgress: setProgress })
      const ext = photo ? { jpeg: 'jpg', png: 'png', webp: 'webp' }[format] : 'mp4'
      const r = { blob, name: `heimer-edit-${stamp()}.${ext}`, url: URL.createObjectURL(blob) }
      setResult(r)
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

  const dims = photo ? photoExportSize(photo, media[photo.mediaId], long || null) : videoExportSize(video!, short)
  return (
    <dialog ref={ref} className="export" onClose={onClose} onCancel={(e) => progress !== null && e.preventDefault()}>
      <h2>{photo ? 'Fotoğrafı kaydet' : 'Videoyu kaydet'}</h2>
      {result ? (
        <>
          {photo ? <img src={result.url} alt="Kaydedilen fotoğraf" /> : <video src={result.url} controls playsInline />}
          <p>{result.name}, {size(result.blob)}</p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row end">
            <button className="btn" onClick={() => void save(result)}>{window.desktop ? 'Yeniden kaydet' : 'Yeniden indir'}</button>
            <button className="btn primary" onClick={() => ref.current?.close()}>Tamam</button>
          </div>
        </>
      ) : progress !== null ? (
        <>
          <progress max={1} value={photo ? undefined : progress} />
          <p role="status">{photo ? 'Kaydediliyor' : `Video hazırlanıyor, %${Math.floor(progress * 100)}. Bu sekme açık kalsın.`}</p>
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
              <Choice label="Çözünürlük" value={short} onChange={setShort} options={[{ value: 720, label: '720p' }, { value: 1080, label: '1080p' }]} />
              <Choice label="Akıcılık" value={fps} onChange={setFps} options={[{ value: 30, label: '30 kare/sn' }, { value: 60, label: '60 kare/sn' }]} />
            </>
          )}
          <p>{dims[0]} × {dims[1]} piksel{video && `, ${videoLength(video).toLocaleString('tr', { maximumFractionDigits: 1 })} saniye, MP4`}</p>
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
