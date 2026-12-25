import { Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ProjectInfo } from '../../electron/bridge'
import { ASPECT_SIZE, type Aspect } from '../model'
import { addToVideo, openFiles, openProject, replacePhoto, startBlank, useStore } from '../store'
import { FileButton } from './controls'
import { Sponsor } from './Sponsor'
import { CollageDialog } from './CollageDialog'
import { PhotoTemplates, Templates } from './Templates'

const when = new Intl.DateTimeFormat('tr', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const USE: Record<Aspect, string> = { '9:16': 'Reels, TikTok, Shorts', '4:5': 'Instagram akışı', '1:1': 'Kare gönderi', '16:9': 'YouTube' }

export function Home({ mode }: { mode: 'photo' | 'video' | null }) {
  const canRestore = useStore((s) => s.canRestore)
  const [projects, setProjects] = useState<ProjectInfo[]>([])
  const load = () => void window.desktop?.listProjects().then(setProjects)
  useEffect(() => { if (!mode) load() }, [mode])
  const [collage, setCollage] = useState(false)
  const accept = mode === 'photo' ? 'image/*' : 'video/*,image/*,audio/*,.json'
  return (
    <main className="start">
      <div className="start-main">
        <h2>{mode === 'photo' ? 'Düzenleyeceğin fotoğrafı aç' : mode === 'video' ? 'Videona klip ekle' : 'Makarayı sar, videonu kur'}</h2>
        <p>Dosyayı buraya sürükleyebilirsin. Dosyaların bu cihazda kalır, hiçbir yere yüklenmez.</p>
        <div className="row">
          <FileButton
            accept={accept} multiple={mode !== 'photo'} className="btn primary big"
            onFiles={(f) => void (mode === 'video' ? addToVideo(f) : mode === 'photo' ? replacePhoto(f) : openFiles(f))}
          >Dosya seç</FileButton>
          {canRestore && !mode && <button className="btn big" onClick={() => void openProject(null)}>Son çalışmaya devam et</button>}
          {mode !== 'video' && <button className="btn big" onClick={() => setCollage(true)}>Kolaj yap</button>}
        </div>
        {window.desktop && mode !== 'photo' && (
          <div className="formats" role="group" aria-label="Boş video">
            {(Object.keys(ASPECT_SIZE) as Aspect[]).map((a) => {
              const [w, h] = ASPECT_SIZE[a]
              return (
                <button key={a} onClick={() => void startBlank(a)} aria-label={`Boş ${a} video, ${USE[a]}`}>
                  <span style={{ aspectRatio: `${w} / ${h}`, height: Math.min(40, (40 * h) / w) }} />
                  <div><b>{a}</b>{USE[a]}</div>
                </button>
              )
            })}
          </div>
        )}
        <p className="maker">Geliştirici: <a href="https://github.com/elcrezoo" target="_blank" rel="noreferrer">elcrezoo</a></p>
      </div>
      <div className="start-side">
        {projects.length > 0 && !mode && (
          <section className="projects" aria-label="Projeler">
            <h3>Projelerin</h3>
            <ul>{projects.map((p) => <Project key={p.dir} p={p} reload={load} />)}</ul>
          </section>
        )}
        {mode !== 'photo' && <Templates />}
        {mode !== 'video' && <PhotoTemplates />}
        <Sponsor place="ana" />
      </div>
      {collage && <CollageDialog onClose={() => setCollage(false)} />}
    </main>
  )
}

function Project({ p, reload }: { p: ProjectInfo; reload: () => void }) {
  const [naming, setNaming] = useState(false)
  const [asking, setAsking] = useState(false)
  const rename = async (name: string) => {
    setNaming(false)
    if (!name.trim() || name === p.name) return
    await window.desktop!.renameProject(p.dir, name).catch((e: Error) => useStore.setState({ error: `Ad değiştirilemedi: ${e.message}` }))
    reload()
  }
  return (
    <li>
      <button className="project" onClick={() => void openProject(p)}>
        <span className="cover">{p.cover && <img src={p.cover} alt="" />}</span>
        {!naming && <b>{p.name}</b>}
        <span>{when.format(p.savedAt)}</span>
      </button>
      {naming && <input autoFocus aria-label="Proje adı" defaultValue={p.name} onFocus={(e) => e.target.select()} onBlur={(e) => void rename(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setNaming(false) }} />}
      <span className="project-tools">
        {asking ? (
          <>
            <button className="btn" onClick={() => void window.desktop!.trashProject(p.dir).then(reload)}>Çöpe taşı</button>
            <button className="btn" onClick={() => setAsking(false)}>Vazgeç</button>
          </>
        ) : (
          <>
            <button className="btn icon" onClick={() => setNaming(true)} aria-label={`${p.name} adını değiştir`} title="Adını değiştir"><Pencil /></button>
            <button className="btn icon" onClick={() => setAsking(true)} aria-label={`${p.name} projesini sil`} title="Sil"><Trash2 /></button>
          </>
        )}
      </span>
    </li>
  )
}
