import { describe, expect, it } from 'vitest'
import { cropForAspect, croppedSize, fitClip, rotateCrop } from '../../src/engine/geometry'
import { resolveLook } from '../../src/engine/looks'
import { nearestAspect, newClip, newGeometry, newLook } from '../../src/model'
import { resizeCrop } from '../../src/ui/CropOverlay'

describe('kırpma', () => {
  it('istenen orana uyar ve ortalanır', () => {
    const c = cropForAspect(4000, 3000, 1)
    expect(c).toEqual({ x: 0.125, y: 0, w: 0.75, h: 1 })
  })
  it('dört kez döndürünce aynı yere gelir', () => {
    const c = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 }
    const r = rotateCrop(rotateCrop(rotateCrop(rotateCrop(c))))
    for (const k of ['x', 'y', 'w', 'h'] as const) expect(r[k]).toBeCloseTo(c[k])
  })
  it('çeyrek dönüşte en ve boy yer değiştirir', () => {
    expect(croppedSize(4000, 3000, { ...newGeometry(), quarter: 1 })).toEqual([3000, 4000])
  })
  it('oran kilitliyken hiçbir tutamaç oranı bozmaz ve taşmaz', () => {
    const start = cropForAspect(1600, 900, 1)
    for (const h of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) for (const d of [-0.9, -0.1, 0.1, 0.9]) {
      const c = resizeCrop(start, h, d, d, 1, 1600, 900)
      expect((c.w * 1600) / (c.h * 900)).toBeCloseTo(1)
      for (const v of [c.x, c.y, 1 - c.x - c.w, 1 - c.y - c.h]) expect(v).toBeGreaterThan(-1e-9)
    }
  })
})

describe('kareye yerleşim', () => {
  const clip = newClip('m', 'video', 5)
  it('sığdırınca tamamı görünür', () => {
    expect(fitClip(clip, 1920, 1080, 1080, 1920).box).toEqual({ x: 0, y: 656, w: 1080, h: 608 })
  })
  it('doldurunca kaynaktan kare oranında bölüm alır', () => {
    const { box, geometry: g } = fitClip({ ...clip, fit: 'cover', zoom: 2, focusX: 1 }, 1920, 1080, 1080, 1920)
    expect(box).toEqual({ x: 0, y: 0, w: 1080, h: 1920 })
    expect((g.crop.w * 1920) / (g.crop.h * 1080)).toBeCloseTo(9 / 16)
    expect(g.crop.x + g.crop.w).toBeCloseTo(1)
  })
  it('ilk klibe en yakın oranı seçer', () => {
    expect(nearestAspect(1080, 1920)).toBe('9:16')
    expect(nearestAspect(4000, 3000)).toBe('1:1')
    expect(nearestAspect(1920, 1080)).toBe('16:9')
  })
})

describe('görünüm', () => {
  it('filtre gücü sıfırken etkisizdir', () => {
    const r = resolveLook({ ...newLook(), filter: 'noir', amount: 0 })
    expect(r.mono).toBe(0)
    expect(Object.values(r.adjust).every((v) => v === 0)).toBe(true)
  })
  it('elle ayar filtrenin üstüne eklenir ve sınırda kalır', () => {
    const look = newLook()
    look.filter = 'noir'
    look.adjust.contrast = 90
    expect(resolveLook(look).adjust.contrast).toBe(100)
  })
})
