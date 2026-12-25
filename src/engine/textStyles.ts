import { PLAIN_STYLE, type TextLayer, type TextStyle } from '../model'

type Preset = { id: string; name: string; font: string; color: string; upper?: boolean; spacing?: number; style: Partial<TextStyle> }

/** Hazır yazı görünümleri. Metin, yer ve süre değişmez. */
export const TEXT_STYLES: Preset[] = [
  { id: 'golgeli', name: 'Gölgeli', font: 'Archivo Black', color: '#ffffff', style: { shadow: { color: '#000000', blur: 0.22, x: 0, y: 0.04 } } },
  { id: 'altyazi', name: 'Altyazı', font: 'Poppins', color: '#ffffff', style: { strokes: [{ color: '#000000', width: 0.07 }] } },
  { id: 'etiket', name: 'Etiket', font: 'Poppins', color: '#ffffff', style: { box: { color: '#000000', opacity: 0.75, round: 0.35, pad: 0.4 } } },
  { id: 'hap', name: 'Hap', font: 'Poppins', color: '#111111', style: { box: { color: '#ffffff', opacity: 1, round: 1, pad: 0.55 } } },
  { id: 'fosfor', name: 'Fosforlu', font: 'Archivo Black', color: '#111111', style: { box: { color: '#ffe600', opacity: 1, round: 0, pad: 0.22 } } },
  { id: 'cikartma', name: 'Çıkartma', font: 'Titan One', color: '#ff3d7f', style: { strokes: [{ color: '#ffffff', width: 0.09 }], shadow: { color: '#000000', blur: 0.2, x: 0, y: 0.06 } } },
  { id: 'cifte', name: 'Çift çizgi', font: 'Anton', color: '#ffffff', upper: true, style: { strokes: [{ color: '#111111', width: 0.05 }, { color: '#ffd23f', width: 0.05 }] } },
  { id: 'neon', name: 'Neon pembe', font: 'Righteous', color: '#ffe3f4', style: { glow: { color: '#ff1f8f', size: 0.45 } } },
  { id: 'neonmavi', name: 'Neon mavi', font: 'Monoton', color: '#dffaff', style: { glow: { color: '#00b3ff', size: 0.4 } } },
  { id: 'gunes', name: 'Gün batımı', font: 'Archivo Black', color: '#ffb347', style: { gradient: ['#ffe259', '#ff7a45', '#d62976'], shadow: { color: '#000000', blur: 0.18, x: 0, y: 0.04 } } },
  { id: 'buz', name: 'Buz', font: 'Russo One', color: '#bfefff', style: { gradient: ['#ffffff', '#9be7ff', '#2f80ed'], strokes: [{ color: '#0b2a5b', width: 0.045 }] } },
  { id: 'altin', name: 'Altın', font: 'Playfair Display', color: '#f5d67a', style: { gradient: ['#fff3c4', '#e0b04a', '#8f5a12', '#f6df9b'], shadow: { color: '#000000', blur: 0.12, x: 0, y: 0.05 } } },
  { id: 'krom', name: 'Krom', font: 'Anton', color: '#dddddd', upper: true, style: { gradient: ['#ffffff', '#8d99a6', '#2f3943', '#e8eef3'], strokes: [{ color: '#1b1f24', width: 0.03 }] } },
  { id: 'ucboyut', name: 'Üç boyut', font: 'Archivo Black', color: '#ffd23f', upper: true, style: { depth: { color: '#c2410c', size: 0.13 }, strokes: [{ color: '#5b1a05', width: 0.02 }] } },
  { id: 'cizgiroman', name: 'Çizgi roman', font: 'Bangers', color: '#ffe600', spacing: 0.03, style: { strokes: [{ color: '#111111', width: 0.06 }], depth: { color: '#e11d2e', size: 0.09 } } },
  { id: 'oyun', name: 'Oyun', font: 'Press Start 2P', color: '#7cff6b', style: { depth: { color: '#0b5d1e', size: 0.12 } } },
  { id: 'seker', name: 'Şeker', font: 'Lobster', color: '#ffffff', style: { gradient: ['#ff9ad5', '#ff5fa2'], strokes: [{ color: '#ffffff', width: 0.06 }], shadow: { color: '#a3134f', blur: 0.1, x: 0, y: 0.06 } } },
  { id: 'firca', name: 'Fırça', font: 'Pacifico', color: '#ffffff', style: { shadow: { color: '#000000', blur: 0.16, x: 0.03, y: 0.05 } } },
  { id: 'dergi', name: 'Dergi', font: 'Abril Fatface', color: '#ffffff', style: {} },
  { id: 'sinema', name: 'Sinema', font: 'Bebas Neue', color: '#ffffff', upper: true, spacing: 0.22, style: {} },
  { id: 'davet', name: 'Davetiye', font: 'Dancing Script', color: '#fff4e0', style: { shadow: { color: '#000000', blur: 0.25, x: 0, y: 0.03 } } },
  { id: 'haber', name: 'Son dakika', font: 'Archivo Black', color: '#ffffff', upper: true, style: { box: { color: '#d6281f', opacity: 1, round: 0, pad: 0.35 } } },
]

export function applyStyle(t: TextLayer, id: string) {
  const p = TEXT_STYLES.find((x) => x.id === id)
  if (!p) return
  Object.assign(t, { font: p.font, color: p.color, upper: !!p.upper, spacing: p.spacing ?? 0, style: structuredClone({ ...PLAIN_STYLE, ...p.style }) })
}
