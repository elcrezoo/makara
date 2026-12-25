import { describe, expect, it } from 'vitest'
import { newAudio, newClip, newOverlay, newVideo, upgradeDoc, type Doc } from '../../src/model'
import {
  clipAt, clipLength, clipsAt, formatTime, gainAt, moveClip, overlayEnd, parseSubtitles, place, sounds, sourceTime, splitAt, splitItem, trimClip, trimItem, videoLength,
} from '../../src/timeline'

const a = { ...newClip('a', 'video', 10), id: 'a' }
const b = { ...newClip('b', 'video', 6), id: 'b', speed: 2 }

describe('zaman çizgisi', () => {
  it('hız süreyi değiştirir', () => {
    expect(clipLength(b)).toBe(3)
    expect(videoLength({ clips: [a, b], overlays: [] })).toBe(13)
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
    expect(videoLength({ clips: out, overlays: [] })).toBe(13)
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

describe('geçişler', () => {
  const c = { ...b, transition: { kind: 'dissolve' as const, duration: 1 } }
  it('klipler geçiş süresince üst üste gelir ve video kısalır', () => {
    expect(place([a, c]).map((p) => [p.start, p.end, p.lead])).toEqual([[0, 10, 0], [9, 12, 1]])
    expect(clipsAt([a, c], 9.5).map((p) => p.clip.id)).toEqual(['a', 'b'])
    expect(clipsAt([a, c], 10).map((p) => p.clip.id)).toEqual(['b'])
  })
  it('geçiş, kısa klibin yarısını aşmaz; ilk klipte yok sayılır', () => {
    expect(place([a, { ...c, transition: { kind: 'dissolve', duration: 9 } }])[1].lead).toBe(1.5)
    expect(place([c, a])[0].lead).toBe(0)
  })
  it('sesler geçişte birbirine karışır', () => {
    const [x, y] = sounds({ ...newVideo('1:1'), clips: [a, c] })
    expect(gainAt(x, 9.5)).toBeCloseTo(0.5)
    expect(gainAt(y, 9.5)).toBeCloseTo(0.5)
    expect(gainAt(y, 11)).toBe(1)
  })
})

describe('katman ve ses', () => {
  const o = { ...newOverlay('m', 'video', 8, 2), id: 'o' }
  it('katman videoyu uzatabilir', () => {
    expect(videoLength({ clips: [b], overlays: [o] })).toBe(10)
  })
  it('sol uç kırpılınca sağ uç yerinde kalır', () => {
    const n = trimItem(o, 'in', 3, 8)
    expect([n.start, n.in, overlayEnd(n)]).toEqual([5, 3, 10])
    const back = trimItem(n, 'in', -99, 8)
    expect([back.start, back.in, overlayEnd(back)]).toEqual([2, 0, 10])
  })
  it('bölünen parçalar arasında boşluk kalmaz', () => {
    const [x, y] = splitItem(o, 6)!
    expect([x.in, x.out, y.start, y.in, y.out]).toEqual([0, 4, 6, 4, 8])
    expect(splitItem(o, 1)).toBeNull()
  })
  it('ses videonun sonunda kesilir', () => {
    const v = { ...newVideo('1:1'), clips: [b], audio: [newAudio('s', 1, 60)] }
    expect(sounds(v).at(-1)!.end).toBe(3)
  })
})

describe('altyazı ve eski kayıtlar', () => {
  it('SRT ve VTT okur', () => {
    expect(parseSubtitles('1\r\n00:00:01,500 --> 00:00:03,000\r\nMerhaba\r\n<i>dünya</i>\r\n\r\n2\r\n00:01:00,000 --> 00:01:02,000\r\nSon'))
      .toEqual([{ start: 1.5, end: 3, text: 'Merhaba\ndünya' }, { start: 60, end: 62, text: 'Son' }])
    expect(parseSubtitles('WEBVTT\n\n00:02.000 --> 00:04.000 align:start\nSelam')).toEqual([{ start: 2, end: 4, text: 'Selam' }])
    expect(parseSubtitles('bozuk')).toEqual([])
  })
  it('ilk sürümün müziği ses kanalına taşınır', () => {
    const old = { mode: 'video', photo: null, video: { aspect: '9:16', texts: [], clips: [{ id: 'k', mediaId: 'm', kind: 'video', in: 1, out: 4 }], music: { mediaId: 's', volume: 0.4, offset: 5, fadeOut: true } } }
    const v = upgradeDoc(old as unknown as Doc).video!
    expect(v.audio[0]).toMatchObject({ mediaId: 's', in: 5, volume: 0.4, start: 0, fadeOut: 1.5 })
    expect(v.clips[0]).toMatchObject({ id: 'k', in: 1, out: 4, motion: 'none', transition: { kind: 'none' } })
    expect('music' in v).toBe(false)
  })
})
