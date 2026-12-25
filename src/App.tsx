import { Bot, Download, FolderOpen, ImagePlus, Redo2, Settings, SlidersHorizontal, Undo2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { copyStyle, pasteStyle } from './actions'
import { addToVideo, checkRestore, closeProject, deleteSelected, duplicate, openFiles, redo, replacePhoto, sealHistory, setMode, split, undo, useStore } from './store'
import { videoLength } from './timeline'
import { AgentDialog } from './ui/AgentDialog'
import { Choice, FileButton } from './ui/controls'
import { ExportDialog } from './ui/ExportDialog'
import { Home } from './ui/Home'
import { Inspector, toggleKey } from './ui/Inspector'
import { Library } from './ui/Library'
import { Logo } from './ui/Logo'
import { NoticeButton } from './ui/NoticeButton'
import { PhotoStage } from './ui/PhotoStage'
import { SettingsDialog, UpdateButton } from './ui/SettingsDialog'
import { Studio } from './ui/Studio'
import { keepStudio } from './live/engine'
import { isLive, useStudio } from './live/state'
import { Timeline, togglePlay } from './ui/Timeline'
import { VideoStage } from './ui/VideoStage'

type Dialog = 'agent' | 'export' | 'settings' | null

export function App() {
  const { doc, past, future, busy, job, error, media, project, pane } = useStore()
  const view = useStudio((s) => s.view)
  const onAir = useStudio((s) => isLive(s.live))
  const recording = useStudio((s) => !!s.recording)
  const go = (to: 'photo' | 'video' | 'edit' | 'record' | 'live') => {
    const next = to === 'record' || to === 'live' ? to : null
    if (next) useStore.setState({ playing: false })
    else if (to !== 'edit') setMode(to as 'photo' | 'video')
    useStudio.setState({ view: next })
    keepStudio()
  }
  const [dialog, setDialog] = useState<Dialog>(null)
  const [over, setOver] = useState(false)
  const photo = doc.mode === 'photo' ? doc.photo : null
  const v = doc.video
  // Masaüstünde boş videoya sahneyle de başlanabilir.
  const video = doc.mode === 'video' && v && (window.desktop || v.clips.length || v.overlays.length || v.library.length) ? v : null
  const started = !!doc.photo || !!doc.video
  const canSave = !!photo || !!(video && videoLength(video))
  useShortcuts(() => canSave && !view && setDialog('export'))
  useEffect(() => void checkRestore(), [])

  const drop = (files: File[]) => {
    if (view || !files.length || useStore.getState().busy) return
    if (video) void addToVideo(files)
    else void openFiles(files)
  }

  return (
    <div
      className="app" data-mode={view ? 'studio' : doc.mode} data-pane={pane}
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={(e) => e.currentTarget.contains(e.relatedTarget as Node) || setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); drop([...e.dataTransfer.files]) }}
    >
      <header>
        <Logo />
        <h1>{project?.name ?? 'Makara'}</h1>
        {project && <button className="btn" onClick={() => void closeProject()}><FolderOpen /><span>Projeler</span></button>}
        {(started || window.desktop) && (
          <Choice
            label="Bölüm" hideLabel value={view ?? (started ? doc.mode : 'edit')} onChange={go}
            options={[
              ...(started ? [{ value: 'photo' as const, label: 'Fotoğraf' }, { value: 'video' as const, label: 'Video' }] : [{ value: 'edit' as const, label: 'Düzenle' }]),
              ...(window.desktop ? [{ value: 'record' as const, label: <>{recording && <i className="on-air" />}Kayıt</>, title: recording ? 'Kayıt sürüyor' : undefined }, { value: 'live' as const, label: <>{onAir && <i className="on-air" />}Yayın</>, title: onAir ? 'Yayındasın' : undefined }] : []),
            ]}
          />
        )}
        <span className="spacer" />
        <UpdateButton />
        <NoticeButton />
        {photo && !view && <FileButton accept="image/*" className="btn" onFiles={(f) => void replacePhoto(f)}><ImagePlus /><span>Başka fotoğraf</span></FileButton>}
        {started && !view && (
          <>
            <button className="btn icon" onClick={undo} disabled={!past.length} aria-label="Geri al" title="Geri al (Ctrl+Z)"><Undo2 /></button>
            <button className="btn icon" onClick={redo} disabled={!future.length} aria-label="Yinele" title="Yinele (Ctrl+Shift+Z)"><Redo2 /></button>
            {(photo || video) && <button className="btn icon only-narrow" aria-pressed={pane === 'inspect'} onClick={() => useStore.setState({ pane: pane === 'inspect' ? 'lib' : 'inspect' })} aria-label="Ayarlar paneli"><SlidersHorizontal /></button>}
          </>
        )}
        {window.desktop && <button className="btn icon" onClick={() => setDialog('agent')} aria-label="Yapay zekâ ile düzenle" title="Yapay zekâ ile düzenle"><Bot /></button>}
        <button className="btn icon" onClick={() => setDialog('settings')} aria-label="Uygulama ayarları" title="Uygulama ayarları"><Settings /></button>
        {started && !view && <button className="btn primary" disabled={!canSave} onClick={() => setDialog('export')} title="Kaydet (Ctrl+S)"><Download />Kaydet</button>}
      </header>

      {view ? <Studio view={view} /> : <>
      {(photo || video) && <Library />}
      {photo && media[photo.mediaId] ? <PhotoStage photo={photo} media={media[photo.mediaId]} />
        : video ? <VideoStage video={video} />
        : <Home mode={started ? doc.mode : null} />}
      {(photo || video) && <Inspector />}
      {video && <Timeline video={video} />}
      </>}

      {over && <div className="dropping">{video ? 'Videoya eklemek için bırak' : 'Açmak için bırak'}</div>}
      {busy ? <div className="toast" role="status"><Logo />{busy}</div>
        : job && <div className="toast job" role="status"><Logo /><span>{job.label}<progress max={1} value={job.progress || undefined} /></span></div>}
      {error && (
        <div className="toast error" role="alert">
          <span>{error}</span>
          <button className="btn icon" aria-label="Kapat" onClick={() => useStore.setState({ error: null })}><X /></button>
        </div>
      )}
      {dialog === 'agent' && <AgentDialog onClose={() => setDialog(null)} />}
      {dialog === 'export' && <ExportDialog onClose={() => setDialog(null)} />}
      {dialog === 'settings' && <SettingsDialog onClose={() => setDialog(null)} />}
    </div>
  )
}

const seek = (time: number) => {
  const v = useStore.getState().doc.video
  if (v) useStore.setState({ playing: false, time: Math.min(videoLength(v), Math.max(0, time)) })
}

function useShortcuts(onSave: () => void) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (document.querySelector('dialog[open]') || useStudio.getState().view) return
      const typing = el.matches('textarea, select, input:not([type=range]):not([type=checkbox]):not([type=color])')
      const k = e.key.toLowerCase()
      const run = (fn: () => void) => { e.preventDefault(); fn() }
      if (e.ctrlKey || e.metaKey) {
        if (k === 's') return run(onSave)
        if (typing) return
        if (k === 'z') return run(e.shiftKey ? redo : undo)
        if (k === 'y') return run(redo)
        if (e.shiftKey && k === 'c') return run(copyStyle)
        if (e.shiftKey && k === 'v') return run(pasteStyle)
        if (k === 'd') return run(duplicate)
        return
      }
      if (typing) return
      if (e.key === 'Delete' || e.key === 'Backspace') return deleteSelected()
      const { doc, time } = useStore.getState()
      if (doc.mode !== 'video' || !doc.video) return
      if (e.key === ' ' && !el.matches('button')) run(togglePlay)
      else if (k === 's') split()
      else if (k === 'k') toggleKey()
      else if (e.key === 'Home') run(() => seek(0))
      else if (e.key === 'End') run(() => seek(Infinity))
      else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !el.matches('input, [role=tab]')) seek(time + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30))
    }
    addEventListener('keydown', key)
    addEventListener('pointerup', sealHistory)
    addEventListener('change', sealHistory)
    return () => {
      removeEventListener('keydown', key)
      removeEventListener('pointerup', sealHistory)
      removeEventListener('change', sealHistory)
    }
  })
}
