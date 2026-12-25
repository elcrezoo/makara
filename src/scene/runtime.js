// Her sahnenin başına eklenir. Sayfanın saatini durdurur ve yalnızca __makara.seek(t) ile ilerletir.
(() => {
  const cfg = __CONFIG__
  const realRaf = window.requestAnimationFrame.bind(window)
  const realNow = performance.now.bind(performance)
  const epoch = 1767225600000
  let now = 0
  let queue = []
  let handle = 0
  let seed = 1
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  performance.now = () => now * 1000
  Date.now = () => epoch + now * 1000
  window.requestAnimationFrame = (fn) => (queue.push([++handle, fn]), handle)
  window.cancelAnimationFrame = (id) => { queue = queue.filter((q) => q[0] !== id) }

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
  const ease = {
    linear: (x) => x, in: (x) => x * x * x, out: (x) => 1 - (1 - x) ** 3,
    inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
  }
  /** interpolate(kare, [0, 30], [0, 1], 'out'): aralık dışında uç değerde kalır. */
  const interpolate = (v, input, output, easing = 'linear') => {
    let i = 0
    while (i < input.length - 2 && v > input[i + 1]) i++
    const p = clamp((v - input[i]) / (input[i + 1] - input[i]), 0, 1)
    return output[i] + (output[i + 1] - output[i]) * (typeof easing === 'function' ? easing : ease[easing])(p)
  }
  /** Yay hareketi: saniyeyi alır, 0'dan 1'e (hafif taşarak) gider. */
  const spring = (t, { stiffness = 120, damping = 14, mass = 1 } = {}) => {
    if (t <= 0) return 0
    const w = Math.sqrt(stiffness / mass)
    const z = damping / (2 * Math.sqrt(stiffness * mass))
    if (z >= 1) return 1 - Math.exp(-w * t) * (1 + w * t)
    const d = w * Math.sqrt(1 - z * z)
    return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t))
  }

  const frames = []
  const makara = {
    ...cfg, vars: {}, interpolate, spring,
    /** Her karede çağrılır: ({ frame, time, progress }) */
    onFrame: (fn) => { frames.push(fn) },
  }
  window.makara = makara
  window.heimer = makara
  // HyperFrames sahneleriyle ortak kullanım
  window.__timelines = window.__timelines || {}
  window.__hyperframes = { getVariables: () => ({ ...makara.vars }) }

  let declared = []
  const fill = () => {
    try { declared = JSON.parse(document.documentElement.dataset.compositionVariables || '[]') } catch { declared = [] }
    for (const v of declared) makara.vars[v.id] = cfg.values[v.id] ?? v.default ?? ''
    for (const [k, v] of Object.entries(makara.vars)) document.documentElement.style.setProperty(`--${k}`, String(v))
    for (const el of document.querySelectorAll('[data-var]')) {
      const v = makara.vars[el.dataset.var] ?? ''
      if (el instanceof HTMLImageElement) {
        if (v) el.src = v
        else el.hidden = true
      } else el.textContent = v
    }
  }
  // Değişkenler, sahnenin kendi betikleri çalışmadan hazır olmalı.
  const root = document.documentElement
  const early = () => {
    try { for (const v of JSON.parse(root.dataset.compositionVariables || '[]')) makara.vars[v.id] = cfg.values[v.id] ?? v.default ?? '' } catch { /* tanım bozuksa boş kalır */ }
  }
  early()
  document.addEventListener('DOMContentLoaded', fill)

  const known = new Map()
  const collect = () => {
    for (const a of document.getAnimations()) {
      if (known.has(a)) continue
      const host = a.effect?.target?.closest?.('[data-start]')
      known.set(a, host ? Number(host.dataset.start) || 0 : 0)
      a.pause()
    }
  }
  const settle = () => new Promise((r) => realRaf(() => realRaf(r)))

  async function seek(t, wait = true) {
    now = t
    const frame = Math.round(t * cfg.fps)
    for (const el of document.querySelectorAll('[data-start]')) {
      if (el.dataset.compositionId) continue
      const s = Number(el.dataset.start) || 0
      const d = el.dataset.duration ? Number(el.dataset.duration) : Infinity
      el.style.visibility = t >= s && t < s + d ? '' : 'hidden'
    }
    for (const fn of frames) fn({ frame, time: t, progress: clamp(t / cfg.duration, 0, 1) })
    const run = queue
    queue = []
    for (const [, fn] of run) fn(t * 1000)
    for (const tl of Object.values(window.__timelines)) {
      tl.pause?.()
      tl.seek?.(t, false)
    }
    collect()
    for (const [a, start] of known) a.currentTime = Math.max(0, t - start) * 1000
    const media = [...document.querySelectorAll('video')].map((v) => {
      v.pause()
      const at = clamp(t - (Number(v.dataset.start) || 0) + (Number(v.dataset.mediaStart) || 0), 0, v.duration || 0)
      if (v.readyState && Math.abs(v.currentTime - at) < 0.001) return null
      return new Promise((r) => {
        v.addEventListener('seeked', r, { once: true })
        setTimeout(r, 2000)
        v.currentTime = at
      })
    })
    if (!wait) return
    await Promise.all(media)
    await settle()
  }

  const loaded = new Promise((r) => (document.readyState === 'complete' ? r() : window.addEventListener('load', r)))
  window.__makara = {
    seek,
    async ready() {
      await loaded
      await Promise.all([...document.images].map((i) => i.decode().catch(() => {})))
      await document.fonts.ready
      await seek(0)
      await document.fonts.ready
    },
  }

  // Arayüzdeki küçük önizleme: durağan kare, üzerine gelince oynar.
  if (cfg.live) {
    let from = null
    const loop = () => {
      if (from === null) return
      void seek(((realNow() - from) / 1000) % cfg.duration, false)
      realRaf(loop)
    }
    window.__makara.ready().then(() => seek(cfg.poster))
    window.addEventListener('message', (e) => {
      if (e.data === 'play' && from === null) {
        from = realNow()
        loop()
      } else if (e.data === 'stop') {
        from = null
        void seek(cfg.poster)
      }
    })
  }
})()
