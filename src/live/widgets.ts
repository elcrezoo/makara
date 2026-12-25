import type { Alert, ChatMessage } from './twitch'

type Ctx = CanvasRenderingContext2D
const FONT = '"Archivo Variable", system-ui, sans-serif'
const make = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')!
}
const light = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150
}
/** Koyu isimler koyu zeminde okunsun diye açılır. */
function readable(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#ffffff'
  const n = parseInt(hex.slice(1), 16)
  const c = [n >> 16, (n >> 8) & 255, n & 255]
  const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]
  if (lum >= 110) return hex
  const k = (110 - lum) / (255 - lum)
  return `rgb(${c.map((v) => Math.round(v + (255 - v) * k)).join(',')})`
}

const emotes = new Map<string, HTMLImageElement>()
function emote(url: string, done: () => void) {
  let i = emotes.get(url)
  if (!i) {
    i = new Image()
    // Başka siteden gelen resim izinsiz çizilirse tuval bir daha okunamaz; izin yoksa yazısı görünür.
    i.crossOrigin = 'anonymous'
    i.onload = done
    i.src = url
    emotes.set(url, i)
    if (emotes.size > 400) emotes.delete(emotes.keys().next().value!)
  }
  return i.complete && i.naturalWidth ? i : null
}

/** Sohbet mesajlarını alttan yukarı dizen saydam tuval. */
export class ChatView {
  private ctx = make(600, 800)
  private drawn = ''
  private version = 0

  get(list: ChatMessage[], accent: string) {
    const key = `${this.version}|${accent}|${list.length}|${list.at(-1)?.id}`
    if (key !== this.drawn) {
      this.drawn = key
      this.draw(list, accent)
    }
    return this.ctx.canvas
  }

  private draw(list: ChatMessage[], accent: string) {
    const c = this.ctx
    const { width: W, height: H } = c.canvas
    c.clearRect(0, 0, W, H)
    c.textBaseline = 'middle'
    const size = 27
    const line = 38
    const pad = 14
    const again = () => { this.version++ }
    let y = H - 8
    for (const m of [...list].reverse()) {
      // Önce sözcükler satırlara dizilir, sonra kutunun boyu bellidir.
      type Word = { x: number; row: number; text?: string; img?: HTMLImageElement; bold?: boolean }
      const words: Word[] = []
      let x = pad
      let row = 0
      const put = (w: number, item: Omit<Word, 'x' | 'row'>) => {
        if (x + w > W - pad && x > pad) { x = pad; row++ }
        words.push({ ...item, x, row })
        x += w
      }
      c.font = `700 ${size}px ${FONT}`
      put(c.measureText(`${m.name}  `).width, { text: m.name, bold: true })
      c.font = `500 ${size}px ${FONT}`
      for (const p of m.pieces) {
        const img = 'emote' in p ? emote(p.emote, again) : null
        if (img) { put(40, { img }); continue }
        for (const w of p.text.match(/\S+\s*|\s+/g) ?? []) {
          let word = w
          // Satıra sığmayan tek uzun sözcük bölünür.
          while (c.measureText(word.trimEnd()).width > W - pad * 2) {
            let n = word.length
            while (n > 1 && c.measureText(word.slice(0, n)).width > W - pad * 2) n--
            put(c.measureText(word.slice(0, n)).width, { text: word.slice(0, n) })
            word = word.slice(n)
          }
          put(c.measureText(word).width, { text: word })
        }
      }
      const h = (row + 1) * line + 14
      y -= h
      if (y < 0) break
      c.fillStyle = 'rgba(12, 13, 16, .74)'
      c.beginPath()
      c.roundRect(0, y, W, h, 12)
      c.fill()
      for (const w of words) {
        const cy = y + 7 + (w.row + 0.5) * line
        if (w.img) { c.drawImage(w.img, w.x, cy - 17, 34, 34); continue }
        c.font = `${w.bold ? 700 : 500} ${size}px ${FONT}`
        c.fillStyle = w.bold ? readable(m.color || accent) : '#ffffff'
        c.fillText(w.text!, w.x, cy)
      }
      y -= 8
    }
  }
}

const IN = 0.45
const HOLD = 5
const OUT = 0.35
const ease = (p: number) => 1 - (1 - Math.min(1, Math.max(0, p))) ** 4
const fit = (c: Ctx, text: string, weight: number, size: number, max: number) => {
  do c.font = `${weight} ${size}px ${FONT}`; while (c.measureText(text).width > max && --size > 18)
}

/** Bildirimleri sırayla, kayarak gelen bir kutuda gösterir. */
export class AlertView {
  private ctx = make(900, 240)
  private queue: Alert[] = []
  private now: { alert: Alert; at: number } | null = null
  private accent = ''
  private blank = true
  onStart: () => void = () => {}

  push(a: Alert) { if (this.queue.length < 30) this.queue.push(a) }

  get(t: number, accent: string) {
    if (this.now && t - this.now.at > IN + HOLD + OUT) this.now = null
    if (!this.now && this.queue.length) {
      this.now = { alert: this.queue.shift()!, at: t }
      this.onStart()
    }
    const c = this.ctx
    if (this.now) {
      this.accent = accent
      this.draw(this.now.alert, t - this.now.at)
      this.blank = false
    } else if (!this.blank) {
      c.clearRect(0, 0, c.canvas.width, c.canvas.height)
      this.blank = true
    }
    return c.canvas
  }

  private draw(a: Alert, t: number) {
    const c = this.ctx
    const { width: W, height: H } = c.canvas
    const come = ease(t / IN)
    const go = Math.max(0, (t - IN - HOLD) / OUT)
    c.clearRect(0, 0, W, H)
    c.save()
    c.globalAlpha = Math.min(1, t / 0.15) * (1 - go)
    c.translate(0, (1 - come) * 90 + go * 40)
    const h = a.note ? 210 : 156
    const y = (H - h) / 2
    c.fillStyle = this.accent
    c.beginPath()
    c.roundRect(20, y, W - 40, h, 26)
    c.fill()
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = light(this.accent) ? '#0b0c0e' : '#ffffff'
    const wide = W - 110
    fit(c, a.name, 850, 60, wide)
    c.fillText(a.name, W / 2, y + 52, wide)
    fit(c, a.text, 600, 36, wide)
    c.fillText(a.text, W / 2, y + 110, wide)
    if (a.note) {
      c.globalAlpha *= 0.85
      fit(c, a.note, 500, 28, wide)
      c.fillText(a.note, W / 2, y + 164, wide)
    }
    c.restore()
  }
}
