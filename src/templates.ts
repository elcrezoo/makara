import type { Frame } from './engine/compose'
import { cropForAspect } from './engine/geometry'
import { applyStyle } from './engine/textStyles'
import { ASPECT_SIZE, clamp, newClip, newGeometry, newLook, newText, newVideo, type Adjust, type Aspect, type Motion, type PhotoDoc, type TextLayer, type VideoDoc } from './model'
import { videoLength } from './timeline'

/** Bir görüntünün yeri: süre, öncekinden geçiş, geçişin süresi, kamera hareketi, efektler. */
type Slot = [seconds: number, transition?: string, length?: number, motion?: Motion, effects?: [string, number][]]
/** Yazının görünme aralığı videonun başı 0, sonu 1 olacak biçimde verilir. */
type Line = [text: string, style: string, from: number, to: number, more: Partial<TextLayer>]
export type Template = {
  id: string; name: string; group: string; about: string; aspect: Aspect; filter?: string; frame?: { id: string; color: string }
  fit?: 'cover' | 'blur'; slots: Slot[]; texts: Line[]; sounds?: [string, number][]
}

const beat = (s: number, n: number, kinds: string[], more: Partial<Record<number, [string, number][]>> = {}): Slot[] =>
  Array.from({ length: n }, (_, i) => [s, i ? kinds[(i - 1) % kinds.length] : undefined, Math.min(0.35, s / 2.5), (['in', 'out', 'left', 'right'] as const)[i % 4], more[i]])

export const VIDEO_TEMPLATES: Template[] = [
  { id: 'belgesel', name: 'Belgesel açılışı', group: 'Profesyonel', about: 'Ağır tempolu, film ışıklı giriş', aspect: '16:9', filter: 'turkuaz', frame: { id: 'sinema', color: '#000000' },
    slots: [[3, , , 'in'], [2.6, 'glFilmBurn', 0.9, 'left'], [2.6, 'glBokehDissolve', 0.8, 'right'], [3.4, 'glCrossZoom', 0.7, 'out']],
    texts: [['ANADOLU', 'sinema', 0.05, 0.34, { size: 0.15, spacing: 0.35, enter: 'blur', exit: 'blur' }], ['Bir yolculuğun hikâyesi', 'sinema', 0.1, 0.34, { size: 0.05, y: 0.62, enter: 'fade', exit: 'fade' }], ['Birinci bölüm', 'sinema', 0.74, 1, { size: 0.08, enter: 'letters' }]], sounds: [['patlama', 0], ['vuus', 0.24]] },
  { id: 'marka', name: 'Marka filmi', group: 'Profesyonel', about: 'Akışkan geçişler, sakin tipografi', aspect: '16:9', filter: 'nordik',
    slots: beat(2, 6, ['glCrossWarp', 'glLensPush', 'glParallaxPush']).map(([a, b, , d, e]): Slot => [a, b, 0.7, d, e]),
    texts: [['Daha iyisini yap', 'dergi', 0.03, 0.32, { size: 0.12, enter: 'words', exit: 'fade' }], ['Özenle üretildi', 'dergi', 0.38, 0.64, { size: 0.08, y: 0.8, enter: 'rise', exit: 'fade' }], ['marka adın', 'dergi', 0.74, 1, { size: 0.13, enter: 'blur' }]] },
  { id: 'moda', name: 'Moda çekimi', group: 'Profesyonel', about: 'Dergi yazısı, çapraz kesikler', aspect: '9:16', filter: 'gumus',
    slots: beat(1.2, 7, ['glSlashSplit', 'glOverexposure', 'glSnapshot', 'glCrossWarp']).map(([a, b, , d, e]): Slot => [a, b, 0.5, d, e]),
    texts: [['YENİ SEZON', 'dergi', 0, 0.36, { size: 0.15, y: 0.5, enter: 'letters', exit: 'fade' }], ['Sonbahar, Kış', 'dergi', 0.05, 0.36, { size: 0.06, y: 0.62, enter: 'fade', exit: 'fade' }], ['Şimdi mağazada', 'dergi', 0.7, 1, { size: 0.09, y: 0.84, enter: 'rise' }]], sounds: [['hizlivuus', 0.14]] },
  { id: 'teknoloji', name: 'Teknoloji lansmanı', group: 'Profesyonel', about: 'Hologram, neon izler, karanlık ton', aspect: '16:9', filter: 'neon',
    slots: [[1.8, , , 'in'], [1.8, 'glHologram', 0.8, 'out'], [1.8, 'glNeonTrails', 0.9, 'in'], [1.8, 'glForceField', 0.8, 'left'], [2.8, 'glLedWall', 0.9, 'in']],
    texts: [['Geleceği gör', 'neon', 0.02, 0.3, { size: 0.15, enter: 'letters', exit: 'fade' }], ['Yeni nesil tasarım', 'golgeli', 0.4, 0.66, { size: 0.07, y: 0.82, enter: 'type', exit: 'fade' }], ['Çok yakında', 'neon', 0.76, 1, { size: 0.14, enter: 'blur', loop: 'pulse' }]], sounds: [['yukselis', 0.02], ['patlama', 0.76]] },
  { id: 'spor', name: 'Spor özeti', group: 'Profesyonel', about: 'Sert kesmeler, cam kırıkları', aspect: '9:16', filter: 'canli',
    slots: beat(0.9, 9, ['glShardPush', 'whip', 'glCameraShake', 'glPixelStretch'], { 0: [['shake', 40]], 5: [['rgb', 45]] }).map(([a, b, , d, e]): Slot => [a, b, 0.35, d, e]),
    texts: [['MAÇ GÜNÜ', 'golgeli', 0, 0.34, { size: 0.17, enter: 'slam', exit: 'slide' }], ['Son düdüğe kadar', 'etiket', 0.42, 0.7, { size: 0.08, y: 0.8, enter: 'slide', exit: 'slide' }], ['KAZANDIK', 'golgeli', 0.78, 1, { size: 0.18, enter: 'slam', loop: 'shake' }]], sounds: [['patlama', 0], ['alkis', 0.76]] },
  { id: 'emlak', name: 'Emlak turu', group: 'Profesyonel', about: 'Kapıdan odaya geçişler', aspect: '16:9', filter: 'altin',
    slots: [[2.6, , , 'in'], [2.4, 'glDoorway', 0.9, 'in'], [2.4, 'glInsideCube', 0.8, 'left'], [2.4, 'glDoorway', 0.9, 'in'], [3, 'glCurtains', 0.9, 'out']],
    texts: [['Göl manzaralı villa', 'dergi', 0.03, 0.3, { size: 0.1, y: 0.78, enter: 'words', exit: 'fade' }], ['4+1, 240 m²', 'hap', 0.42, 0.68, { size: 0.055, y: 0.84, enter: 'rise', exit: 'fade' }], ['Hemen arayın', 'hap', 0.78, 1, { size: 0.07, y: 0.82, enter: 'pop' }]] },
  { id: 'kolaj', name: 'Kâğıt kolaj', group: 'Profesyonel', about: 'Yırtık kâğıt, fırça ve mürekkep', aspect: '4:5', filter: 'kodak',
    slots: beat(1.7, 6, ['glPaperTear', 'glBrushWipe', 'glInkBleed', 'glScratchOff']).map(([a, b, , d, e]): Slot => [a, b, 0.7, d, e]),
    texts: [['Defterimden', 'firca', 0, 0.34, { size: 0.15, y: 0.45, enter: 'type', exit: 'fade' }], ['küçük anlar', 'firca', 0.72, 1, { size: 0.12, y: 0.5, enter: 'blur' }]] },
  { id: 'podcast', name: 'Podcast kesiti', group: 'Profesyonel', about: 'Alıntı öne çıkar, renkli geçişler', aspect: '9:16', fit: 'blur', filter: 'kodak',
    slots: [[3, , , 'in'], [3.4, 'glCapsules', 0.8, 'out'], [3, 'glLiquidFill', 0.8, 'in']],
    texts: [['Yeni bölüm', 'etiket', 0, 0.3, { size: 0.09, y: 0.14, enter: 'drop', exit: 'fade' }], ['En iyi fikir,\nen basit olandır.', 'fosfor', 0.34, 0.72, { size: 0.08, y: 0.8, enter: 'words', exit: 'fade' }], ['Şimdi dinle', 'hap', 0.76, 1, { size: 0.08, y: 0.82, enter: 'pop', loop: 'pulse' }]] },
  { id: 'gunluk', name: 'Bir günüm', group: 'Günlük', about: 'Kısa vlog, yumuşak geçişler', aspect: '9:16', filter: 'sicak', slots: beat(1.6, 6, ['dissolve', 'slideUp', 'zoom']),
    texts: [['Bir günüm', 'dergi', 0, 0.3, { size: 0.125, y: 0.42, enter: 'letters', exit: 'fade' }], ['iyi ki', 'firca', 0.78, 1, { size: 0.13, y: 0.5, enter: 'blur' }]] },
  { id: 'gezi', name: 'Gezi günlüğü', group: 'Günlük', about: 'Pul çerçeveli gezi anıları', aspect: '4:5', filter: 'film', frame: { id: 'pul', color: '#f7f5f0' }, slots: beat(2, 5, ['push', 'stack', 'pushUp']),
    texts: [['Kapadokya', 'davet', 0, 0.36, { size: 0.14, y: 0.76, enter: 'rise', exit: 'fade' }], ['2026', 'dergi', 0.06, 0.36, { size: 0.07, y: 0.87, enter: 'fade', exit: 'fade' }]] },
  { id: 'ani', name: 'Eski kaset', group: 'Günlük', about: 'VHS görüntüsü, kamera vizörü', aspect: '16:9', filter: 'soluk', frame: { id: 'vizor', color: '#ffffff' },
    slots: beat(2, 5, ['glitch', 'white'], { 0: [['vhs', 55]], 1: [['vhs', 55]], 2: [['vhs', 55]], 3: [['vhs', 55]], 4: [['vhs', 55]] }),
    texts: [['Yaz 1998', 'oyun', 0.04, 0.4, { size: 0.08, x: 0.5, y: 0.82, enter: 'type', exit: 'fade' }]], sounds: [['bozulma', 0]] },
  { id: 'kutlama', name: 'Doğum günü', group: 'Kutlama', about: 'Konfeti, neşeli yazılar', aspect: '9:16', filter: 'canli', frame: { id: 'konfeti', color: '#ffd23f' }, slots: beat(1.5, 6, ['circle', 'heart', 'spin']),
    texts: [['İyi ki doğdun', 'seker', 0, 0.45, { size: 0.15, y: 0.4, enter: 'bounce', exit: 'pop' }], ['Nice yıllara', 'gunes', 0.6, 1, { size: 0.14, y: 0.5, enter: 'wordpop' }]], sounds: [['alkis', 0]] },
  { id: 'ask', name: 'İkimiz', group: 'Kutlama', about: 'Kalpli çerçeve, ışık sızması', aspect: '9:16', filter: 'pastel', frame: { id: 'kalp', color: '#ff4d6d' }, slots: beat(2, 5, ['heart', 'dissolve'], { 0: [['leak', 45]], 3: [['leak', 45]] }),
    texts: [['Seninle', 'davet', 0, 0.35, { size: 0.17, y: 0.45, enter: 'blur', exit: 'fade' }], ['her yer güzel', 'davet', 0.7, 1, { size: 0.13, y: 0.5, enter: 'words' }]] },
  { id: 'dugun', name: 'Düğün davetiyesi', group: 'Kutlama', about: 'Kemerli, sade ve zarif', aspect: '9:16', frame: { id: 'kemer', color: '#f1ece2' }, slots: beat(2.6, 4, ['dissolve', 'blur']),
    texts: [['Elif ile Can', 'davet', 0, 0.55, { size: 0.15, y: 0.74, enter: 'blur', exit: 'fade' }], ['12 Haziran, 19.00', 'dergi', 0.55, 1, { size: 0.07, y: 0.76, enter: 'rise' }]] },
  { id: 'urun', name: 'Ürün tanıtımı', group: 'İş', about: 'Hızlı kesmeler, net mesaj', aspect: '9:16', slots: [[1, , , 'in'], [1, 'whip', 0.3, 'left'], [1, 'whip', 0.3, 'right'], [2.4, 'flash', 0.3, 'in']],
    texts: [['Yeni geldi', 'etiket', 0, 0.42, { size: 0.12, y: 0.24, enter: 'slam', exit: 'slide' }], ['499 TL', 'golgeli', 0.6, 1, { size: 0.2, y: 0.72, enter: 'pop', loop: 'pulse' }], ['Linki profilde', 'hap', 0.7, 1, { size: 0.06, y: 0.86, enter: 'rise' }]], sounds: [['hizlivuus', 0.18], ['hizlivuus', 0.36], ['para', 0.6]] },
  { id: 'kampanya', name: 'Büyük indirim', group: 'İş', about: 'Renkli kampanya duyurusu', aspect: '1:1', filter: 'canli', frame: { id: 'dalga', color: '#ff7a59' }, slots: beat(1.4, 4, ['stripes', 'blocks']),
    texts: [['%50', 'cizgiroman', 0, 0.6, { size: 0.34, y: 0.45, enter: 'slam', exit: 'zoom', loop: 'shake' }], ['Yalnız bu hafta', 'etiket', 0.3, 1, { size: 0.09, y: 0.76, enter: 'slide' }]], sounds: [['patlama', 0]] },
  { id: 'mekan', name: 'Mekân tanıtımı', group: 'İş', about: 'Kafe, otel ve emlak için', aspect: '9:16', filter: 'sicak', frame: { id: 'ince', color: '#ffffff' }, slots: beat(2.2, 5, ['wipe', 'zoom', 'push']),
    texts: [['Köşedeki kafe', 'sinema', 0, 0.4, { size: 0.1, y: 0.8, enter: 'rise', exit: 'fade' }], ['Kadıköy', 'golgeli', 0.05, 0.4, { size: 0.055, y: 0.88, enter: 'fade', exit: 'fade' }], ['Her gün 08.00 - 22.00', 'golgeli', 0.72, 1, { size: 0.06, y: 0.84, enter: 'words' }]] },
  { id: 'ritim', name: 'Hızlı kurgu', group: 'Sosyal', about: 'Yarım saniyelik kesmeler', aspect: '9:16', filter: 'canli', slots: beat(0.6, 10, ['whip', 'glitch', 'zoom', 'flash', 'spin'], { 2: [['rgb', 60]], 5: [['shake', 60]], 8: [['strobe', 40]] }),
    texts: [['HAZIR MISIN', 'golgeli', 0, 0.3, { size: 0.13, enter: 'slam', loop: 'shake' }], ['BAŞLA', 'neon', 0.7, 1, { size: 0.22, enter: 'slam', loop: 'pulse' }]], sounds: [['vuus', 0.1], ['patlama', 0.7]] },
  { id: 'once', name: 'Önce ve sonra', group: 'Sosyal', about: 'İki görüntü, büyük değişim', aspect: '9:16', slots: [[2.4, , , 'in'], [3.6, 'tear', 0.8, 'out']],
    texts: [['Önce', 'etiket', 0, 0.38, { size: 0.12, y: 0.2, enter: 'drop', exit: 'fade' }], ['Sonra', 'fosfor', 0.5, 1, { size: 0.12, y: 0.2, enter: 'pop' }]], sounds: [['yukselis', 0.05], ['zil', 0.45]] },
  { id: 'fragman', name: 'Sinema fragmanı', group: 'Sosyal', about: 'Geniş ekran, siyahtan geçiş', aspect: '16:9', filter: 'sinema', frame: { id: 'sinema', color: '#000000' }, slots: beat(2.4, 5, ['black']),
    texts: [['Bir hikâye', 'sinema', 0.04, 0.3, { size: 0.1, enter: 'blur', exit: 'blur' }], ['yakında', 'sinema', 0.74, 1, { size: 0.14, enter: 'letters' }]], sounds: [['patlama', 0], ['patlama', 0.74]] },
]

export type PhotoTemplate = { id: string; name: string; about: string; aspect: Aspect; filter?: string; adjust?: Partial<Adjust>; frame?: { id: string; color: string }; effects?: [string, number][]; texts: [text: string, style: string, more: Partial<TextLayer>][] }

export const PHOTO_TEMPLATES: PhotoTemplate[] = [
  { id: 'kapak', name: 'YouTube kapağı', about: 'Uzaktan okunan iri yazı', aspect: '16:9', filter: 'canli', adjust: { vignette: 40 },
    texts: [['BUNU DENEDİM', 'cizgiroman', { size: 0.2, y: 0.74, rotation: -4 }], ['7 gün', 'etiket', { size: 0.12, x: 0.16, y: 0.17 }]] },
  { id: 'gonderi', name: 'Duyuru gönderisi', about: 'Sade çerçeve, net başlık', aspect: '4:5', adjust: { exposure: -25 }, frame: { id: 'ince', color: '#ffffff' },
    texts: [['Yeni sezon', 'golgeli', { size: 0.14, y: 0.45 }], ['5 Ocak, 12.00', 'golgeli', { size: 0.055, y: 0.56, font: 'Archivo Variable' }]] },
  { id: 'hikaye', name: 'Hikâye', about: 'Tam ekran, el yazısı', aspect: '9:16', filter: 'film', texts: [['günaydın', 'firca', { size: 0.17, y: 0.2 }], ['Kahvenin yanına ne gider?', 'hap', { size: 0.055, y: 0.82 }]] },
  { id: 'sipsak', name: 'Şipşak', about: 'Altına not düşülmüş fotoğraf', aspect: '4:5', filter: 'soluk', frame: { id: 'polaroid', color: '#f7f5f0' }, texts: [['en güzel gün', 'golgeli', { size: 0.09, y: 0.905, font: 'Caveat', color: '#2a2a2a', style: { gradient: [], angle: 90, strokes: [], shadow: null, glow: null, box: null, depth: null } }]] },
  { id: 'afis', name: 'İndirim afişi', about: 'Vitrin ve sosyal medya için', aspect: '1:1', filter: 'canli', frame: { id: 'dalga', color: '#ffd23f' }, texts: [['%40', 'ucboyut', { size: 0.34, y: 0.42 }], ['Hafta sonuna özel', 'etiket', { size: 0.075, y: 0.72 }]] },
  { id: 'davet', name: 'Davetiye', about: 'Kemerli, zarif', aspect: '4:5', filter: 'pastel', frame: { id: 'kemer', color: '#f1ece2' }, texts: [['Seni bekliyoruz', 'davet', { size: 0.12, y: 0.6 }], ['14 Şubat, 20.00', 'dergi', { size: 0.055, y: 0.72 }]] },
  { id: 'soz', name: 'Alıntı', about: 'Koyu fotoğraf üstünde söz', aspect: '1:1', filter: 'siyahbeyaz', adjust: { exposure: -45 }, texts: [['Yavaş git,\nçok yer gör', 'dergi', { size: 0.13, y: 0.47 }], ['@hesabın', 'golgeli', { size: 0.04, y: 0.9, font: 'Archivo Variable' }]] },
  { id: 'rozet', name: 'Rozet yazı', about: 'Fotoğrafın çevresinde kemer yazı', aspect: '1:1', filter: 'sicak', frame: { id: 'cift', color: '#ffffff' }, texts: [['EL YAPIMI SERAMİK', 'golgeli', { size: 0.085, y: 0.24, curve: 55 }], ['KADIKÖY', 'golgeli', { size: 0.075, y: 0.82, curve: -30 }]] },
]

/** Fotoğrafı şablonun ölçüsüne ortadan kırpar. */
export function buildPhoto(t: PhotoTemplate, m: { id: string; width: number; height: number }, words: string[] = []): PhotoDoc {
  const [W, H] = ASPECT_SIZE[t.aspect]
  const look = newLook()
  if (t.filter) look.filter = t.filter
  Object.assign(look.adjust, t.adjust)
  return {
    mediaId: m.id, look, geometry: { ...newGeometry(), crop: cropForAspect(m.width, m.height, W / H) }, strokes: [], layers: [], backdrop: null, effects: (t.effects ?? []).map(([id, amount]) => ({ id, amount })), frame: t.frame ? { ...t.frame } : null,
    texts: t.texts.flatMap(([text, style, more], i) => {
      const word = words[i] ?? text
      if (!word.trim()) return []
      const x = { ...newText(), text: word }
      applyStyle(x, style)
      return [Object.assign(x, structuredClone(more))]
    }),
  }
}

export type Source = { id: string; kind: 'video' | 'image'; duration: number }

/** Şablonu verilen görüntülerle doldurur. Az dosya sırayla yinelenir, fazlası için yer açılır. */
export function buildTemplate(t: Template, sources: Source[], words: string[] = []): VideoDoc {
  const v = newVideo(t.aspect)
  const n = Math.max(t.slots.length, sources.length)
  for (let i = 0; i < n; i++) {
    const [seconds, transition, length, motion, effects] = t.slots[i < t.slots.length ? i : 1 + ((i - 1) % (t.slots.length - 1))]
    const s = sources[i % sources.length]
    const c = newClip(s.id, s.kind, seconds)
    if (s.kind === 'video') {
      // Aynı video yeniden gelince başka bir yerinden alınır; kısa video yavaşlatılır.
      const free = Math.max(0, s.duration - seconds)
      c.in = (Math.floor(i / sources.length) * seconds) % (free + 0.001)
      c.out = Math.min(s.duration, c.in + seconds)
      c.speed = clamp((c.out - c.in) / seconds, 0.4, 1)
      c.volume = 0.4
    }
    c.fit = t.fit ?? 'cover'
    c.motion = s.kind === 'image' ? motion ?? 'none' : 'none'
    if (t.filter) c.look.filter = t.filter
    if (i && transition) c.transition = { kind: transition, duration: length ?? 0.4 }
    c.effects = (effects ?? []).map(([id, amount]) => ({ id, amount }))
    v.clips.push(c)
  }
  if (t.frame) v.frame = { ...t.frame }
  const len = videoLength(v)
  t.texts.forEach(([text, style, from, to, more], i) => {
    const word = words[i] ?? text
    if (!word.trim()) return
    const x = { ...newText(from * len, to * len), text: word }
    applyStyle(x, style)
    Object.assign(x, more)
    // Kısa yazı tek satırda kalsın, kenara taşmasın.
    const [W, H] = ASPECT_SIZE[t.aspect]
    if (word.length <= 13) x.size = Math.min(x.size, (1.3 * Math.max(1, W / H)) / word.length)
    v.texts.push(x)
  })
  return v
}

export const frameOfSamples = (images: HTMLImageElement[]) => (item: { mediaId: string }): Frame => {
  const img = images[Number(item.mediaId) % images.length]
  return { source: img, width: img.naturalWidth, height: img.naturalHeight }
}
