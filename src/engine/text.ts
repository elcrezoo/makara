import { applyPose, poseAt, unitPose, type Pose } from './anim'
import { clamp, type Rect, type TextLayer } from '../model'

export const FONTS: { family: string; name: string; weight?: number }[] = [
  { family: 'Archivo Black', name: 'Kalın' }, { family: 'Bebas Neue', name: 'Afiş' }, { family: 'Anton', name: 'Manşet' }, { family: 'Poppins', name: 'Yuvarlak', weight: 700 },
  { family: 'Archivo Variable', name: 'Sade', weight: 600 }, { family: 'Playfair Display', name: 'Dergi', weight: 700 }, { family: 'DM Serif Display', name: 'Serif' },
  { family: 'Abril Fatface', name: 'Şık' }, { family: 'Caveat', name: 'El yazısı', weight: 600 }, { family: 'Pacifico', name: 'Fırça' }, { family: 'Lobster', name: 'Tabela' },
  { family: 'Dancing Script', name: 'Davetiye', weight: 700 }, { family: 'Bangers', name: 'Çizgi roman' }, { family: 'Titan One', name: 'Tombul' }, { family: 'Righteous', name: 'Retro' },
  { family: 'Russo One', name: 'Spor' }, { family: 'Press Start 2P', name: 'Piksel' }, { family: 'Monoton', name: 'Neon tabela' },
]
const fontCss = (family: string, px: number) => `${FONTS.find((f) => f.family === family)?.weight ?? 400} ${px}px "${family}", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`

type Ctx = CanvasRenderingContext2D
type Line = { text: string; width: number; first: number }

function layout(ctx: Ctx, W: number, H: number, t: TextLayer) {
  const px = t.size * Math.min(W, H)
  ctx.font = fontCss(t.font, px)
  ctx.letterSpacing = `${t.spacing * px}px`
  const wide = (s: string) => ctx.measureText(s).width - (s ? t.spacing * px : 0)
  const max = W * 0.92
  const text = t.upper ? t.text.toLocaleUpperCase('tr') : t.text
  const lines: Line[] = []
  let first = 0
  const push = (s: string) => {
    lines.push({ text: s, width: wide(s), first })
    first += (s.match(/\S+/g) ?? []).length
  }
  for (const raw of text.split('\n')) {
    let line = ''
    for (const word of raw.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (line && wide(next) > max) {
        push(line)
        line = word
      } else line = next
    }
    push(line)
  }
  const width = Math.max(px * 0.5, ...lines.map((l) => l.width))
  return { px, lines, width, height: lines.length * px * t.lineHeight, words: first }
}

/** Kemerin yarıçapı ve uçlarla tepe arasındaki yükseklik farkı. */
function arc(curve: number, width: number) {
  const angle = (curve / 100) * Math.PI * 1.7
  const radius = width / angle
  return { radius, rise: radius * (1 - Math.cos(angle / 2)) }
}

type Piece = { text: string; x: number; y: number; w: number; pose: Pose | null; color: string | null; turn?: { x: number; y: number; a: number } }

/** Yazıyı, birlikte hareket eden parçalara ayırır: tüm satır, kelime ya da harf. */
function pieces(ctx: Ctx, t: TextLayer, l: ReturnType<typeof layout>, left: number, top: number, time?: number): Piece[] {
  const { px, lines, width, words } = l
  const chars = lines.reduce((n, x) => n + [...x.text].length, 0)
  const rainbow = t.loop === 'rainbow' && time !== undefined
  const spoken = t.highlight && time !== undefined ? spokenWord(t, words, time) : -1
  const probe = time === undefined ? null : unitPose(t, time, { char: 0, chars, word: 0, words })
  const byChar = (!!probe && ([t.enter, t.exit].some((k) => ['type', 'letters', 'rain', 'bounce', 'scatter'].includes(k)) || t.loop === 'wave')) || !!t.curve
  const out: Piece[] = []
  let char = 0
  lines.forEach((line, i) => {
    const y = top + (i + 0.53) * px * t.lineHeight
    const x0 = left + (t.align === 'left' ? 0 : t.align === 'right' ? width - line.width : (width - line.width) / 2)
    const at = (index: number) => x0 + (index ? ctx.measureText(line.text.slice(0, index)).width : 0)
    const add = (text: string, index: number, word: number, c: number) => {
      const pose = time === undefined ? null : unitPose(t, time, { char: c, chars, word, words })
      const color = rainbow ? `hsl(${(c * 24 - time! * 160) % 360} 95% 62%)` : spoken >= 0 && word === spoken ? t.highlight : null
      const x = at(index)
      const w = ctx.measureText(text).width - t.spacing * px
      let turn: Piece['turn']
      if (t.curve) {
        const { radius, rise } = arc(t.curve, width)
        const a = (x + w / 2 - left - width / 2) / radius
        turn = { x: left + width / 2 + radius * Math.sin(a), y: y + radius * (1 - Math.cos(a)) - rise / 2, a }
      }
      out.push({ text, x, y, w, pose, color, turn })
    }
    if (!byChar && !rainbow && !probe && spoken < 0) add(line.text, 0, -1, char)
    else {
      let word = line.first
      for (const m of line.text.matchAll(/\S+/g)) {
        const before = [...line.text.slice(0, m.index)].length
        if (byChar || rainbow) {
          let index = m.index
          for (const [k, ch] of [...m[0]].entries()) {
            add(ch, index, word, char + before + k)
            index += ch.length
          }
        } else add(m[0], m.index, word, char + before)
        word++
      }
    }
    char += [...line.text].length
  })
  return out
}

/** O anda söylenen kelimenin sırası. Zamanlar yoksa kelimeler süreye eşit dağıtılır. */
export function spokenWord(t: Pick<TextLayer, 'words' | 'start' | 'end'>, count: number, time: number) {
  const at = time - t.start
  if (t.words.length !== count) return clamp(Math.floor((at / (t.end - t.start)) * count), 0, count - 1)
  return t.words.findLastIndex((w) => at >= w.t)
}

const alphaHex = (c: string, a: number) => c + Math.round(clamp(a, 0, 1) * 255).toString(16).padStart(2, '0')

/** `t`, anahtar kareleri uygulanmış yazıdır. `time` verilmezse hareketsiz çizilir. */
export function drawText(ctx: Ctx, W: number, H: number, t: TextLayer, time?: number) {
  const S = Math.min(W, H)
  const cx = t.x * W
  const cy = t.y * H
  const { style } = t
  ctx.save()
  if (time !== undefined) applyPose(ctx, poseAt(t, time), cx, cy, S)
  ctx.globalAlpha *= t.opacity
  if (t.rotation) {
    ctx.translate(cx, cy)
    ctx.rotate((t.rotation * Math.PI) / 180)
    ctx.translate(-cx, -cy)
  }
  const l = layout(ctx, W, H, t)
  const { px, width, height } = l
  const left = cx - width / 2
  const top = cy - height / 2
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  if (style.box) {
    const pad = px * style.box.pad
    const h = height + pad * 0.9
    ctx.fillStyle = alphaHex(style.box.color, style.box.opacity)
    ctx.beginPath()
    ctx.roundRect(left - pad, top - pad * 0.45, width + pad * 2, h, (h / 2) * Math.min(1, style.box.round) * (l.lines.length > 1 ? 0.5 : 1))
    ctx.fill()
  }
  const list = pieces(ctx, t, l, left, top, time)
  const each = (fn: (p: Piece) => void) => {
    for (const p of list) {
      if (!p.pose && !p.turn) fn(p)
      else if (!p.pose || p.pose.a > 0) {
        ctx.save()
        if (p.turn) {
          ctx.translate(p.turn.x, p.turn.y)
          ctx.rotate(p.turn.a)
          ctx.translate(-(p.x + p.w / 2), -p.y)
        }
        if (p.pose) applyPose(ctx, p.pose, p.x + p.w / 2, p.y, px)
        fn(p)
        ctx.restore()
      }
    }
  }
  const shade = (color: string, blur: number, x = 0, y = 0) => {
    ctx.shadowColor = color
    ctx.shadowBlur = blur
    ctx.shadowOffsetX = x
    ctx.shadowOffsetY = y
  }
  const clear = () => shade('transparent', 0)
  // Gölge ve ışıma, en dıştaki katmanla birlikte bir kez çizilir.
  let behind = !!(style.shadow || style.glow)
  const layer = (paint: (p: Piece) => void) => {
    if (behind) {
      if (style.glow) {
        shade(style.glow.color, px * style.glow.size)
        each(paint)
        shade(style.glow.color, px * style.glow.size * 0.4)
        each(paint)
      }
      if (style.shadow) {
        shade(alphaHex(style.shadow.color, 0.6), px * style.shadow.blur, px * style.shadow.x, px * style.shadow.y)
        each(paint)
      }
      clear()
      behind = false
    }
    each(paint)
  }
  if (style.depth) {
    const n = Math.max(2, Math.ceil(px * style.depth.size))
    const extra = style.strokes.reduce((a, s) => a + s.width, 0)
    ctx.fillStyle = ctx.strokeStyle = style.depth.color
    ctx.lineWidth = px * extra * 2
    for (let i = n; i > 0; i--) layer((p) => {
      if (extra) ctx.strokeText(p.text, p.x + i * 0.7, p.y + i)
      ctx.fillText(p.text, p.x + i * 0.7, p.y + i)
    })
  }
  let reach = style.strokes.reduce((a, s) => a + s.width, 0)
  for (const s of [...style.strokes].reverse()) {
    ctx.strokeStyle = s.color
    ctx.lineWidth = px * reach * 2
    layer((p) => ctx.strokeText(p.text, p.x, p.y))
    reach -= s.width
  }
  let fill: string | CanvasGradient = t.color
  if (style.gradient.length > 1) {
    const a = (style.angle * Math.PI) / 180
    const r = (Math.abs(Math.cos(a)) * width + Math.abs(Math.sin(a)) * height) / 2
    const g = ctx.createLinearGradient(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    style.gradient.forEach((c, i) => g.addColorStop(i / (style.gradient.length - 1), c))
    fill = g
  }
  layer((p) => {
    ctx.fillStyle = p.color ?? fill
    ctx.fillText(p.text, p.x, p.y)
  })
  ctx.restore()
}

/** Yazının döndürülmeden önce kapladığı alan, 0-1 arası. */
export function textBounds(ctx: Ctx, W: number, H: number, t: TextLayer): Rect {
  ctx.save()
  const { px, width, height: flat } = layout(ctx, W, H, t)
  ctx.restore()
  const height = flat + (t.curve ? Math.abs(arc(t.curve, width).rise) : 0)
  const w = (width + px * 0.5) / W
  const h = (height + px * 0.2) / H
  return { x: t.x - w / 2, y: t.y - h / 2, w, h }
}

/** Tuvale çizmeden önce yazı tiplerinin yüklenmiş olması gerekir. */
export async function loadFonts(texts: Pick<TextLayer, 'font' | 'text'>[]) {
  await Promise.all(texts.map((t) => document.fonts.load(fontCss(t.font, 40), `${t.text}${t.text.toLocaleUpperCase('tr')}` || 'a').catch(() => [])))
}
