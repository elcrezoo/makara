import { describe, expect, it } from 'vitest'
import { running, type Ad } from '../../src/ads'
import { ANIMS, LOOPS } from '../../src/engine/anim'
import { FRAMES } from '../../src/engine/frames'
import { EFFECTS, TRANSITIONS } from '../../src/engine/glsl'
import { FILTERS } from '../../src/engine/looks'
import { SOUNDS } from '../../src/engine/sounds'
import { TEXT_STYLES } from '../../src/engine/textStyles'
import { PHOTO_TEMPLATES, VIDEO_TEMPLATES, buildPhoto, buildTemplate } from '../../src/templates'
import { newClip } from '../../src/model'
import { RAMPS, clipsLength, rampClip, videoLength } from '../../src/timeline'

const has = (l: { id: string }[], id: string) => expect(l.map((x) => x.id)).toContain(id)
const photo = (id: string) => ({ id, kind: 'image' as const, duration: 0 })

describe('şablonlar', () => {
  it.each(VIDEO_TEMPLATES.map((t) => [t.name, t] as const))('%s yalnızca var olan parçaları kullanır', (_n, t) => {
    const v = buildTemplate(t, [photo('a'), photo('b')])
    for (const c of v.clips) {
      if (c.transition.kind !== 'none') has(TRANSITIONS, c.transition.kind)
      for (const e of c.effects) has(EFFECTS, e.id)
      has(FILTERS, c.look.filter)
    }
    if (v.frame) has(FRAMES, v.frame.id)
    for (const x of t.texts) has(TEXT_STYLES, x[1])
    for (const x of v.texts) {
      has(ANIMS, x.enter); has(ANIMS, x.exit); has(LOOPS, x.loop)
      expect(x.end).toBeLessThanOrEqual(videoLength(v) + 1e-6)
    }
    for (const [id] of t.sounds ?? []) has(SOUNDS, id)
  })
  it('fazla dosyaya yer açar, kısa videoyu yavaşlatır, boş yazıyı koymaz', () => {
    const t = VIDEO_TEMPLATES[0]
    expect(buildTemplate(t, Array.from({ length: 9 }, (_, i) => photo(String(i)))).clips.map((c) => c.mediaId)).toEqual([...'012345678'])
    const v = buildTemplate(t, [{ id: 'k', kind: 'video', duration: 0.8 }], ['', 'son'])
    expect(v.clips[0]).toMatchObject({ in: 0, out: 0.8, speed: 0.5 })
    expect(v.texts.map((x) => x.text)).toEqual(['son'])
  })
})

it('reklamlar yerine, tarihine ve güvenli adrese göre seçilir', () => {
  const ad: Ad = { id: 'a', yer: ['ana'], baslik: 'b', metin: 'm', dugme: 'd', baglanti: 'https://x.y' }
  const now = Date.parse('2026-12-25')
  const list = [ad, { ...ad, id: 'kayit', yer: ['kayit' as const] }, { ...ad, id: 'eski', bitis: '2026-12-01' }, { ...ad, id: 'yeni', baslangic: '2027-01-01' }, { ...ad, id: 'kotu', baglanti: 'javascript:alert(1)' }]
  expect(running(list, 'ana', now).map((x) => x.id)).toEqual(['a'])
})

it('fotoğraf şablonları var olan parçaları kullanır ve ölçüye kırpar', () => {
  for (const t of PHOTO_TEMPLATES) {
    const p = buildPhoto(t, { id: 'a', width: 3000, height: 2000 })
    has(FILTERS, p.look.filter)
    if (p.frame) has(FRAMES, p.frame.id)
    for (const x of t.texts) has(TEXT_STYLES, x[1])
    const [w, h] = t.aspect.split(':').map(Number)
    expect((p.geometry.crop.w * 3000) / (p.geometry.crop.h * 2000)).toBeCloseTo(w / h, 2)
  }
})

it('hız eğrisi kaynağı boşluksuz böler, kısa klibi geri çevirir', () => {
  const c = { ...newClip('v', 'video', 9), in: 1, transition: { kind: 'dissolve', duration: 0.5 } }
  for (const r of RAMPS) {
    expect(r.steps.reduce((a, s) => a + s[0], 0)).toBeCloseTo(1)
    const parts = rampClip(c, r.id)!
    expect([parts[0].in, parts.at(-1)!.out]).toEqual([1, 9])
    parts.slice(1).forEach((p, i) => { expect(p.in).toBe(parts[i].out); expect(p.transition.kind).toBe('none') })
    expect(clipsLength(parts)).toBeCloseTo(r.steps.reduce((a, [part, speed]) => a + (part * 8) / speed, 0))
  }
  expect(rampClip(newClip('v', 'video', 0.3), 'mermi')).toBeNull()
})
