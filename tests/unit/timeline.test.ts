import { describe, expect, it } from 'vitest'
import { newClip } from '../../src/model'
import { clipAt, clipLength, formatTime, moveClip, sourceTime, splitAt, trimClip, videoLength } from '../../src/timeline'

const a = { ...newClip('a', 'video', 10), id: 'a' }
const b = { ...newClip('b', 'video', 6), id: 'b', speed: 2 }

describe('zaman çizgisi', () => {
  it('hız süreyi değiştirir', () => {
    expect(clipLength(b)).toBe(3)
    expect(videoLength({ clips: [a, b] })).toBe(13)
  })
  it('kesme anında sonraki klip görünür', () => {
    expect(clipAt([a, b], 9.99)!.clip.id).toBe('a')
    expect(clipAt([a, b], 10)!.clip.id).toBe('b')
    expect(clipAt([a, b], 99)!.clip.id).toBe('b')
    expect(clipAt([], 0)).toBeNull()
  })
  it('kaynak zamanını hıza göre bulur', () => {
    expect(sourceTime(clipAt([a, b], 11)!, 11)).toBe(2)
  })
  it('bölünce toplam süre ve kaynak aralığı korunur', () => {
    const out = splitAt([a, b], 11)!
    expect(out.map((c) => [c.in, c.out])).toEqual([[0, 10], [0, 2], [2, 6]])
    expect(videoLength({ clips: out })).toBe(13)
    expect(new Set(out.map((c) => c.id)).size).toBe(3)
  })
  it('klip ucunda bölmez', () => {
    expect(splitAt([a, b], 10)).toBeNull()
    expect(splitAt([a, b], 13)).toBeNull()
  })
  it('klipleri taşır', () => {
    expect(moveClip([a, b], 1, 0).map((c) => c.id)).toEqual(['b', 'a'])
  })
  it('kırparken kaynağın dışına çıkmaz', () => {
    expect(trimClip(b, 'out', 50, 6).out).toBe(6)
    expect(trimClip(b, 'in', -5, 6).in).toBe(0)
    expect(trimClip(b, 'in', 1, 6).in).toBe(2)
    expect(trimClip(b, 'in', 50, 6).in).toBeCloseTo(5.9)
  })
  it('süreyi yazar', () => {
    expect(formatTime(0)).toBe('0:00,0')
    expect(formatTime(59.97)).toBe('1:00,0')
    expect(formatTime(75.34)).toBe('1:15,3')
  })
})
