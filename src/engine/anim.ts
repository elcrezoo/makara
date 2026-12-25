import { clamp, type Anim, type TextAnim } from '../model'

const LENGTH = 0.45
const out = (x: number) => 1 - (1 - x) ** 3
const back = (x: number) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2

type Timed = { start: number; end: number; enter: TextAnim; exit: Anim }

/** Giriş ve çıkış hareketini tuvale uygular. `cx`, `cy` öğenin ortasıdır. */
export function applyAnim(ctx: CanvasRenderingContext2D, o: Timed, t: number, cx: number, cy: number, W: number, H: number) {
  const span = Math.min(LENGTH, (o.end - o.start) / 2)
  const step = (kind: TextAnim, p: number) => {
    if (p >= 1 || kind === 'none' || kind === 'type' || kind === 'words') return
    const e = out(p)
    ctx.globalAlpha *= kind === 'slide' ? 1 : clamp(e * 1.4, 0, 1)
    if (kind === 'rise') ctx.translate(0, (1 - e) * H * 0.06)
    if (kind === 'slide') ctx.translate(-(1 - e) * W * 1.1, 0)
    if (kind === 'pop') {
      const s = Math.max(0.001, back(p))
      ctx.translate(cx, cy)
      ctx.scale(s, s)
      ctx.translate(-cx, -cy)
    }
  }
  step(o.enter, clamp((t - o.start) / span, 0, 1))
  step(o.exit, clamp((o.end - t) / span, 0, 1))
}
