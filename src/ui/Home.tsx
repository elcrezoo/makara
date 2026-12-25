import { useEffect, useState } from 'react'
import type { ProjectInfo } from '../../electron/bridge'
import { addToVideo, openFiles, openProject, replacePhoto, startBlank, useStore } from '../store'
import { FileButton } from './controls'

const when = new Intl.DateTimeFormat('tr', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

export function Home({ mode }: { mode: 'photo' | 'video' | null }) {
  const canRestore = useStore((s) => s.canRestore)
  const [projects, setProjects] = useState<ProjectInfo[]>([])
  useEffect(() => { if (!mode) void window.desktop?.listProjects().then(setProjects) }, [mode])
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
          {window.desktop && mode !== 'photo' && <button className="btn big" onClick={() => void startBlank()}>Boş videoyla başla</button>}
          {canRestore && !mode && <button className="btn big" onClick={() => void openProject(null)}>Son çalışmaya devam et</button>}
        </div>
      </div>
      {projects.length > 0 && (
        <nav className="projects" aria-label="Projeler">
          <h3>Projelerin</h3>
          {projects.map((p) => (
            <button key={p.dir} onClick={() => void openProject(p)}><b>{p.name}</b><span>{when.format(p.savedAt)}</span></button>
          ))}
        </nav>
      )}
    </main>
  )
}
