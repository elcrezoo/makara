/** Çıkartma ve şekiller. Şekiller 200x200 alanda tek renkle çizilir. */
export const STICKERS: [string, string][] = [
  ['Duygu', '😂😍🥹😎🤯😱🥳😭🤔😴🤩😡🙄😇🤫🫠'],
  ['El ve kalp', '👍👏🙌👀👇👉👆✌️🤝💪🙏❤️💔💯💥✨'],
  ['Hayvan ve doğa', '🐱🐶🐰🦊🐼🐾🌿🌸🌞🌈⛄🌊🍀🌙⭐🔥'],
  ['Nesne', '🎬🎵📸🎁🎉🏆💡💰🛒🚀⏰📌✅❌❗❓'],
]
/** Hareketli çıkartmalar: public/hareketli içindeki dosya, simge, ad. */
export const MOVING: [code: string, icon: string, name: string][] = [
  ['1f600', '😀', 'gülen yüz'],
  ['1f602', '😂', 'kahkaha'],
  ['1f60d', '😍', 'kalpli gözler'],
  ['1f970', '🥰', 'sevgi'],
  ['1f60e', '😎', 'havalı'],
  ['1f929', '🤩', 'yıldızlı gözler'],
  ['1f973', '🥳', 'parti'],
  ['1f61c', '😜', 'göz kırpan'],
  ['1f62d', '😭', 'ağlayan'],
  ['1f631', '😱', 'çığlık'],
  ['1f92f', '🤯', 'şaşkın'],
  ['1f621', '😡', 'kızgın'],
  ['1f914', '🤔', 'düşünen'],
  ['1f634', '😴', 'uyuyan'],
  ['1f44d', '👍', 'beğeni'],
  ['1f44f', '👏', 'alkış'],
  ['1f44b', '👋', 'el sallama'],
  ['1f64f', '🙏', 'teşekkür'],
  ['1f4aa', '💪', 'güç'],
  ['270c_fe0f', '✌️', 'zafer'],
  ['2764_fe0f', '❤️', 'kalp'],
  ['1f495', '💕', 'iki kalp'],
  ['1f498', '💘', 'oklu kalp'],
  ['1f525', '🔥', 'ateş'],
  ['2728', '✨', 'parıltı'],
  ['1f31f', '🌟', 'yıldız'],
  ['1f4a5', '💥', 'patlama'],
  ['26a1', '⚡', 'şimşek'],
  ['1f4af', '💯', 'yüz puan'],
  ['1f389', '🎉', 'konfeti'],
  ['1f38a', '🎊', 'konfeti topu'],
  ['1f3c6', '🏆', 'kupa'],
  ['1f680', '🚀', 'roket'],
  ['1f308', '🌈', 'gökkuşağı'],
  ['1f339', '🌹', 'gül'],
  ['1f431', '🐱', 'kedi'],
  ['1f3b6', '🎶', 'müzik'],
  ['1f4b8', '💸', 'uçan para'],
  ['23f0', '⏰', 'çalar saat'],
  ['2705', '✅', 'onay'],
  ['274c', '❌', 'çarpı'],
]
const line = 'fill="none" stroke="C" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"'
export const SHAPES = [
  { id: 'ok', name: 'Ok', svg: `<path d="M20 100H175M120 45l55 55-55 55" ${line}/>` },
  { id: 'kivrikok', name: 'Kıvrık ok', svg: `<path d="M25 40C30 130 90 160 170 140M130 100l42 38-38 42" ${line}/>` },
  { id: 'halka', name: 'Elle çizilmiş halka', svg: `<path d="M35 118C12 60 60 25 115 28s78 45 65 92-74 58-115 46S15 105 45 62" ${line.replace('16', '10')}/>` },
  { id: 'altcizgi', name: 'Altını çiz', svg: `<path d="M15 95C70 80 130 78 185 88C130 90 80 98 45 116C90 108 130 108 160 114" ${line.replace('16', '10')}/>` },
  { id: 'balon', name: 'Konuşma balonu', svg: '<path d="M30 25h140q18 0 18 18v80q0 18-18 18H95l-45 40 8-40H30q-18 0-18-18V43q0-18 18-18Z" fill="C"/>' },
  { id: 'patlama', name: 'Patlama', svg: `<path d="${Array.from({ length: 24 }, (_, i) => { const r = i % 2 ? 66 : 96; const a = (i / 24) * 6.2832; return `${i ? 'L' : 'M'}${(100 + Math.cos(a) * r).toFixed(1)} ${(100 + Math.sin(a) * r).toFixed(1)}` }).join('')}Z" fill="C"/>` },
  { id: 'yildiz', name: 'Yıldız', svg: '<path d="M100 12l27 57 62 8-45 43 11 62-55-30-55 30 11-62-45-43 62-8Z" fill="C" stroke="C" stroke-width="8" stroke-linejoin="round"/>' },
  { id: 'kalp', name: 'Kalp', svg: '<path d="M100 180C20 125 8 82 22 52c17-36 63-32 78 4 15-36 61-40 78-4 14 30 2 73-78 128Z" fill="C"/>' },
  { id: 'tik', name: 'Onay', svg: `<path d="M30 108l45 45 95-105" ${line.replace('16', '24')}/>` },
  { id: 'carpi', name: 'Çarpı', svg: `<path d="M45 45l110 110M155 45L45 155" ${line.replace('16', '24')}/>` },
  { id: 'daire', name: 'Daire', svg: '<circle cx="100" cy="100" r="92" fill="C"/>' },
  { id: 'kutu', name: 'Kutu', svg: '<rect x="8" y="8" width="184" height="184" rx="18" fill="C"/>' },
]
export const shapeSvg = (id: string, color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 200 200">${SHAPES.find((s) => s.id === id)!.svg.replaceAll('"C"', `"${color}"`)}</svg>`
export const shapeUrl = (id: string, color: string) => `data:image/svg+xml,${encodeURIComponent(shapeSvg(id, color))}`

export async function shapeFile(id: string, color: string): Promise<Blob> {
  const img = new Image()
  img.src = shapeUrl(id, color)
  await img.decode()
  const c = new OffscreenCanvas(800, 800)
  c.getContext('2d')!.drawImage(img, 0, 0)
  return c.convertToBlob({ type: 'image/png' })
}
