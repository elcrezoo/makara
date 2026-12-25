import { Bot, Clapperboard, Crop, Download, FolderOpen, ImagePlus, Music2, Redo2, Scissors, SlidersHorizontal, Sparkles, Type, Undo2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Look } from './model'
import {
  addToVideo, checkRestore, closeProject, deleteSelected, editClip, editOverlay, editPhoto, editVideo, findItem, openFiles, redo, replacePhoto,
  sealHistory, setMode, split, undo, useStore, type Tab,
} from './store'
import { clipAt, videoLength } from './timeline'
import { Choice, FileButton } from './ui/controls'
import { AgentDialog } from './ui/AgentDialog'
import { ExportDialog } from './ui/ExportDialog'
import { Home } from './ui/Home'
import { AdjustPanel, AudioPanel, ClipPanel, CropPanel, FilterPanel, OverlayPanel, TextPanel } from './ui/Panels'
import { PhotoStage } from './ui/PhotoStage'
import { ScenePanel } from './ui/ScenePanel'
import { Timeline, togglePlay } from './ui/Timeline'
import { VideoStage } from './ui/VideoStage'

const TABS: Record<Tab, [string, typeof Crop]> = {
  filter: ['Filtre', Sparkles], adjust: ['Renk', SlidersHorizontal], crop: ['Kırp', Crop],
  clip: ['Klip', Scissors], text: ['Yazı', Type], audio: ['Ses', Music2], scene: ['Sahne', Clapperboard],
}
const PHOTO_TABS: Tab[] = ['filter', 'adjust', 'crop', 'text']
const VIDEO_TABS: Tab[] = ['filter', 'adjust', 'clip', 'text', 'audio', ...(window.desktop ? ['scene' as const] : [])]

export function App() {
  const { doc, past, future, busy, error, media, project } = useStore()
  const [agent, setAgent] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [over, setOver] = useState(false)
  const photo = doc.mode === 'photo' ? doc.photo : null
  const v = doc.video
  // Masaüstünde boş videoya sahneyle de başlanabilir.
  const video = doc.mode === 'video' && v && (window.desktop || v.clips.length || v.overlays.length) ? v : null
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
        {project && <button className="btn icon" onClick={() => void closeProject()} aria-label="Projeler" title="Projeler"><FolderOpen /></button>}
        <h1>{project?.name ?? 'Heimer Edit'}</h1>
        {started && (
          <>
            <Choice label="Bölüm" hideLabel value={doc.mode} onChange={setMode} options={[{ value: 'photo', label: 'Fotoğraf' }, { value: 'video', label: 'Video' }]} />
            <span className="spacer" />
            {photo && <FileButton accept="image/*" className="btn" onFiles={(f) => void replacePhoto(f)}><ImagePlus /><span>Başka fotoğraf</span></FileButton>}
            <button className="btn icon" onClick={undo} disabled={!past.length} aria-label="Geri al" title="Geri al (Ctrl+Z)"><Undo2 /></button>
            <button className="btn icon" onClick={redo} disabled={!future.length} aria-label="Yinele" title="Yinele (Ctrl+Shift+Z)"><Redo2 /></button>
            <button className="btn primary" disabled={!photo && !(video && videoLength(video))} onClick={() => setExporting(true)}><Download />Kaydet</button>
          </>
        )}
        {window.desktop && !started && <span className="spacer" />}
        {window.desktop && <button className="btn icon" onClick={() => setAgent(true)} aria-label="Yapay zekâ ile düzenle" title="Yapay zekâ ile düzenle"><Bot /></button>}
      </header>

      {photo && media[photo.mediaId] ? <PhotoStage photo={photo} media={media[photo.mediaId]} />
        : video ? <VideoStage video={video} />
        : <Home mode={started ? doc.mode : null} />}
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
      {agent && <AgentDialog onClose={() => setAgent(false)} />}
      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
    </div>
  )
}

function Side() {
  const { doc, tab, itemId, media } = useStore()
  const underPlayhead = useStore((s) => (s.doc.video ? clipAt(s.doc.video.clips, s.time)?.clip.id : null))
  const v = doc.mode === 'video' ? doc.video! : null
  const tabs = v ? VIDEO_TABS : PHOTO_TABS
  const active = tabs.includes(tab) ? tab : tabs[0]
  const picked = v && findItem(v, itemId)
  const audio = v?.audio.find((a) => a.id === itemId) ?? null
  const layer = v?.overlays.find((o) => o.id === itemId) ?? null
  const clip = v && !layer ? v.clips.find((c) => c.id === itemId) ?? v.clips.find((c) => c.id === underPlayhead) ?? v.clips[0] ?? null : null
  const target = v ? layer ?? clip : doc.photo!
  const m = target && media[target.mediaId]
  const onLook = (key: string | null, fn: (l: Look) => void) => {
    if (layer) editOverlay(key && `${key}-${layer.id}`, layer.id, (o) => fn(o.look))
    else if (clip) editClip(key && `${key}-${clip.id}`, clip.id, (c) => fn(c.look))
    else editPhoto(key, (p) => fn(p.look))
  }
  const onAll = clip && v!.clips.length > 1
    ? () => editVideo(null, (d) => { for (const c of d.clips) c.look = structuredClone(clip.look) })
    : undefined
  const needs = active === 'filter' || active === 'adjust' || active === 'clip'

  return (
    <aside className="side">
      <nav role="tablist" aria-label="Araçlar">
        {tabs.map((t) => {
          const [label, Icon] = TABS[t]
          return <button key={t} role="tab" aria-selected={t === active} onClick={() => useStore.setState({ tab: t })}><Icon />{label}</button>
        })}
      </nav>
      <div className="panel" role="tabpanel" aria-label={TABS[active][0]}>
        {needs && !m && <p className="hint">{target ? 'Sahne hazırlanıyor.' : 'Önce videoya bir klip veya sahne ekle.'}</p>}
        {active === 'filter' && m && <FilterPanel media={m} look={target.look} onChange={onLook} onAll={onAll} />}
        {active === 'adjust' && m && <AdjustPanel look={target.look} onChange={onLook} onAll={onAll} />}
        {active === 'crop' && <CropPanel photo={doc.photo!} media={m!} />}
        {active === 'clip' && m && layer && <OverlayPanel item={layer} media={m} />}
        {active === 'clip' && m && clip && <ClipPanel clip={clip} media={m} first={clip.id === v!.clips[0].id} />}
        {active === 'text' && <TextPanel texts={v ? v.texts : doc.photo!.texts} length={v ? videoLength(v) : undefined} />}
        {active === 'audio' && <AudioPanel video={v!} media={media} item={audio} />}
        {active === 'scene' && <ScenePanel video={v!} sceneId={picked && v!.scenes[picked.mediaId] ? picked.mediaId : null} />}
      </div>
    </aside>
  )
}

function useShortcuts() {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (document.querySelector('dialog[open]')) return
      const typing = el.matches('textarea, input:not([type=range]):not([type=checkbox]):not([type=color])')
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
