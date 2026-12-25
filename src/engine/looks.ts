import { NO_ADJUST, clamp, type Adjust, type Look } from '../model'

type RGB = [number, number, number]

export type Filter = {
  id: string
  name: string
  adjust: Partial<Adjust>
  /** 0 renkli, 1 siyah beyaz. */
  mono?: number
  /** Gölgelere ve açık tonlara eklenen renk. */
  shadowTint?: RGB
  highlightTint?: RGB
}

export const FILTERS: Filter[] = [
  { id: 'none', name: 'Orijinal', adjust: {} },
  { id: 'canli', name: 'Canlı', adjust: { saturation: 32, contrast: 14, sharpen: 10 } },
  { id: 'sicak', name: 'Sıcak', adjust: { warmth: 34, exposure: 6, saturation: 8 } },
  { id: 'soguk', name: 'Soğuk', adjust: { warmth: -32, contrast: 8 } },
  { id: 'film', name: 'Film', adjust: { contrast: 12, fade: 26, saturation: -10, grain: 28 }, shadowTint: [-0.02, 0.02, 0.05], highlightTint: [0.05, 0.02, -0.04] },
  { id: 'soluk', name: 'Soluk', adjust: { fade: 48, saturation: -26, contrast: -10 } },
  { id: 'gunbatimi', name: 'Gün batımı', adjust: { warmth: 22, saturation: 16, contrast: 8 }, shadowTint: [0.05, -0.02, 0.06], highlightTint: [0.09, 0.02, -0.06] },
  { id: 'gece', name: 'Gece', adjust: { exposure: -14, contrast: 18, saturation: -12, vignette: 30 }, shadowTint: [-0.04, 0, 0.09] },
  { id: 'sinema', name: 'Sinema', adjust: { contrast: 18, saturation: 4, vignette: 18 }, shadowTint: [-0.05, 0.02, 0.06], highlightTint: [0.07, 0.02, -0.05] },
  { id: 'pastel', name: 'Pastel', adjust: { exposure: 14, contrast: -22, saturation: -12, fade: 18 }, highlightTint: [0.04, 0, 0.03] },
  { id: 'nane', name: 'Nane', adjust: { saturation: -8, fade: 14, exposure: 5 }, shadowTint: [-0.03, 0.05, 0.03], highlightTint: [-0.01, 0.03, 0.01] },
  { id: 'sepya', name: 'Sepya', adjust: { fade: 12, vignette: 16 }, mono: 0.88, shadowTint: [0.05, 0.02, -0.03], highlightTint: [0.09, 0.03, -0.08] },
  { id: 'turkuaz', name: 'Turkuaz turuncu', adjust: { contrast: 22, saturation: 10, highlights: -10 }, shadowTint: [-0.09, 0.02, 0.08], highlightTint: [0.1, 0.03, -0.08] },
  { id: 'altin', name: 'Altın saat', adjust: { warmth: 38, exposure: 8, highlights: -14, fade: 10, saturation: 10 }, highlightTint: [0.06, 0.03, -0.04] },
  { id: 'nordik', name: 'Nordik', adjust: { warmth: -20, saturation: -30, contrast: 14, highlights: 8 }, shadowTint: [-0.02, 0.01, 0.04] },
  { id: 'orman', name: 'Orman', adjust: { saturation: -12, contrast: 14, fade: 12, warmth: 8 }, shadowTint: [-0.04, 0.03, 0], highlightTint: [0.03, 0.04, -0.05] },
  { id: 'neon', name: 'Neon gece', adjust: { contrast: 28, saturation: 34, exposure: -8, vignette: 20 }, shadowTint: [0.05, -0.04, 0.12], highlightTint: [0.05, -0.03, 0.08] },
  { id: 'kodak', name: 'Eski rulo', adjust: { warmth: 18, contrast: 16, fade: 20, grain: 20, saturation: 6 }, shadowTint: [0.02, 0.01, -0.01], highlightTint: [0.05, 0.03, -0.06] },
  { id: 'gumus', name: 'Gümüş', adjust: { contrast: 34, saturation: -55, sharpen: 18, highlights: 6 } },
  { id: 'gul', name: 'Gül', adjust: { exposure: 10, contrast: -8, fade: 14, saturation: -6 }, shadowTint: [0.05, -0.01, 0.03], highlightTint: [0.06, -0.01, 0.02] },
  { id: 'siyahbeyaz', name: 'Siyah beyaz', adjust: { contrast: 10 }, mono: 1 },
  { id: 'noir', name: 'Noir', adjust: { contrast: 46, exposure: -6, vignette: 38, grain: 34 }, mono: 1 },
]

export const filterById = (id: string) => FILTERS.find((f) => f.id === id) ?? FILTERS[0]

export type ResolvedLook = { adjust: Adjust; mono: number; shadowTint: RGB; highlightTint: RGB }

export function resolveLook(look: Look): ResolvedLook {
  const f = filterById(look.filter)
  const k = look.amount / 100
  const adjust = { ...NO_ADJUST }
  for (const key of Object.keys(adjust) as (keyof Adjust)[]) {
    adjust[key] = clamp((f.adjust[key] ?? 0) * k + look.adjust[key], -100, 100)
  }
  const scale = (c?: RGB): RGB => (c ? [c[0] * k, c[1] * k, c[2] * k] : [0, 0, 0])
  return { adjust, mono: (f.mono ?? 0) * k, shadowTint: scale(f.shadowTint), highlightTint: scale(f.highlightTint) }
}
