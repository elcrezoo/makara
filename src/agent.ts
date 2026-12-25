import { exportVideo, renderStill, videoExportSize } from './engine/exportVideo'
import { FILTERS } from './engine/looks'
import { FONTS } from './engine/text'
import { ASPECT_SIZE, NO_ADJUST, newText, newVideo, type Aspect, type AudioItem, type Clip, type Overlay, type TextLayer, type VideoDoc } from './model'
import { TEMPLATES, sceneVars } from './scene'
import {
  addClips, addOverlay, addScene, addSubtitles, edit, editVideo, editScene, findItem, importPaths, openProject, prepareScenes, remove, reorder, sealHistory,
  setMode, split, startProject, undo, useStore,
} from './store'
import { overlayEnd, place, videoLength } from './timeline'

type Args = Record<string, unknown>
const get = useStore.getState

/** Uygulama arayüzünün kullandığı işlemleri yapar; her adım arayüzde görünür ve geri alınabilir. */
function video(): VideoDoc {
  if (!get().project) throw new Error('Açık proje yok. Önce new_project veya open_project kullan.')
  if (!get().doc.video) edit(null, (d) => { d.video = newVideo('9:16') })
  setMode('video')
  return get().doc.video!
}

const ANIMS = ['none', 'fade', 'rise', 'pop', 'slide']
type Rule = [number, number] | string[] | 'bool' | 'color' | 'string'
const LONG = 36000
const BASE: Record<string, Rule> = { in: [0, LONG], out: [0, LONG], speed: [0.1, 8], volume: [0, 1], quarter: ['0', '1', '2', '3'], flipH: 'bool' }
const RULES = {
  clip: { ...BASE, fit: ['blur', 'contain', 'cover'], zoom: [1, 3], focusX: [0, 1], focusY: [0, 1], motion: ['none', 'in', 'out', 'left', 'right'] },
  overlay: { ...BASE, start: [0, LONG], x: [-1, 2], y: [-1, 2], scale: [0.02, 5], rotation: [-360, 360], opacity: [0, 1], enter: ANIMS, exit: ANIMS },
  audio: { start: [0, LONG], in: [0, LONG], out: [0, LONG], volume: [0, 1], fadeIn: [0, 30], fadeOut: [0, 30] },
  text: {
    text: 'string', font: FONTS.map((f) => f.family), size: [0.02, 0.5], color: 'color', style: ['plain', 'shadow', 'box', 'outline'],
    x: [0, 1], y: [0, 1], start: [0, LONG], end: [0, LONG], enter: [...ANIMS, 'type', 'words'], exit: ANIMS,
  },
} satisfies Record<string, Record<string, Rule>>
const KINDS = ['none', 'dissolve', 'black', 'white', 'slide', 'push', 'wipe', 'zoom']

function check(key: string, value: unknown, rule: Rule): unknown {
  const bad = (want: string) => new Error(`${key}: ${want} olmalı, gelen: ${JSON.stringify(value)}`)
  if (rule === 'bool') {
    if (typeof value !== 'boolean') throw bad('true veya false')
    return value
  }
  if (rule === 'string') {
    if (typeof value !== 'string') throw bad('metin')
    return value
  }
  if (rule === 'color') {
    if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) throw bad('#rrggbb')
    return value.toLowerCase()
  }
  if (typeof rule[0] === 'string') {
    if (!(rule as string[]).includes(String(value))) throw bad(rule.join(' | '))
    return value
  }
  const [lo, hi] = rule as [number, number]
  if (typeof value !== 'number' || !Number.isFinite(value) || value < lo || value > hi) throw bad(`${lo} ile ${hi} arasında sayı`)
  return value
}

/** Yalnızca bilinen alanları, sınırları denetleyerek yazar. */
function apply(kind: keyof typeof RULES, target: Clip | Overlay | AudioItem | TextLayer, changes: Args) {
  const rules: Record<string, Rule> = RULES[kind]
  const t = target as unknown as Record<string, unknown>
  for (const [key, value] of Object.entries(changes)) {
    if (key === 'look' && 'look' in target) {
      const { filter, amount, adjust, ...rest } = value as Args
      if (Object.keys(rest).length) throw new Error(`look içinde bilinmeyen alan: ${Object.keys(rest).join(', ')}`)
      if (filter !== undefined) target.look.filter = check('look.filter', filter, FILTERS.map((f) => f.id)) as string
      if (amount !== undefined) target.look.amount = check('look.amount', amount, [0, 100]) as number
      for (const [k, v] of Object.entries((adjust ?? {}) as Args)) {
        if (!(k in NO_ADJUST)) throw new Error(`Bilinmeyen renk ayarı: ${k}`)
        target.look.adjust[k as keyof typeof NO_ADJUST] = check(k, v, [-100, 100]) as number
      }
    } else if (key === 'transition' && 'transition' in target) {
      const { kind: k, duration } = value as Args
      if (k !== undefined) target.transition.kind = check('transition.kind', k, KINDS) as Clip['transition']['kind']
      if (duration !== undefined) target.transition.duration = check('transition.duration', duration, [0.1, 5]) as number
    } else if (rules[key]) t[key] = check(key, value, rules[key])
    else throw new Error(`${key} bu öğede yok. Olanlar: ${Object.keys(rules).join(', ')}`)
  }
  if ('in' in target) {
    const m = get().media[target.mediaId]
    const max = 'kind' in target && target.kind === 'image' ? LONG : get().doc.video?.scenes[target.mediaId]?.duration ?? m?.duration ?? LONG
    target.out = Math.min(target.out, max)
    if (target.out - target.in < 0.1) throw new Error(`out, in değerinden en az 0.1 büyük olmalı (kaynak ${max.toFixed(2)} sn).`)
  } else if (target.end - target.start < 0.1) throw new Error('end, start değerinden en az 0.1 büyük olmalı.')
}

const round = (n: number) => Math.round(n * 1000) / 1000
function describe() {
  const { project, doc, media, scenes } = get()
  if (!project) return { project: null, hint: 'Açık proje yok. new_project veya open_project kullan.' }
  const v = doc.video
  if (!v) return { project: project.name, video: null }
  const src = (id: string) => (v.scenes[id] ? { scene: id, name: v.scenes[id].name } : { media: id, name: media[id]?.name, sourceDuration: media[id]?.duration || undefined })
  const strip = <T extends { mediaId: string; id: string }>({ mediaId, ...rest }: T) => ({ ...rest, source: src(mediaId) })
  return {
    project: project.name, aspect: v.aspect, size: ASPECT_SIZE[v.aspect], duration: round(videoLength(v)),
    clips: place(v.clips).map((p) => ({ timelineStart: round(p.start), timelineEnd: round(p.end), ...strip(p.clip) })),
    overlays: v.overlays.map((o) => ({ timelineEnd: round(overlayEnd(o)), ...strip(o) })),
    texts: v.texts, audio: v.audio.map((a) => ({ timelineEnd: round(overlayEnd(a)), ...strip(a) })),
    scenes: Object.values(v.scenes).map((s) => ({ id: s.id, name: s.name, duration: s.duration, vars: s.vars, status: scenes[s.id] ?? 'hazır' })),
    library: Object.values(media).filter((m) => !m.sceneKey).map((m) => ({ media: m.id, name: m.name, kind: m.kind, width: m.width || undefined, height: m.height || undefined, duration: m.duration || undefined, hasAudio: m.kind === 'video' ? m.hasAudio : undefined })),
  }
}

async function scenesReady() {
  await prepareScenes()
  const { scenes, doc } = get()
  for (const [id, s] of Object.entries(scenes)) if ('error' in s) throw new Error(`"${doc.video?.scenes[id]?.name}" sahnesi çizilemedi: ${s.error}`)
}

function checkVars(html: string, vars: unknown): Record<string, string> {
  const known = sceneVars(html)
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries((vars ?? {}) as Args)) {
    const d = known.find((x) => x.id === k)
    if (!d) throw new Error(`Sahnede "${k}" değişkeni yok. Olanlar: ${known.map((x) => x.id).join(', ') || 'hiç'}`)
    if (d.type === 'image' && v && get().media[String(v)]?.kind !== 'image') throw new Error(`${k}: projedeki bir fotoğrafın media kimliği olmalı. Önce add_media ile (to: library) ekle.`)
    out[k] = String(v)
  }
  return out
}

const seconds = (v: unknown, fallback: number) => (v === undefined ? fallback : (check('duration', v, [0.2, 60]) as number))

const tools: Record<string, (a: Args) => unknown> = {
  get_project: describe,
  list_projects: async () => (await window.desktop!.listProjects()).map((p) => ({ name: p.name, folder: p.dir, savedAt: new Date(p.savedAt).toISOString() })),
  async new_project(a) {
    await startProject(String(a.name))
    edit(null, (d) => {
      d.mode = 'video'
      d.video = newVideo((a.aspect as Aspect) ?? '9:16')
    })
    useStore.setState({ past: [] })
    return describe()
  },
  async open_project(a) {
    const p = (await window.desktop!.listProjects()).find((x) => x.name === a.name)
    if (!p) throw new Error(`"${a.name}" adlı proje yok.`)
    const missing = await openProject(p)
    return { ...describe(), missing: missing.length ? missing : undefined }
  },
  set_aspect(a) {
    video()
    if (!(String(a.aspect) in ASPECT_SIZE)) throw new Error('aspect: 9:16, 4:5, 1:1 veya 16:9 olmalı')
    editVideo(null, (v) => { v.aspect = a.aspect as Aspect })
    return describe()
  },
  async add_media(a) {
    video()
    const items = await importPaths(a.paths as string[])
    const error = get().error
    if (!items.length) {
      useStore.setState({ error: null })
      throw new Error(error ?? 'Dosya eklenemedi.')
    }
    const start = a.start === undefined ? undefined : (check('start', a.start, [0, LONG]) as number)
    const ids: string[] = []
    const audio = items.filter((m) => m.kind === 'audio')
    if (audio.length) {
      const added = addClips(audio)
      if (start !== undefined) editVideo(null, (v) => { for (const x of v.audio) if (added.includes(x.id)) x.start = start })
      ids.push(...added)
    }
    const visual = items.filter((m) => m.kind !== 'audio')
    if (a.to === 'overlay') for (const m of visual) ids.push(addOverlay(m, start ?? 0))
    else if (a.to !== 'library' && visual.length) ids.push(...addClips(visual))
    return { added: ids, media: items.map((m) => ({ media: m.id, name: m.name, kind: m.kind, duration: m.duration || undefined })), error: error ?? undefined, duration: round(videoLength(get().doc.video!)) }
  },
  add_text(a) {
    video()
    const t = newText(a.start as number, a.end as number)
    apply('text', t, { text: a.text, start: a.start, end: a.end, ...(a.options as Args) })
    editVideo(null, (v) => { v.texts.push(t) })
    return t
  },
  add_captions(a) {
    video()
    const n = addSubtitles(String(a.srt))
    if (!n) {
      useStore.setState({ error: null })
      throw new Error('Altyazı metninde okunabilir satır yok.')
    }
    return { added: n }
  },
  update_item(a) {
    const v = video()
    const id = String(a.id)
    const kind = v.clips.some((x) => x.id === id) ? 'clip' : v.overlays.some((x) => x.id === id) ? 'overlay' : v.audio.some((x) => x.id === id) ? 'audio' : v.texts.some((x) => x.id === id) ? 'text' : null
    if (!kind) throw new Error(`"${id}" kimlikli öğe yok.`)
    const find = (d: VideoDoc) => (kind === 'text' ? d.texts.find((x) => x.id === id)! : findItem(d, id)!)
    // Önce kopyada denenir; hatalı bir alan yarım değişiklik bırakmaz.
    const next = structuredClone(find(v))
    apply(kind, next, a.changes as Args)
    editVideo(null, (d) => { Object.assign(find(d), next) })
    return find(get().doc.video!)
  },
  move_clip(a) {
    const i = video().clips.findIndex((c) => c.id === a.id)
    if (i < 0) throw new Error('Bu kimlikte klip yok.')
    reorder(i, Number(a.index))
    return get().doc.video!.clips.map((c) => c.id)
  },
  split_item(a) {
    const v = video()
    const p = place(v.clips).find((x) => x.clip.id === a.id)
    const time = check('time', a.time, [0, LONG]) as number
    if (!findItem(v, String(a.id))) throw new Error('Bu kimlikte klip, katman veya ses yok.')
    if (p && (time <= p.start || time >= p.end)) throw new Error(`Bu klip ${round(p.start)} ile ${round(p.end)} saniye arasında.`)
    useStore.setState({ itemId: String(a.id), textId: null, playing: false, time })
    if (!split()) throw new Error('Burada bölünemiyor; parçalar en az 0.1 saniye olmalı.')
    return { first: a.id, second: get().itemId }
  },
  remove_item(a) {
    const v = video()
    if (!findItem(v, String(a.id)) && !v.texts.some((t) => t.id === a.id)) throw new Error('Bu kimlikte öğe yok.')
    remove(String(a.id))
    return { duration: round(videoLength(get().doc.video!)) }
  },
  list_templates: () => TEMPLATES.map((t) => ({ id: t.id, name: t.name, seconds: t.seconds, overlay: t.overlay, vars: t.vars })),
  async add_scene(a) {
    video()
    const t = a.template ? TEMPLATES.find((x) => x.id === a.template) : null
    if (a.template && !t) throw new Error(`"${a.template}" şablonu yok. Olanlar: ${TEMPLATES.map((x) => x.id).join(', ')}`)
    const html = t?.html ?? (a.html as string | undefined)
    if (!html) throw new Error('template veya html gerekli.')
    const vars = checkVars(html, a.vars)
    const start = a.start === undefined ? undefined : (check('start', a.start, [0, LONG]) as number)
    const r = addScene({ name: String(a.name ?? t?.name ?? 'Sahne'), html, vars, duration: seconds(a.duration, t?.seconds ?? 4) }, (a.to as 'main') ?? (t?.overlay ? 'overlay' : 'main'), start)
    await scenesReady()
    return { ...r, duration: round(videoLength(get().doc.video!)) }
  },
  async update_scene(a) {
    const s = video().scenes[String(a.id)]
    if (!s) throw new Error('Bu kimlikte sahne yok.')
    const html = (a.html as string) ?? s.html
    const vars = checkVars(html, a.vars)
    const duration = seconds(a.duration, s.duration)
    editScene(null, s.id, (x) => Object.assign(x, { name: a.name ?? x.name, html, vars: { ...x.vars, ...vars }, duration }))
    await scenesReady()
    return { id: s.id, duration, vars: get().doc.video!.scenes[s.id].vars }
  },
  get_scene(a) {
    const s = video().scenes[String(a.id)]
    if (!s) throw new Error('Bu kimlikte sahne yok.')
    return s
  },
  async preview_frames(a) {
    const v = video()
    const times = a.times as number[]
    if (!Array.isArray(times) || !times.length || times.length > 12) throw new Error('times: 1 ile 12 arasında saniye ver.')
    if (!videoLength(v)) throw new Error('Video boş.')
    await scenesReady()
    const images = []
    for (const t of times) {
      const c = await renderStill(get().doc.video!, get().media, t, 720)
      const small = document.createElement('canvas')
      const k = Math.min(1, 768 / Math.max(c.width, c.height))
      small.width = Math.round(c.width * k)
      small.height = Math.round(c.height * k)
      const ctx = small.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(c, 0, 0, small.width, small.height)
      images.push({ time: t, jpeg: small.toDataURL('image/jpeg', 0.85).split(',')[1] })
    }
    return { images }
  },
  async export_video(a) {
    const v = video()
    const path = String(a.path)
    if (!/\.mp4$/i.test(path)) throw new Error('path .mp4 ile bitmeli.')
    await scenesReady()
    const short = (a.resolution as 720 | 1080) ?? 1080
    const fps = (a.fps as 30 | 60) ?? 30
    try {
      const blob = await exportVideo(get().doc.video!, get().media, {
        short, fps, signal: new AbortController().signal, onProgress: (p) => useStore.setState({ busy: `Video kaydediliyor, %${Math.floor(p * 100)}` }),
      })
      const saved = await window.desktop!.save(await blob.arrayBuffer(), 'video.mp4', path)
      return { path: saved, size: videoExportSize(v, short), fps, duration: round(videoLength(v)), bytes: blob.size }
    } finally {
      useStore.setState({ busy: null })
    }
  },
  undo: () => ({ undone: undo(), project: describe() }),
}

/** İstekler sırayla işlenir ki biri diğerinin yarım işini görmesin. */
let queue: Promise<unknown> = Promise.resolve()
export function listenAgent() {
  window.desktop?.onAgentCall((tool, args) => {
    const run = async () => {
      if (!Object.hasOwn(tools, tool)) throw new Error(`Bilinmeyen araç: ${tool}`)
      sealHistory()
      return tools[tool](args)
    }
    const r = queue.then(run, run)
    queue = r.catch(() => {})
    return r
  })
}
