import { clamp } from '../model'

/** `text`: yalnızca yazılarda; harf harf veya kelime kelime işler. */
export type AnimDef = { id: string; name: string; text?: boolean }

export const ANIMS: AnimDef[] = [
  { id: 'none', name: 'Yok' }, { id: 'fade', name: 'Belir' }, { id: 'rise', name: 'Yüksel' }, { id: 'drop', name: 'Düş' },
  { id: 'slide', name: 'Soldan kay' }, { id: 'slideRight', name: 'Sağdan kay' }, { id: 'pop', name: 'Zıpla' }, { id: 'zoom', name: 'Uzaktan gel' },
  { id: 'slam', name: 'Çarp' }, { id: 'spin', name: 'Dönerek gel' }, { id: 'flip', name: 'Çevir' }, { id: 'swing', name: 'Sallan' }, { id: 'blur', name: 'Netleş' },
  { id: 'type', name: 'Daktilo', text: true }, { id: 'words', name: 'Kelime kelime', text: true }, { id: 'letters', name: 'Harfler yükselsin', text: true },
  { id: 'rain', name: 'Harf yağmuru', text: true }, { id: 'bounce', name: 'Harfler zıplasın', text: true }, { id: 'scatter', name: 'Dağınık toplan', text: true },
  { id: 'wordpop', name: 'Kelimeler patlasın', text: true },
]
export const LOOPS: AnimDef[] = [
  { id: 'none', name: 'Yok' }, { id: 'pulse', name: 'Nabız' }, { id: 'float', name: 'Süzül' }, { id: 'swing', name: 'Sallan' }, { id: 'shake', name: 'Titre' },
  { id: 'blink', name: 'Yanıp sön' }, { id: 'wave', name: 'Dalgalan', text: true }, { id: 'rainbow', name: 'Gökkuşağı', text: true },
]
const PER_UNIT = new Set(ANIMS.filter((a) => a.text).map((a) => a.id))

const out = (x: number) => 1 - (1 - x) ** 3
const back = (x: number) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2
const bounce = (x: number) => (x < 0.55 ? (x / 0.55) ** 2 : 1 - 0.22 * Math.sin(((x - 0.55) / 0.45) * Math.PI) * (1 - (x - 0.55) / 0.9))
const LENGTH: Record<string, number> = { slam: 0.3, spin: 0.6, swing: 0.8, flip: 0.55 }

export type Timed = { start: number; end: number; enter: string; exit: string; loop?: string }

/** Bir öğenin o andaki biçim değişimi. Kayma, karenin kısa kenarına orandır. */
export type Pose = { x: number; y: number; sx: number; sy: number; r: number; a: number; blur: number }
const still = (): Pose => ({ x: 0, y: 0, sx: 1, sy: 1, r: 0, a: 1, blur: 0 })

function step(o: Pose, kind: string, p: number) {
  if (p >= 1 || kind === 'none' || PER_UNIT.has(kind)) return
  const e = out(p)
  const k = 1 - e
  const scale = (s: number) => { o.sx *= s; o.sy *= s }
  if (kind !== 'slide' && kind !== 'slideRight') o.a *= clamp(e * 1.4, 0, 1)
  if (kind === 'rise') o.y += k * 0.09
  else if (kind === 'drop') o.y -= (1 - bounce(p)) * 0.5
  else if (kind === 'slide') o.x -= k * 2.2
  else if (kind === 'slideRight') o.x += k * 2.2
  else if (kind === 'pop') scale(Math.max(0.001, back(p)))
  else if (kind === 'zoom') scale(0.4 + 0.6 * e)
  else if (kind === 'slam') scale(1 + 2.4 * k ** 1.5)
  else if (kind === 'spin') { o.r -= k * Math.PI; scale(0.3 + 0.7 * e) }
  else if (kind === 'flip') o.sx *= Math.max(0.001, Math.abs(Math.cos(k * Math.PI)))
  else if (kind === 'swing') o.r += Math.sin(p * 11) * (1 - p) ** 2 * 0.5
  else if (kind === 'blur') { o.blur = Math.max(o.blur, k * 0.03); scale(1 + 0.12 * k) }
}

/** Öğenin bütününe uygulanan giriş, çıkış ve sürekli hareket. */
export function poseAt(o: Timed, t: number): Pose {
  const p = still()
  const half = (o.end - o.start) / 2
  const span = (kind: string) => Math.max(0.001, Math.min(LENGTH[kind] ?? 0.45, half))
  step(p, o.enter, clamp((t - o.start) / span(o.enter), 0, 1))
  step(p, o.exit, clamp((o.end - t) / span(o.exit), 0, 1))
  const s = t - o.start
  if (o.loop === 'pulse') { const k = 1 + 0.06 * Math.sin(s * 5.5); p.sx *= k; p.sy *= k }
  else if (o.loop === 'float') p.y += Math.sin(s * 2.4) * 0.014
  else if (o.loop === 'swing') p.r += Math.sin(s * 3) * 0.07
  else if (o.loop === 'shake') { p.x += Math.sin(s * 53) * 0.005; p.y += Math.cos(s * 47) * 0.005 }
  else if (o.loop === 'blink') p.a *= 0.5 + 0.5 * Math.cos(s * 6.3)
  return p
}

export const isStill = (p: Pose) => !p.x && !p.y && p.sx === 1 && p.sy === 1 && !p.r && p.a === 1 && !p.blur

/** Biçim değişimini, ortası (cx, cy) olan öğe için tuvale uygular. */
export function applyPose(ctx: CanvasRenderingContext2D, p: Pose, cx: number, cy: number, S: number) {
  if (isStill(p)) return
  ctx.globalAlpha *= clamp(p.a, 0, 1)
  ctx.translate(cx + p.x * S, cy + p.y * S)
  ctx.rotate(p.r)
  ctx.scale(p.sx, p.sy)
  ctx.translate(-cx, -cy)
  if (p.blur > 0.0005) ctx.filter = `blur(${(p.blur * S).toFixed(1)}px)`
}

/** Harf veya kelimenin yazı içindeki yeri. Kayma harf boyuna orandır. */
export type Unit = { char: number; chars: number; word: number; words: number }

/** Harf harf işleyen hareketler. Yazıda böyle bir hareket yoksa null. */
export function unitPose(o: Timed, t: number, u: Unit): Pose | null {
  const wave = o.loop === 'wave'
  const inn = PER_UNIT.has(o.enter)
  const outt = PER_UNIT.has(o.exit)
  if (!inn && !outt && !wave) return null
  const p = still()
  const life = o.end - o.start
  const run = (kind: string, at: number) => {
    const byWord = kind === 'words' || kind === 'wordpop'
    const n = byWord ? u.words : u.chars
    const i = byWord ? u.word : u.char
    const gap = Math.min(byWord ? 0.24 : kind === 'type' ? 0.05 : 0.035, (life * 0.45) / Math.max(1, n))
    const length = Math.min(kind === 'rain' || kind === 'bounce' ? 0.55 : 0.35, life / 3)
    const x = clamp((at - i * gap) / length, 0, 1)
    if (kind === 'type') return void (p.a *= at >= i * gap ? 1 : 0)
    if (x >= 1) return
    const e = out(x)
    p.a *= clamp(e * 1.5, 0, 1)
    if (kind === 'words') p.y += (1 - e) * 0.25
    else if (kind === 'letters') { p.y += (1 - e) * 0.9; p.r += (1 - e) * 0.25 }
    else if (kind === 'rain') p.y -= (1 - bounce(x)) * 3
    else if (kind === 'bounce' || kind === 'wordpop') { const s = Math.max(0.001, back(x)); p.sx *= s; p.sy *= s }
    else if (kind === 'scatter') {
      const a = u.char * 2.4
      p.x += Math.cos(a) * (1 - e) * 4
      p.y += Math.sin(a) * (1 - e) * 4
      p.r += (1 - e) * Math.sin(a * 3) * 2
    }
  }
  if (inn) run(o.enter, t - o.start)
  if (outt) run(o.exit, o.end - t)
  if (wave) p.y += Math.sin((t - o.start) * 5 - u.char * 0.55) * 0.13
  return p
}
