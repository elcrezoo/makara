import { create } from 'zustand'
import { loadMedia, type Media } from './engine/media'
import { pruneFiles, readDoc, readFile, saveDoc, saveFile } from './db'
import { nearestAspect, newClip, newGeometry, newLook, newText, uid, type Clip, type Doc, type PhotoDoc, type TextLayer, type VideoDoc } from './model'
import { clipAt, moveClip, splitAt, videoLength } from './timeline'

export type Tab = 'filter' | 'adjust' | 'crop' | 'clip' | 'text' | 'music'

type State = {
  doc: Doc
  past: Doc[]
  future: Doc[]
  media: Record<string, Media>
  tab: Tab
  clipId: string | null
  textId: string | null
  time: number
  playing: boolean
  busy: string | null
  error: string | null
  canRestore: boolean
}

const EMPTY: Doc = { mode: 'photo', photo: null, video: null }

export const useStore = create<State>(() => ({
  doc: EMPTY, past: [], future: [], media: {}, tab: 'filter', clipId: null, textId: null,
  time: 0, playing: false, busy: null, error: null, canRestore: false,
}))

const get = useStore.getState
const set = useStore.setState

let lastKey: string | null = null
/** Sürükleme veya kaydırma bitti: sonraki değişiklik ayrı bir geri alma adımı olur. */
export const sealHistory = () => { lastKey = null }

let saveTimer = 0
function scheduleSave() {
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => void saveDoc(get().doc), 500)
}

/** Belgeyi değiştirir. Aynı `key` ile art arda gelen değişiklikler tek geri alma adımıdır. */
export function edit(key: string | null, fn: (d: Doc) => void) {
  const { doc, past } = get()
  const next = structuredClone(doc)
  fn(next)
  const merge = key !== null && key === lastKey
  lastKey = key
  set({ doc: next, past: merge ? past : [...past.slice(-99), doc], future: [] })
  scheduleSave()
}

/** Bir bölümü ilk kez doldurur. Geri alma, açılan dosyayı kapatmasın diye geçmişteki kopyalara da işlenir. */
function fill(slot: Pick<Doc, 'photo'> | Pick<Doc, 'video'>) {
  sealHistory()
  set((s) => ({
    doc: { ...s.doc, ...slot }, past: s.past.map((d) => ({ ...d, ...slot })), future: s.future.map((d) => ({ ...d, ...slot })),
  }))
  scheduleSave()
}

export const editPhoto = (key: string | null, fn: (p: PhotoDoc) => void) => edit(key, (d) => { if (d.photo) fn(d.photo) })
export const editVideo = (key: string | null, fn: (v: VideoDoc) => void) => edit(key, (d) => { if (d.video) fn(d.video) })
export const editClip = (key: string | null, id: string, fn: (c: Clip) => void) =>
  editVideo(key, (v) => { const c = v.clips.find((x) => x.id === id); if (c) fn(c) })

const textsOf = (d: Doc) => (d.mode === 'photo' ? d.photo?.texts : d.video?.texts) ?? []
export const editText = (key: string | null, id: string, fn: (t: TextLayer) => void) =>
  edit(key, (d) => { const t = textsOf(d).find((x) => x.id === id); if (t) fn(t) })

function travel(from: 'past' | 'future') {
  const s = get()
  const stack = s[from]
  if (!stack.length) return
  sealHistory()
  // Değişiklik hangi bölümde yapıldıysa oraya dönülür ki neyin geri alındığı görülsün.
  const doc = stack[stack.length - 1]
  const other = from === 'past' ? 'future' : 'past'
  set({ doc, [from]: stack.slice(0, -1), [other]: [...s[other], { ...s.doc, mode: doc.mode }] } as Partial<State>)
  fixSelection()
  scheduleSave()
}
export const undo = () => travel('past')
export const redo = () => travel('future')

/** Silinen veya geri alınan öğeler seçili kalmasın, zaman videonun dışına taşmasın. */
function fixSelection() {
  const { doc, clipId, textId, time } = get()
  set({
    clipId: doc.video?.clips.some((c) => c.id === clipId) ? clipId : null,
    textId: textsOf(doc).some((t) => t.id === textId) ? textId : null,
    time: doc.video ? Math.min(time, videoLength(doc.video)) : 0,
  })
}

async function importFiles(files: File[]): Promise<Media[]> {
  const out: Media[] = []
  const errors: string[] = []
  for (const [i, f] of files.entries()) {
    set({ busy: files.length > 1 ? `Dosyalar açılıyor (${i + 1}/${files.length})` : `${f.name} açılıyor` })
    try {
      const m = await loadMedia(uid(), f.name, f)
      set((s) => ({ media: { ...s.media, [m.id]: m } }))
      out.push(m)
      void saveFile(m.id, { name: f.name, file: f })
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e))
    }
  }
  set({ busy: null, error: errors.length ? errors.join('\n') : null })
  return out
}

const PHOTO_SECONDS = 4

function addClips(items: Media[]) {
  const clips = items.filter((m) => m.kind !== 'audio')
    .map((m) => newClip(m.id, m.kind as 'video' | 'image', m.kind === 'image' ? PHOTO_SECONDS : m.duration))
  const audio = items.find((m) => m.kind === 'audio')
  if (!clips.length && !audio) return
  const music = audio ? { mediaId: audio.id, volume: 0.6, offset: 0, fadeOut: true } : null
  if (!get().doc.video) {
    const first = items.find((m) => m.kind !== 'audio')
    fill({ video: { aspect: first ? nearestAspect(first.width, first.height) : '9:16', clips, texts: [], music } })
  } else {
    editVideo(null, (v) => {
      v.clips.push(...clips)
      if (music) v.music = music
    })
  }
  if (clips.length) set({ clipId: clips[0].id })
}

/** Başlangıç ekranı: tek fotoğraf fotoğraf düzenleyicide, diğer her şey videoda açılır. */
export async function openFiles(files: File[]) {
  const items = await importFiles(files)
  if (!items.length) return
  if (items.length === 1 && items[0].kind === 'image') return openPhoto(items[0])
  setMode('video')
  addClips(items)
}

function openPhoto(m: Media) {
  setMode('photo')
  const photo: PhotoDoc = { mediaId: m.id, look: newLook(), geometry: newGeometry(), texts: [] }
  if (get().doc.photo) edit(null, (d) => { d.photo = photo })
  else fill({ photo })
  set({ textId: null, tab: 'filter' })
}

export async function replacePhoto(files: File[]) {
  const [m] = await importFiles(files.slice(0, 1))
  if (m?.kind === 'image') openPhoto(m)
  else if (m) set({ error: `${m.name} bir fotoğraf değil. Video için Video bölümüne geç.` })
}

export const addToVideo = async (files: File[]) => addClips(await importFiles(files))

export function setMode(mode: Doc['mode']) {
  if (mode === get().doc.mode) return
  // Bölüm değiştirmek bir düzenleme değildir, geri alma geçmişine girmez.
  set((s) => ({ doc: { ...s.doc, mode }, textId: null, playing: false, tab: 'filter' }))
  scheduleSave()
}

export function addText() {
  const { doc, time } = get()
  const len = doc.video ? videoLength(doc.video) : 0
  const start = Math.max(0, Math.min(time, len - 1))
  const t = newText(start, doc.mode === 'video' ? Math.min(start + 3, len) : 3)
  edit(null, (d) => { textsOf(d).push(t) })
  set({ textId: t.id, tab: 'text' })
}

export function split() {
  const { doc, time } = get()
  const clips = doc.video && splitAt(doc.video.clips, time)
  if (!clips) return
  editVideo(null, (v) => { v.clips = clips })
  set({ clipId: clipAt(clips, time)?.clip.id ?? null })
}

export function duplicateClip() {
  const { clipId } = get()
  const id = uid()
  editVideo(null, (v) => {
    const i = v.clips.findIndex((c) => c.id === clipId)
    if (i >= 0) v.clips.splice(i + 1, 0, { ...structuredClone(v.clips[i]), id })
  })
  set({ clipId: id })
}

export const reorder = (from: number, to: number) => editVideo(null, (v) => { v.clips = moveClip(v.clips, from, to) })

export function deleteSelected() {
  const { textId, clipId, doc } = get()
  if (textId) {
    edit(null, (d) => {
      const list = textsOf(d)
      const i = list.findIndex((t) => t.id === textId)
      if (i >= 0) list.splice(i, 1)
    })
  } else if (doc.mode === 'video' && clipId) {
    editVideo(null, (v) => { v.clips = v.clips.filter((c) => c.id !== clipId) })
  } else return
  fixSelection()
}

/** Açılışta: önceki çalışma varsa başlangıç ekranında devam etmeyi önerir. */
export async function checkRestore() {
  const doc = await readDoc()
  if (doc?.photo || doc?.video?.clips.length) set({ canRestore: true })
}

export async function restore() {
  const doc = await readDoc()
  if (!doc) return
  const ids = new Set([doc.photo?.mediaId, doc.video?.music?.mediaId, ...(doc.video?.clips.map((c) => c.mediaId) ?? [])]
    .filter((x): x is string => !!x))
  set({ busy: 'Önceki çalışma açılıyor' })
  const media: Record<string, Media> = {}
  for (const id of ids) {
    const f = await readFile(id)
    try {
      if (f) media[id] = await loadMedia(id, f.name, f.file)
    } catch (e) {
      console.warn(e)
    }
  }
  const missing = [...ids].some((id) => !media[id])
  if (doc.photo && !media[doc.photo.mediaId]) doc.photo = null
  if (doc.video) {
    doc.video.clips = doc.video.clips.filter((c) => media[c.mediaId])
    if (doc.video.music && !media[doc.video.music.mediaId]) doc.video.music = null
  }
  set({
    doc, media, past: [], future: [], busy: null, canRestore: false, clipId: doc.video?.clips[0]?.id ?? null,
    error: missing ? 'Bazı dosyalar bu cihazda bulunamadı, onlar çalışmadan çıkarıldı.' : null,
  })
  void pruneFiles(ids)
}
