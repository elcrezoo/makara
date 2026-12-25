import type { ProjectInfo } from '../electron/bridge'
import { pruneFiles, readDoc, readFile, saveDoc, saveFile } from './db'
import { loadMedia, type Media, type Origin } from './engine/media'
import { upgradeDoc, type Doc } from './model'

/** Masaüstünde proje.json, tarayıcıda IndexedDB. */
type ProjectFile = { surum: 1; doc: Doc; files: Record<string, { name: string; path: string }> }

export type Loaded = { doc: Doc; media: Record<string, Media>; missing: string[] }

export function mediaIds(doc: Doc): Set<string> {
  const v = doc.video
  const ids = [doc.photo?.mediaId, doc.photo?.backdrop?.mediaId, doc.photo?.original, ...(doc.photo?.layers ?? []).map((x) => x.mediaId), ...(v ? [...v.clips, ...v.overlays, ...v.audio].map((x) => x.mediaId) : []), ...(v?.library ?? [])]
  // Sahnelerin değişkenlerinde geçen fotoğraflar da projenin parçasıdır.
  for (const s of Object.values(v?.scenes ?? {})) ids.push(...Object.values(s.vars).filter((x) => /^[a-z0-9]{6,8}$/.test(x)))
  return new Set(ids.filter((x): x is string => !!x && !v?.scenes[x]))
}

export async function originOf(path: string): Promise<(Origin & { name: string }) | null> {
  return window.desktop!.register(path)
}

export function saveMedia(m: Media) {
  if (!window.desktop && m.file) void saveFile(m.id, { name: m.name, file: m.file })
}

export async function save(project: ProjectInfo | null, doc: Doc, media: Record<string, Media>, cover: string | null) {
  if (!window.desktop) return void saveDoc(doc)
  if (!project) return
  const files: ProjectFile['files'] = {}
  for (const id of mediaIds(doc)) if (media[id]?.path) files[id] = { name: media[id].name, path: media[id].path! }
  await window.desktop.writeProject(project.dir, { surum: 1, doc, files } satisfies ProjectFile, cover)
}

export const hasSaved = async () => {
  if (window.desktop) return false
  const doc = await readDoc()
  return !!(doc?.photo || doc?.video?.clips.length)
}

export async function load(project: ProjectInfo | null): Promise<Loaded | null> {
  const stored = window.desktop ? ((await window.desktop.readProject(project!.dir)) as ProjectFile) : null
  const raw = stored?.doc ?? (await readDoc())
  if (!raw) return null
  const doc = upgradeDoc(raw)
  const media: Record<string, Media> = {}
  const missing: string[] = []
  await Promise.all([...mediaIds(doc)].map(async (id) => {
    const file = stored ? stored.files[id] : await readFile(id)
    if (!file) return
    try {
      const from = 'path' in file ? await originOf(file.path) : { file: file.file }
      if (!from) throw new Error('dosya yok')
      media[id] = await loadMedia(id, file.name, from)
    } catch (e) {
      console.warn(e)
      missing.push('path' in file ? file.path : file.name)
    }
  }))
  if (!window.desktop) void pruneFiles(new Set(mediaIds(doc)))
  if (doc.photo && !media[doc.photo.mediaId]) doc.photo = null
  if (doc.photo) {
    const p = doc.photo
    p.layers = p.layers.filter((x) => media[x.mediaId])
    if (p.backdrop?.mediaId && !media[p.backdrop.mediaId]) p.backdrop = null
  }
  const v = doc.video
  if (v) {
    const here = (x: { mediaId: string }) => !!media[x.mediaId] || !!v.scenes[x.mediaId]
    v.clips = v.clips.filter(here)
    v.overlays = v.overlays.filter(here)
    v.library = v.library.filter((id) => media[id])
    v.audio = v.audio.filter(here).map((a) => ({ ...a, out: Math.min(a.out, media[a.mediaId].duration) }))
  }
  return { doc, media, missing }
}
