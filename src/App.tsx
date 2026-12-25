import { Crop, Download, ImagePlus, Music2, Redo2, Scissors, SlidersHorizontal, Sparkles, Type, Undo2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Look } from './model'
import {
  addToVideo, checkRestore, deleteSelected, editClip, editPhoto, editVideo, openFiles, redo, replacePhoto, restore, sealHistory, setMode,
  split, undo, useStore, type Tab,
} from './store'
import { clipAt, videoLength } from './timeline'
import { Choice, FileButton } from './ui/controls'
import { ExportDialog } from './ui/ExportDialog'
import { AdjustPanel, ClipPanel, CropPanel, FilterPanel, MusicPanel, TextPanel } from './ui/Panels'
import { PhotoStage } from './ui/PhotoStage'
import { Timeline, togglePlay } from './ui/Timeline'
import { VideoStage } from './ui/VideoStage'

const TABS: Record<Tab, [string, typeof Crop]> = {
  filter: ['Filtre', Sparkles], adjust: ['Renk', SlidersHorizontal], crop: ['Kırp', Crop],
  clip: ['Klip', Scissors], text: ['Yazı', Type], music: ['Müzik', Music2],
}
const PHOTO_TABS: Tab[] = ['filter', 'adjust', 'crop', 'text']
const VIDEO_TABS: Tab[] = ['filter', 'adjust', 'clip', 'text', 'music']

export function App() {
  const { doc, past, future, busy, error, media } = useStore()
  const [exporting, setExporting] = useState(false)
  const [over, setOver] = useState(false)
  const photo = doc.mode === 'photo' ? doc.photo : null
  const video = doc.mode === 'video' && doc.video?.clips.length ? doc.video : null
  const started = !!doc.photo || !!doc.video
  useShortcuts()
  useEffect(() => void checkRestore(), [])

  const drop = (files: File[]) => {
    if (!files.length || useStore.getState().busy) return
    if (video) void addToVideo(files)
    else void openFiles(files)
  }

  return (
    <div
      className="app" data-mode={doc.mode}
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={(e) => e.currentTarget.contains(e.relatedTarget as Node) || setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); drop([...e.dataTransfer.files]) }}
    >
      <header>
        <h1>Heimer Edit</h1>
        {started && (
          <>
            <Choice label="Bölüm" hideLabel value={doc.mode} onChange={setMode} options={[{ value: 'photo', label: 'Fotoğraf' }, { value: 'video', label: 'Video' }]} />
            <span className="spacer" />
            {photo && <FileButton accept="image/*" className="btn" onFiles={(f) => void replacePhoto(f)}><ImagePlus /><span>Başka fotoğraf</span></FileButton>}
            <button className="btn icon" onClick={undo} disabled={!past.length} aria-label="Geri al" title="Geri al (Ctrl+Z)"><Undo2 /></button>
            <button className="btn icon" onClick={redo} disabled={!future.length} aria-label="Yinele" title="Yinele (Ctrl+Shift+Z)"><Redo2 /></button>
            <button className="btn primary" disabled={!photo && !video} onClick={() => setExporting(true)}><Download />Kaydet</button>
          </>
        )}
      </header>

      {photo && media[photo.mediaId] ? <PhotoStage photo={photo} media={media[photo.mediaId]} />
        : video ? <VideoStage video={video} />
        : <Start mode={started ? doc.mode : null} />}
      {(photo || video) && <Side />}
      {video && <Timeline video={video} />}

      {over && <div className="dropping">{video ? 'Videoya eklemek için bırak' : 'Açmak için bırak'}</div>}
      {busy && <div className="toast" role="status">{busy}</div>}
      {error && (
        <div className="toast error" role="alert">
          <span>{error}</span>
          <button className="btn icon" aria-label="Kapat" onClick={() => useStore.setState({ error: null })}><X /></button>
        </div>
      )}
      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
    </div>
  )
}

function Start({ mode }: { mode: 'photo' | 'video' | null }) {
  const canRestore = useStore((s) => s.canRestore)
  const accept = mode === 'photo' ? 'image/*' : 'video/*,image/*,audio/*'
  return (
    <main className="start">
      <div>
        <h2>{mode === 'photo' ? 'Düzenleyeceğin fotoğrafı aç' : mode === 'video' ? 'Videona klip ekle' : 'Bir fotoğraf ya da video aç'}</h2>
        <p>Dosyayı buraya sürükleyebilirsin. Dosyaların bu cihazda kalır, hiçbir yere yüklenmez.</p>
        <div className="row">
          <FileButton
            accept={accept} multiple={mode !== 'photo'} className="btn primary big"
            onFiles={(f) => void (mode === 'video' ? addToVideo(f) : mode === 'photo' ? replacePhoto(f) : openFiles(f))}
          >Dosya seç</FileButton>
          {canRestore && !mode && <button className="btn big" onClick={() => void restore()}>Son çalışmaya devam et</button>}
        </div>
      </div>
    </main>
  )
}

function Side() {
  const { doc, tab, clipId, media } = useStore()
  const underPlayhead = useStore((s) => (s.doc.video ? clipAt(s.doc.video.clips, s.time)?.clip.id : null))
  const tabs = doc.mode === 'photo' ? PHOTO_TABS : VIDEO_TABS
  const active = tabs.includes(tab) ? tab : tabs[0]
  const clip = doc.mode === 'video' ? doc.video!.clips.find((c) => c.id === (clipId ?? underPlayhead)) ?? doc.video!.clips[0] : null
  const target = doc.mode === 'photo' ? doc.photo! : clip!
  const m = media[target.mediaId]
  const onLook = (key: string | null, fn: (l: Look) => void) =>
    clip ? editClip(key && `${key}-${clip.id}`, clip.id, (c) => fn(c.look)) : editPhoto(key, (p) => fn(p.look))
  const onAll = clip && doc.video!.clips.length > 1
    ? () => editVideo(null, (v) => { for (const c of v.clips) c.look = structuredClone(clip.look) })
    : undefined

  return (
    <aside className="side">
      <nav role="tablist" aria-label="Araçlar">
        {tabs.map((t) => {
          const [label, Icon] = TABS[t]
          return <button key={t} role="tab" aria-selected={t === active} onClick={() => useStore.setState({ tab: t })}><Icon />{label}</button>
        })}
      </nav>
      <div className="panel" role="tabpanel" aria-label={TABS[active][0]}>
        {active === 'filter' && <FilterPanel media={m} look={target.look} onChange={onLook} onAll={onAll} />}
        {active === 'adjust' && <AdjustPanel look={target.look} onChange={onLook} onAll={onAll} />}
        {active === 'crop' && <CropPanel photo={doc.photo!} media={m} />}
        {active === 'clip' && <ClipPanel clip={clip!} media={m} />}
        {active === 'text' && <TextPanel texts={target === doc.photo ? doc.photo.texts : doc.video!.texts} length={clip ? videoLength(doc.video!) : undefined} />}
        {active === 'music' && <MusicPanel video={doc.video!} media={media[doc.video!.music?.mediaId ?? ''] ?? null} />}
      </div>
    </aside>
  )
}

function useShortcuts() {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (document.querySelector('dialog[open]')) return
      const typing = el.matches('textarea, input:not([type=range]):not([type=checkbox])')
      const mod = e.ctrlKey || e.metaKey
      if (mod && !typing && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (mod && !typing && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      } else if (typing || mod) return
      else if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected()
      else if (useStore.getState().doc.mode !== 'video') return
      else if (e.key === ' ' && !el.matches('button')) {
        e.preventDefault()
        togglePlay()
      } else if (e.key.toLowerCase() === 's') split()
      else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !el.matches('input')) {
        const { doc, time } = useStore.getState()
        const d = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30)
        if (doc.video) useStore.setState({ playing: false, time: Math.min(videoLength(doc.video), Math.max(0, time + d)) })
      }
    }
    addEventListener('keydown', key)
    addEventListener('pointerup', sealHistory)
    addEventListener('change', sealHistory)
    return () => {
      removeEventListener('keydown', key)
      removeEventListener('pointerup', sealHistory)
      removeEventListener('change', sealHistory)
    }
  }, [])
}
