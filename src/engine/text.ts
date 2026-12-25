import type { Rect, TextLayer } from '../model'

export const FONTS = [
  { family: 'Archivo Black', name: 'Kalın' },
  { family: 'Bebas Neue', name: 'Afiş' },
  { family: 'Archivo Variable', name: 'Sade' },
  { family: 'DM Serif Display', name: 'Serif' },
  { family: 'Caveat', name: 'El yazısı' },
]

type Ctx = CanvasRenderingContext2D

const lineHeight = 1.15

function layout(ctx: Ctx, W: number, H: number, t: TextLayer) {
  const px = t.size * Math.min(W, H)
  ctx.font = `${t.font === 'Archivo Variable' ? 600 : 400} ${px}px "${t.font}", sans-serif`
  const max = W * 0.92
  const lines: string[] = []
  for (const raw of t.text.split('\n')) {
    let line = ''
    for (const word of raw.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (line && ctx.measureText(next).width > max) {
        lines.push(line)
        line = word
      } else line = next
    }
    lines.push(line)
  }
  const width = Math.max(px * 0.5, ...lines.map((l) => ctx.measureText(l).width))
  return { px, lines, width, height: lines.length * px * lineHeight }
}

export function drawText(ctx: Ctx, W: number, H: number, t: TextLayer) {
  ctx.save()
  const { px, lines, width, height } = layout(ctx, W, H, t)
  const cx = t.x * W
  const top = t.y * H - height / 2
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  if (t.style === 'box') {
    // Kutunun rengi yazının parlaklığına göre seçilir ki yazı hep okunsun.
    const n = parseInt(t.color.slice(1), 16)
    const luma = 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)
    ctx.fillStyle = luma > 140 ? 'rgba(0,0,0,.78)' : 'rgba(255,255,255,.9)'
    const pad = px * 0.28
    ctx.fillRect(cx - width / 2 - pad, top - pad * 0.45, width + pad * 2, height + pad * 0.9)
  }
  lines.forEach((line, i) => {
    const y = top + (i + 0.53) * px * lineHeight
    if (t.style === 'outline') {
      ctx.strokeStyle = '#000'
      ctx.lineWidth = px * 0.16
      ctx.strokeText(line, cx, y)
    }
    if (t.style === 'shadow') {
      ctx.shadowColor = 'rgba(0,0,0,.55)'
      ctx.shadowBlur = px * 0.22
      ctx.shadowOffsetY = px * 0.04
    }
    ctx.fillStyle = t.color
    ctx.fillText(line, cx, y)
  })
  ctx.restore()
}

/** Yazının kapladığı alan, 0-1 arası. */
export function textBounds(ctx: Ctx, W: number, H: number, t: TextLayer): Rect {
  ctx.save()
  const { px, width, height } = layout(ctx, W, H, t)
  ctx.restore()
  const w = (width + px * 0.5) / W
  const h = (height + px * 0.2) / H
  return { x: t.x - w / 2, y: t.y - h / 2, w, h }
}

/** Tuvale çizmeden önce yazı tiplerinin yüklenmiş olması gerekir. */
export async function loadFonts(texts: Pick<TextLayer, 'font' | 'text'>[]) {
  await Promise.all(
    texts.map((t) => document.fonts.load(`${t.font === 'Archivo Variable' ? 600 : 400} 40px "${t.font}"`, t.text || 'a').catch(() => [])),
  )
}
