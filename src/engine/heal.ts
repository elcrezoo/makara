/**
 * Lekenin yerine konacak en uygun komşu bölgeyi bulur: çevresi, lekenin çevresine en çok benzeyen yer.
 * `inside`: lekenin kapladığı pikseller. Uygun yer yoksa null.
 */
export function healOffset(img: { data: Uint8ClampedArray; width: number; height: number }, inside: Uint8Array): [number, number] | null {
  const { data, width: W, height: H } = img
  const RING = 3
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < W && y < H ? inside[y * W + x] : 0)
  const body: [number, number][] = []
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y)) body.push([x, y])
  if (!body.length) return null
  const xs = body.map((p) => p[0])
  const ys = body.map((p) => p[1])
  const min = (l: number[]) => l.reduce((a, b) => Math.min(a, b))
  const max = (l: number[]) => l.reduce((a, b) => Math.max(a, b))
  const [x0, x1, y0, y1] = [min(xs), max(xs), min(ys), max(ys)]
  const ring: [number, number][] = []
  for (let y = Math.max(0, y0 - RING); y <= Math.min(H - 1, y1 + RING); y++) for (let x = Math.max(0, x0 - RING); x <= Math.min(W - 1, x1 + RING); x++) {
    if (at(x, y)) continue
    if (at(x - RING, y) || at(x + RING, y) || at(x, y - RING) || at(x, y + RING) || at(x - 2, y - 2) || at(x + 2, y - 2) || at(x - 2, y + 2) || at(x + 2, y + 2)) ring.push([x, y])
  }
  const thin = <T,>(l: T[]) => l.filter((_, i) => i % Math.ceil(l.length / 500) === 0)
  const some = thin(body)
  const edge = thin(ring)
  const small = Math.min(x1 - x0, y1 - y0) + 2
  const large = Math.max(x1 - x0, y1 - y0) + 2
  let best: [number, number] | null = null
  let low = Infinity
  for (let r = small + RING; r < Math.max(large * 3, 60); r += Math.max(2, small / 4)) for (let a = 0; a < 32; a++) {
    const dx = Math.round(Math.cos((a / 16) * Math.PI) * r)
    const dy = Math.round(Math.sin((a / 16) * Math.PI) * r)
    if (x0 + dx < 0 || y0 + dy < 0 || x1 + dx >= W || y1 + dy >= H || some.some(([x, y]) => at(x + dx, y + dy))) continue
    let cost = 0
    let n = 0
    for (const [x, y] of edge) {
      if (x + dx < 0 || y + dy < 0 || x + dx >= W || y + dy >= H) continue
      const p = (y * W + x) * 4
      const q = ((y + dy) * W + x + dx) * 4
      for (let c = 0; c < 3; c++) cost += (data[p + c] - data[q + c]) ** 2
      n++
    }
    if (!n) continue
    // Yakın yer, eşit benzerlikteki uzak yere yeğlenir.
    cost = cost / n + r * 0.3
    if (cost < low) { low = cost; best = [dx, dy] }
  }
  return best
}
