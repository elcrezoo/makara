import { create } from 'zustand'
import type { ProjectInfo } from '../electron/bridge'
import { loadMedia, type Media, type Origin } from './engine/media'
import { sceneKey, sceneMedia } from './engine/scenes'
import {
  nearestAspect, newAudio, newClip, newGeometry, newLook, newOverlay, newText, newVideo, uid,
  type AudioItem, type Clip, type Doc, type Overlay, type PhotoDoc, type Scene, type TextLayer, type VideoDoc,
} from './model'
import { hasSaved, load, originOf, save, saveMedia } from './persist'
import { TEMPLATES } from './scene'
import { clipAt, clipsLength, moveClip, overlayEnd, parseSubtitles, splitAt, splitItem, videoLength } from './timeline'

export type Tab = 'filter' | 'adjust' | 'crop' | 'clip' | 'text' | 'audio' | 'scene'
export type SceneStatus = { progress: number } | { error: string }

type State = {
  project: ProjectInfo | null
  doc: Doc
  past: Doc[]
  future: Doc[]
  media: Record<string, Media>
  scenes: Record<string, SceneStatus>
  tab: Tab
  /** Seçili klip, katman veya ses. */
  itemId: string | null
  textId: string | null
  time: number
  playing: boolean
  busy: string | null
  error: string | null
  canRestore: boolean
}

const EMPTY: Doc = { mode: 'photo', photo: null, video: null }
const FRESH = {
  doc: EMPTY, past: [], future: [], media: {}, scenes: {}, tab: 'filter' as Tab, itemId: null, textId: null, time: 0, playing: false,
}

export const useStore = create<State>(() => ({ ...FRESH, project: null, busy: null, error: null, canRestore: false }))

const get = useStore.getState
const set = useStore.setState

let lastKey: string | null = null
/** Sürükleme veya kaydırma bitti: sonraki değişiklik ayrı bir geri alma adımı olur. */
export const sealHistory = () => { lastKey = null }

let saveTimer = 0
async function saveNow() {
  if (!saveTimer) return
  clearTimeout(saveTimer)
  saveTimer = 0
  const { project, doc, media } = get()
  await save(project, doc, media).catch((e) => set({ error: `Proje kaydedilemedi: ${e instanceof Error ? e.message : e}` }))
}
function scheduleSave() {
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => void saveNow(), 500)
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
export const editOverlay = (key: string | null, id: string, fn: (o: Overlay) => void) =>
  editVideo(key, (v) => { const o = v.overlays.find((x) => x.id === id); if (o) fn(o) })
export const editAudio = (key: string | null, id: string, fn: (a: AudioItem) => void) =>
  editVideo(key, (v) => { const a = v.audio.find((x) => x.id === id); if (a) fn(a) })

export const textsOf = (d: Doc) => (d.mode === 'photo' ? d.photo?.texts : d.video?.texts) ?? []
export const editText = (key: string | null, id: string, fn: (t: TextLayer) => void) =>
  edit(key, (d) => { const t = textsOf(d).find((x) => x.id === id); if (t) fn(t) })

function travel(from: 'past' | 'future') {
  const s = get()
  const stack = s[from]
  if (!stack.length) return false
  sealHistory()
  // Değişiklik hangi bölümde yapıldıysa oraya dönülür ki neyin geri alındığı görülsün.
  const doc = stack[stack.length - 1]
  const other = from === 'past' ? 'future' : 'past'
  set({ doc, [from]: stack.slice(0, -1), [other]: [...s[other], { ...s.doc, mode: doc.mode }] } as Partial<State>)
  fixSelection()
  scheduleSave()
  return true
}
export const undo = () => travel('past')
export const redo = () => travel('future')

export const findItem = (v: VideoDoc | null, id: string | null): Clip | Overlay | AudioItem | undefined =>
  id && v ? [...v.clips, ...v.overlays, ...v.audio].find((x) => x.id === id) : undefined

/** Silinen veya geri alınan öğeler seçili kalmasın, zaman videonun dışına taşmasın. */
function fixSelection() {
  const { doc, itemId, textId, time } = get()
  set({
    itemId: findItem(doc.video, itemId) ? itemId : null,
    textId: textsOf(doc).some((t) => t.id === textId) ? textId : null,
    time: doc.video ? Math.min(time, videoLength(doc.video)) : 0,
  })
}

// --- Projeler (masaüstü) ------------------------------------------------------

export async function startProject(name: string) {
  await saveNow()
  const project = await window.desktop!.createProject(name)
  set({ ...FRESH, project, error: null })
}

export async function openProject(project: ProjectInfo | null): Promise<string[]> {
  if (project) await saveNow()
  set({ busy: 'Çalışma açılıyor' })
  try {
    const r = await load(project)
    if (!r) return []
    set({
      ...FRESH, project, doc: r.doc, media: r.media, canRestore: false, itemId: r.doc.video?.clips[0]?.id ?? null,
      error: r.missing.length ? `Bu dosyalar bulunamadı ve çalışmadan çıkarıldı:\n${r.missing.join('\n')}` : null,
    })
    return r.missing
  } catch (e) {
    set({ error: `Proje açılamadı: ${e instanceof Error ? e.message : e}` })
    throw e
  } finally {
    set({ busy: null })
  }
}

export async function closeProject() {
  await saveNow()
  set({ ...FRESH, project: null })
}

const needProject = async (name: string) => {
  if (window.desktop && !get().project) await startProject(name)
}

/** Boş bir video ile başlar; sahneler ve yazılar kendi başına da video olabilir. */
export async function startBlank() {
  await needProject('Adsız')
  setMode('video')
  if (!get().doc.video) fill({ video: newVideo('9:16') })
  set({ tab: 'scene' })
}

// --- Dosya ekleme -------------------------------------------------------------

async function importOrigins(list: { name: string; from: () => Promise<Origin | null> }[]): Promise<Media[]> {
  const out: Media[] = []
  const errors: string[] = []
  for (const [i, { name, from }] of list.entries()) {
    set({ busy: list.length > 1 ? `Dosyalar açılıyor (${i + 1}/${list.length})` : `${name} açılıyor` })
    try {
      const origin = await from()
      if (!origin) throw new Error(`${name} bulunamadı.`)
      const m = await loadMedia(uid(), name, origin)
      set((s) => ({ media: { ...s.media, [m.id]: m } }))
      out.push(m)
      saveMedia(m)
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e))
    }
  }
  set({ busy: null, error: errors.length ? errors.join('\n') : null })
  return out
}

const importFiles = (files: File[]) => importOrigins(files.map((f) => ({
  name: f.name,
  from: async () => {
    const path = window.desktop?.pathOf(f)
    return path ? originOf(path) : { file: f }
  },
})))

export const importPaths = (paths: string[]) =>
  importOrigins(paths.map((p) => ({ name: p.split(/[\\/]/).at(-1)!, from: () => originOf(p) })))

const PHOTO_SECONDS = 4
const kindOf = (m: Media) => m.kind as 'video' | 'image'
export const mediaSeconds = (m: Media) => (m.kind === 'image' ? PHOTO_SECONDS : m.duration)

/** Video ve fotoğraflar ana sıraya, ses dosyaları ses kanalına eklenir. */
export function addClips(items: Media[]): string[] {
  const clips = items.filter((m) => m.kind !== 'audio').map((m) => newClip(m.id, kindOf(m), mediaSeconds(m)))
  const at = get().doc.video?.audio.length ? get().time : 0
  const audio = items.filter((m) => m.kind === 'audio').map((m) => newAudio(m.id, at, m.duration))
  if (!clips.length && !audio.length) return []
  const v = get().doc.video
  const first = items.find((m) => m.kind !== 'audio')
  if (!v) {
    fill({ video: { ...newVideo(first ? nearestAspect(first.width, first.height) : '9:16'), clips, audio } })
  } else {
    editVideo(null, (d) => {
      d.clips.push(...clips)
      d.audio.push(...audio)
    })
  }
  set({ itemId: (clips[0] ?? audio[0]).id, textId: null })
  return [...clips, ...audio].map((x) => x.id)
}

export function addOverlay(m: Media, start = get().time): string {
  const o = newOverlay(m.id, kindOf(m), mediaSeconds(m), start, 0.5)
  editVideo(null, (v) => { v.overlays.push(o) })
  set({ itemId: o.id, textId: null, tab: 'clip' })
  return o.id
}

/** Başlangıç ekranı: tek fotoğraf fotoğraf düzenleyicide, diğer her şey videoda açılır. */
export async function openFiles(files: File[]) {
  await needProject(files[0].name.replace(/\.[^.]+$/, ''))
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

export async function addToVideo(files: File[]) {
  const subs = files.filter((f) => /\.(srt|vtt)$/i.test(f.name))
  for (const f of subs) addSubtitles(await f.text())
  const rest = files.filter((f) => !subs.includes(f))
  if (rest.length) addClips(await importFiles(rest))
}

export async function addOverlayFiles(files: File[]) {
  for (const m of await importFiles(files)) if (m.kind !== 'audio') addOverlay(m)
}

export const importOne = async (file: File) => (await importFiles([file]))[0] as Media | undefined

/** Altyazı satırlarını, kelime kelime gelen kutulu yazılar olarak ekler. */
export function addSubtitles(src: string): number {
  const cues = parseSubtitles(src)
  if (!cues.length) {
    set({ error: 'Altyazı dosyasında okunabilir satır bulunamadı. SRT veya VTT dosyası seç.' })
    return 0
  }
  const v = get().doc.video
  const y = v?.aspect === '16:9' ? 0.86 : 0.76
  editVideo(null, (d) => {
    d.texts.push(...cues.map((c) => ({ ...newText(c.start, c.end), text: c.text, size: 0.06, style: 'outline' as const, y, enter: 'words' as const })))
  })
  return cues.length
}

export function setMode(mode: Doc['mode']) {
  if (mode === get().doc.mode) return
  // Bölüm değiştirmek bir düzenleme değildir, geri alma geçmişine girmez.
  set((s) => ({ doc: { ...s.doc, mode }, textId: null, playing: false, tab: 'filter' }))
  scheduleSave()
}

// --- Düzenleme ------------------------------------------------------------------

export function addText() {
  const { doc, time } = get()
  const len = doc.video ? videoLength(doc.video) : 0
  const start = Math.max(0, Math.min(time, len - 1))
  const t = newText(start, doc.mode === 'video' ? Math.min(start + 3, Math.max(len, 1)) : 3)
  edit(null, (d) => { textsOf(d).push(t) })
  set({ textId: t.id, tab: 'text' })
}

/** Seçili katman veya ses varsa onu, yoksa ana klibi böler. */
export function split(): boolean {
  const { doc, time, itemId } = get()
  const v = doc.video
  if (!v) return false
  for (const key of ['overlays', 'audio'] as const) {
    const i = v[key].findIndex((x) => x.id === itemId)
    if (i < 0) continue
    const parts = splitItem(v[key][i], time)
    if (!parts) return false
    editVideo(null, (d) => { (d[key] as unknown[]).splice(i, 1, ...parts) })
    set({ itemId: parts[1].id })
    return true
  }
  const clips = splitAt(v.clips, time)
  if (!clips) return false
  editVideo(null, (d) => { d.clips = clips })
  set({ itemId: clipAt(clips, time)?.clip.id ?? null })
  return true
}

export function duplicate() {
  const { itemId } = get()
  const id = uid()
  editVideo(null, (v) => {
    const i = v.clips.findIndex((c) => c.id === itemId)
    if (i >= 0) return void v.clips.splice(i + 1, 0, { ...structuredClone(v.clips[i]), id })
    for (const list of [v.overlays, v.audio] as (Overlay | AudioItem)[][]) {
      const o = list.find((x) => x.id === itemId)
      if (o) list.push({ ...structuredClone(o), id, start: overlayEnd(o) })
    }
  })
  set({ itemId: id })
}

export const reorder = (from: number, to: number) => editVideo(null, (v) => { v.clips = moveClip(v.clips, from, to) })

export function remove(id: string) {
  edit(null, (d) => {
    const drop = <T extends { id: string }>(l: T[]) => l.filter((x) => x.id !== id)
    if (d.photo) d.photo.texts = drop(d.photo.texts)
    const v = d.video
    if (v) Object.assign(v, { clips: drop(v.clips), overlays: drop(v.overlays), audio: drop(v.audio), texts: drop(v.texts) })
  })
  fixSelection()
}

export function deleteSelected() {
  const { textId, itemId, doc } = get()
  if (textId) remove(textId)
  else if (doc.mode === 'video' && itemId) remove(itemId)
}

// --- Sahneler ---------------------------------------------------------------------

export type ScenePlace = 'main' | 'overlay'

/** Yeni sahne ekler; ana sıraya klip ya da üstüne katman olarak. */
export function addScene(s: Omit<Scene, 'id'>, where: ScenePlace, start = get().time): { sceneId: string; itemId: string } {
  const scene: Scene = { ...s, id: `s${uid()}` }
  const item = where === 'main' ? newClip(scene.id, 'video', scene.duration) : newOverlay(scene.id, 'video', scene.duration, start, 1)
  if (where === 'main') (item as Clip).fit = 'cover'
  editVideo(null, (v) => {
    v.scenes[scene.id] = scene
    if (where === 'main') v.clips.push(item as Clip)
    else v.overlays.push(item as Overlay)
  })
  const time = where === 'main' ? Math.max(0, clipsLength(get().doc.video!.clips) - scene.duration) : start
  set({ itemId: item.id, textId: null, tab: 'scene', time: time + Math.min(1, scene.duration / 2), playing: false })
  return { sceneId: scene.id, itemId: item.id }
}

export function addTemplate(id: string) {
  const t = TEMPLATES.find((x) => x.id === id)!
  return addScene({ name: t.name, html: t.html, vars: {}, duration: t.seconds }, t.overlay && get().doc.video!.clips.length ? 'overlay' : 'main')
}

export const editScene = (key: string | null, id: string, fn: (s: Scene) => void) => editVideo(key, (v) => {
  const s = v.scenes[id]
  if (!s) return
  const before = s.duration
  fn(s)
  if (s.duration === before) return
  // Baştan sona kullanılan yerler yeni süreye uyar, kırpılmış olanlar kısalmadıkça aynı kalır.
  for (const c of [...v.clips, ...v.overlays]) if (c.mediaId === id) {
    c.out = c.out >= before - 0.001 ? s.duration : Math.min(c.out, s.duration)
    c.in = Math.min(c.in, Math.max(0, c.out - 0.1))
  }
})

const imageUrl = (id: string) => get().media[id]?.url ?? ''
let sceneJob: Promise<void> | null = null
const failed = new Map<string, string>()

/** Belgede kullanılan sahnelerin videolarını sırayla hazırlar. Hepsi güncel olunca biter. */
export function prepareScenes(): Promise<void> {
  if (!window.desktop) return Promise.resolve()
  return (sceneJob ??= work().finally(() => { sceneJob = null }))
}

async function work() {
  for (;;) {
    const v = get().doc.video
    if (!v) return
    const used = new Set([...v.clips, ...v.overlays].map((x) => x.mediaId))
    let todo: { scene: Scene; key: string } | null = null
    for (const scene of Object.values(v.scenes)) {
      if (!used.has(scene.id)) continue
      const key = await sceneKey(scene, v.aspect)
      if (get().media[scene.id]?.sceneKey !== key && failed.get(scene.id) !== key) {
        todo = { scene, key }
        break
      }
    }
    if (!todo) return
    const { scene, key } = todo
    const status = (s: SceneStatus | null) => set((st) => {
      const scenes = { ...st.scenes }
      if (s) scenes[scene.id] = s
      else delete scenes[scene.id]
      return { scenes }
    })
    status({ progress: 0 })
    try {
      const old = get().media[scene.id]
      const m = await sceneMedia(scene, v.aspect, key, imageUrl, (progress) => status({ progress }))
      set((s) => ({ media: { ...s.media, [scene.id]: m } }))
      if (old) URL.revokeObjectURL(old.url)
      status(null)
    } catch (e) {
      failed.set(scene.id, key)
      status({ error: e instanceof Error ? e.message : String(e) })
    }
  }
}

if (window.desktop) {
  let timer = 0
  useStore.subscribe((now, was) => {
    if (now.doc.video === was.doc.video) return
    clearTimeout(timer)
    timer = window.setTimeout(() => void prepareScenes(), 350)
  })
}

/** Açılışta: önceki çalışma varsa başlangıç ekranında devam etmeyi önerir. */
export const checkRestore = async () => { if (await hasSaved()) set({ canRestore: true }) }

window.addEventListener('beforeunload', () => { if (saveTimer) void saveNow() })
