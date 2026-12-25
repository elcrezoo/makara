/** Görüntünün üstüne çizilen çerçeveler. Hepsi kodla çizilir, bu yüzden her kare oranına ve boyuta uyar. */
type Ctx = CanvasRenderingContext2D
type Draw = (c: Ctx, W: number, H: number, S: number, color: string) => void
export type FrameDef = { id: string; name: string; group: string; color: string; draw: Draw }

const TAU = Math.PI * 2
/** Her çizimde aynı sonucu veren sayı üreteci: çerçeve oynatırken titremez. */
function dice(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}
/** Dışı dolu, ortası boş. `hole`, boşluğun yolunu çizer. */
function around(c: Ctx, W: number, H: number, color: string, hole: () => void) {
  c.fillStyle = color
  c.beginPath()
  c.rect(0, 0, W, H)
  hole()
  c.fill('evenodd')
}
function heart(c: Ctx, x: number, y: number, r: number, a: number) {
  c.save()
  c.translate(x, y)
  c.rotate(a)
  c.beginPath()
  c.moveTo(0, r)
  c.bezierCurveTo(-r * 1.9, -r * 0.2, -r, -r * 1.3, 0, -r * 0.45)
  c.bezierCurveTo(r, -r * 1.3, r * 1.9, -r * 0.2, 0, r)
  c.fill()
  c.restore()
}
/** Kenar boyunca, köşeden köşeye eşit aralıkla noktalar. */
function edge(W: number, H: number, inset: number, gap: number, at: (x: number, y: number, i: number) => void) {
  const w = W - inset * 2
  const h = H - inset * 2
  const nx = Math.max(2, Math.round(w / gap))
  const ny = Math.max(2, Math.round(h / gap))
  let i = 0
  for (let k = 0; k < nx; k++) { at(inset + (w * k) / nx, inset, i++); at(W - inset - (w * k) / nx, H - inset, i++) }
  for (let k = 0; k < ny; k++) { at(W - inset, inset + (h * k) / ny, i++); at(inset, H - inset - (h * k) / ny, i++) }
}
/** Girintili çıkıntılı kenar: `wobble` kadar oynayan kapalı yol. */
function rough(c: Ctx, W: number, H: number, inset: number, step: number, wobble: number, seed: number) {
  const r = dice(seed)
  const j = () => inset + (r() - 0.5) * wobble
  c.moveTo(j(), j())
  for (let x = inset + step; x < W - inset; x += step) c.lineTo(x, j())
  for (let y = inset + step; y < H - inset; y += step) c.lineTo(W - j(), y)
  for (let x = W - inset - step; x > inset; x -= step) c.lineTo(x, H - j())
  for (let y = H - inset - step; y > inset; y -= step) c.lineTo(j(), y)
  c.closePath()
}
function corners(c: Ctx, W: number, H: number, inset: number, len: number) {
  for (const [x, y, dx, dy] of [[inset, inset, 1, 1], [W - inset, inset, -1, 1], [W - inset, H - inset, -1, -1], [inset, H - inset, 1, -1]]) {
    c.beginPath()
    c.moveTo(x + dx * len, y)
    c.lineTo(x, y)
    c.lineTo(x, y + dy * len)
    c.stroke()
  }
}

export const FRAMES: FrameDef[] = [
  { id: 'ince', name: 'İnce çizgi', group: 'Sade', color: '#ffffff', draw: (c, W, H, S, color) => {
    c.strokeStyle = color
    c.lineWidth = S * 0.006
    c.strokeRect(S * 0.045, S * 0.045, W - S * 0.09, H - S * 0.09)
  } },
  { id: 'kalin', name: 'Kalın', group: 'Sade', color: '#ffffff', draw: (c, W, H, S, color) => around(c, W, H, color, () => c.rect(S * 0.05, S * 0.05, W - S * 0.1, H - S * 0.1)) },
  { id: 'cift', name: 'Çift çizgi', group: 'Sade', color: '#ffffff', draw: (c, W, H, S, color) => {
    c.strokeStyle = color
    c.lineWidth = S * 0.014
    c.strokeRect(S * 0.04, S * 0.04, W - S * 0.08, H - S * 0.08)
    c.lineWidth = S * 0.004
    c.strokeRect(S * 0.062, S * 0.062, W - S * 0.124, H - S * 0.124)
  } },
  { id: 'yuvarlak', name: 'Yuvarlak köşe', group: 'Sade', color: '#ffffff', draw: (c, W, H, S, color) => around(c, W, H, color, () => c.roundRect(S * 0.04, S * 0.04, W - S * 0.08, H - S * 0.08, S * 0.09)) },
  { id: 'kemer', name: 'Kemer', group: 'Sade', color: '#f1ece2', draw: (c, W, H, S, color) => around(c, W, H, color, () => {
    const m = S * 0.08
    const r = Math.min((W - m * 2) / 2, (H - m * 2) / 2)
    c.roundRect(m, m, W - m * 2, H - m * 2, [r, r, 0, 0])
  }) },
  { id: 'polaroid', name: 'Şipşak', group: 'Fotoğraf', color: '#f7f5f0', draw: (c, W, H, S, color) => around(c, W, H, color, () => c.rect(S * 0.055, S * 0.055, W - S * 0.11, H - S * 0.27)) },
  { id: 'film', name: 'Film şeridi', group: 'Fotoğraf', color: '#141414', draw: (c, W, H, S, color) => {
    const wide = W > H
    const band = S * 0.1
    const [w, h, gap] = [S * 0.045, S * 0.032, S * 0.075]
    const long = wide ? W : H
    const n = Math.round(long / gap)
    c.fillStyle = color
    c.beginPath()
    if (wide) { c.rect(0, 0, W, band); c.rect(0, H - band, W, band) } else { c.rect(0, 0, band, H); c.rect(W - band, 0, band, H) }
    c.fill()
    c.fillStyle = '#f4f1ea'
    for (let i = 0; i < n; i++) {
      const at = ((i + 0.5) * long) / n
      for (const side of [band / 2, (wide ? H : W) - band / 2]) {
        c.beginPath()
        if (wide) c.roundRect(at - h / 2, side - w / 2, h, w, S * 0.007)
        else c.roundRect(side - w / 2, at - h / 2, w, h, S * 0.007)
        c.fill()
      }
    }
  } },
  { id: 'pul', name: 'Pul', group: 'Fotoğraf', color: '#f7f5f0', draw: (c, W, H, S, color) => {
    around(c, W, H, color, () => c.rect(S * 0.075, S * 0.075, W - S * 0.15, H - S * 0.15))
    c.save()
    c.globalCompositeOperation = 'source-over'
    c.fillStyle = '#1c1c1c'
    edge(W, H, 0, S * 0.058, (x, y) => { c.beginPath(); c.arc(x, y, S * 0.017, 0, TAU); c.fill() })
    c.restore()
  } },
  { id: 'yirtik', name: 'Yırtık kâğıt', group: 'Fotoğraf', color: '#f7f5f0', draw: (c, W, H, S, color) => {
    around(c, W, H, '#00000040', () => rough(c, W, H, S * 0.066, S * 0.016, S * 0.034, 91))
    around(c, W, H, color, () => rough(c, W, H, S * 0.058, S * 0.016, S * 0.034, 91))
  } },
  { id: 'firca', name: 'Fırça', group: 'Fotoğraf', color: '#ffffff', draw: (c, W, H, S, color) => {
    c.globalAlpha *= 0.45
    around(c, W, H, color, () => rough(c, W, H, S * 0.085, S * 0.007, S * 0.06, 17))
    c.globalAlpha /= 0.45
    around(c, W, H, color, () => rough(c, W, H, S * 0.05, S * 0.007, S * 0.05, 43))
  } },
  { id: 'vizor', name: 'Vizör', group: 'Ekran', color: '#ffffff', draw: (c, W, H, S, color) => {
    c.strokeStyle = color
    c.lineWidth = S * 0.007
    corners(c, W, H, S * 0.07, S * 0.11)
    c.lineWidth = S * 0.004
    c.beginPath()
    c.moveTo(W / 2 - S * 0.03, H / 2); c.lineTo(W / 2 + S * 0.03, H / 2)
    c.moveTo(W / 2, H / 2 - S * 0.03); c.lineTo(W / 2, H / 2 + S * 0.03)
    c.stroke()
    c.fillStyle = '#e8261c'
    c.beginPath()
    c.arc(S * 0.125, S * 0.128, S * 0.015, 0, TAU)
    c.fill()
    c.fillStyle = color
    c.font = `650 ${S * 0.042}px "Archivo Variable"`
    c.textBaseline = 'middle'
    c.textAlign = 'left'
    c.fillText('REC', S * 0.155, S * 0.13)
  } },
  { id: 'sinema', name: 'Sinema bandı', group: 'Ekran', color: '#000000', draw: (c, W, H, _S, color) => {
    const b = W > H ? Math.max(0, (H - W / 2.39) / 2) : H * 0.11
    c.fillStyle = color
    c.fillRect(0, 0, W, b)
    c.fillRect(0, H - b, W, b)
  } },
  { id: 'pencere', name: 'Tarayıcı', group: 'Ekran', color: '#ececec', draw: (c, W, H, S, color) => {
    const m = S * 0.03
    const bar = S * 0.085
    around(c, W, H, color, () => c.roundRect(m, m + bar, W - m * 2, H - m * 2 - bar, S * 0.02))
    ;['#ef5b50', '#f3bd3f', '#58c146'].forEach((d, i) => { c.fillStyle = d; c.beginPath(); c.arc(m * 2 + i * S * 0.042, m + bar * 0.42, S * 0.013, 0, TAU); c.fill() })
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.roundRect(S * 0.22, m + bar * 0.12, W - S * 0.3, bar * 0.6, bar * 0.3)
    c.fill()
  } },
  { id: 'neon', name: 'Neon', group: 'Eğlenceli', color: '#ff3fb4', draw: (c, W, H, S, color) => {
    c.shadowColor = color
    c.strokeStyle = color
    c.lineWidth = S * 0.014
    for (const b of [0.09, 0.04]) {
      c.shadowBlur = S * b
      c.beginPath()
      c.roundRect(S * 0.05, S * 0.05, W - S * 0.1, H - S * 0.1, S * 0.06)
      c.stroke()
    }
    c.shadowBlur = 0
    c.strokeStyle = '#ffffff'
    c.lineWidth = S * 0.005
    c.stroke()
  } },
  { id: 'kalp', name: 'Kalpler', group: 'Eğlenceli', color: '#ff4d6d', draw: (c, W, H, S, color) => {
    const r = dice(5)
    c.fillStyle = color
    edge(W, H, S * 0.05, S * 0.105, (x, y) => heart(c, x + (r() - 0.5) * S * 0.03, y + (r() - 0.5) * S * 0.03, S * (0.018 + r() * 0.022), (r() - 0.5) * 0.9))
  } },
  { id: 'konfeti', name: 'Konfeti', group: 'Eğlenceli', color: '#ffd23f', draw: (c, W, H, S, color) => {
    const r = dice(77)
    const mix = [color, '#ff4d6d', '#2f7bff', '#25b872', '#ffffff']
    for (let ring = 0; ring < 3; ring++) {
      edge(W, H, S * (0.02 + ring * 0.035), S * (0.05 + ring * 0.045), (x, y, i) => {
        c.save()
        c.translate(x + (r() - 0.5) * S * 0.05, y + (r() - 0.5) * S * 0.05)
        c.rotate(r() * TAU)
        c.fillStyle = mix[(i + ring) % mix.length]
        const s = S * (0.012 + r() * 0.012)
        if (i % 3) c.fillRect(-s, -s / 2.6, s * 2, s / 1.3)
        else { c.beginPath(); c.arc(0, 0, s * 0.7, 0, TAU); c.fill() }
        c.restore()
      })
    }
  } },
  { id: 'dalga', name: 'Dalgalı', group: 'Eğlenceli', color: '#ff7a59', draw: (c, W, H, S, color) => around(c, W, H, color, () => {
    const m = S * 0.075
    const pts: [number, number][] = []
    const nx = Math.round((W - m * 2) / (S * 0.1)) * 2
    const ny = Math.round((H - m * 2) / (S * 0.1)) * 2
    const amp = S * 0.018
    const add = (n: number, f: (k: number, w: number) => [number, number]) => { for (let i = 0; i < n * 8; i++) pts.push(f(i / (n * 8), Math.sin((i / 8) * Math.PI) * amp)) }
    add(nx, (k, w) => [m + (W - m * 2) * k, m + w])
    add(ny, (k, w) => [W - m - w, m + (H - m * 2) * k])
    add(nx, (k, w) => [W - m - (W - m * 2) * k, H - m - w])
    add(ny, (k, w) => [m + w, H - m - (H - m * 2) * k])
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
    c.closePath()
  }) },
]

export function drawBorder(c: Ctx, f: { id: string; color: string } | null | undefined) {
  const def = f && FRAMES.find((x) => x.id === f.id)
  if (!def) return
  const { width: W, height: H } = c.canvas
  c.save()
  def.draw(c, W, H, Math.min(W, H), f.color)
  c.restore()
}
