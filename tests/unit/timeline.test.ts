import { describe, expect, it } from 'vitest'
import { healOffset } from '../../src/engine/heal'
import { bakeGrade, curveTable, parseCube } from '../../src/engine/grade'
import { follow, patch, thinKeys, type Gray } from '../../src/engine/track'
import { toLines } from '../../src/ai'
import { findBeats } from '../../src/engine/listen'
import { addKey, removeKey, setKeyed, splitKeys, valueAt } from '../../src/keys'
import { newAudio, newClip, newGrade, newOverlay, newVideo, upgradeDoc, type Doc } from '../../src/model'
import {
  DUCK_RATE, clipAt, clipLength, clipsAt, cutSilence, duckCurve, fitToBeats, formatTime, gainAt, moveClip, overlayEnd, parseSubtitles, place, sounds, sourceTime, splitAt, splitItem, trimClip, trimItem, videoLength,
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

describe('ritim', () => {
  it('düzenli vuruşları bulur', () => {
    const e = new Float32Array(1200)
    for (let t = 0.3; t < 12; t += 0.5) for (let i = 0; i < 8; i++) e[Math.round(t * 100) + i] = 1 - i / 8
    const beats = findBeats(e, 100)
    expect(beats.length).toBeGreaterThan(20)
    for (const b of beats.slice(0, 20)) expect(Math.abs(((b - 0.3 + 0.25) % 0.5) - 0.25)).toBeLessThan(0.03)
  })
  it('klipleri vuruşta bitirir', () => {
    const out = place(fitToBeats([a, b], [0, 3, 6, 9, 12]))
    expect(out.map((p) => p.end)).toEqual([9, 12])
  })
})

describe('anahtar kareler', () => {
  const o = () => ({ ...newOverlay('x', 'image', 4, 2), id: 'o' })
  it('ara değeri hesaplar, uçlarda sabit kalır', () => {
    const x = o()
    addKey(x, 1)
    setKeyed(x, 3, { x: 0.9 })
    x.keys[0].ease = 'linear'
    expect(valueAt(x, 0).x).toBe(0.5)
    expect(valueAt(x, 2).x).toBeCloseTo(0.7)
    expect(valueAt(x, 4).x).toBe(0.9)
  })
  it('bölünce hareket kesilmez', () => {
    const x = o()
    x.keys = [{ t: 0, ease: 'linear', v: { x: 0 } }, { t: 4, ease: 'linear', v: { x: 1 } }]
    const [p, q] = splitItem(x, 3)!
    splitKeys(p, q, 1)
    expect(valueAt(p, 1).x).toBeCloseTo(0.25)
    expect(valueAt(q, 0).x).toBeCloseTo(0.25)
    expect(valueAt(q, 3).x).toBeCloseTo(1)
  })
  it('son kare silinince görünüm sabit kalır', () => {
    const x = o()
    addKey(x, 1)
    setKeyed(x, 1, { scale: 2 })
    removeKey(x, 1)
    expect([x.keys.length, x.scale]).toEqual([0, 2])
  })
})

describe('altyazı satırları', () => {
  const w = (text: string, start: number) => ({ text, start, end: start + 0.3 })
  it('cümle sonunda ve duraklamada böler, üst üste bindirmez', () => {
    const lines = toLines([w('Merhaba', 0), w('dünya.', 0.4), w('Bugün', 0.8), w('hava', 1.1), w('çok', 3), w('güzel', 3.3)], 4)
    expect(lines.map((l) => l.text)).toEqual(['Merhaba dünya.', 'Bugün hava', 'çok güzel'])
    expect(lines[1].words[1].t).toBeCloseTo(0.3)
    for (let i = 1; i < lines.length; i++) expect(lines[i - 1].end).toBeLessThanOrEqual(lines[i].start)
  })
})

describe('sessizlik ve kısılma', () => {
  const RATE = 50
  const wave = (loud: [number, number][], n: number) => Float32Array.from({ length: n * RATE }, (_, i) => (loud.some(([s, e]) => i / RATE >= s && i / RATE < e) ? 0.5 : 0.002))
  it('uzun sessizlikleri atar, kısa duraklamaları bırakır', () => {
    const c = { ...newClip('a', 'video', 10), id: 'a', transition: { kind: 'dissolve', duration: 0.5 } }
    const parts = cutSilence(c, wave([[1, 3], [3.3, 4], [7, 9]], 10), RATE)!
    expect(parts.map((p) => [p.in, p.out].map((v) => Math.round(v * 100) / 100))).toEqual([[0.88, 4.12], [6.88, 9.12]])
    expect(parts.map((p) => p.transition.kind)).toEqual(['dissolve', 'none'])
    expect(parts[0].id).toBe('a')
  })
  it('atılacak sessizlik yoksa klibe dokunmaz', () => {
    const c = newClip('a', 'video', 4)
    expect(cutSilence(c, wave([[0, 4]], 4), RATE)).toBeNull()
    expect(cutSilence(c, new Float32Array(200), RATE)).toBeNull()
  })
  it('müzik, konuşma sürerken kısılır ve sonra yumuşakça açılır', () => {
    const v = { ...newVideo('16:9'), clips: [newClip('ses', 'video', 10)], audio: [{ ...newAudio('muzik', 0, 10), duck: 0.8 }] }
    const curve = duckCurve(sounds(v), (id) => (id === 'ses' ? wave([[3, 4], [4.5, 5]], 10) : wave([[0, 10]], 10)), RATE, 10)
    const at = (t: number) => curve[Math.round(t * DUCK_RATE)]
    expect([at(1), at(3.5), at(4.3), at(8)]).toEqual([0, 1, 1, 0])
    expect(at(5.15)).toBeGreaterThan(0)
    expect(at(5.15)).toBeLessThan(1)
  })
})

describe('renk, rötuş ve takip', () => {
  const at = (c: Float32Array, r: number, g: number, b: number) => [...c.slice((b * 33 * 33 + g * 33 + r) * 4, (b * 33 * 33 + g * 33 + r) * 4 + 3)]
  it('ayar yapılmamış renk küpü rengi değiştirmez', () => {
    at(bakeGrade(newGrade()), 8, 16, 30).forEach((v, i) => expect(v).toBeCloseTo([8, 16, 30][i] / 32, 3))
  })
  it('yalnız seçilen rengi soldurur', () => {
    const g = newGrade()
    g.hsl.red = [0, -100, 0]
    const red = at(bakeGrade(g), 32, 0, 0)
    expect(red[0] - red[1]).toBeLessThan(0.02)
    expect(at(bakeGrade(g), 0, 0, 32)[2]).toBeCloseTo(1, 2)
  })
  it('eğri noktalardan geçer ve taşmaz', () => {
    const t = curveTable([[0, 0], [0.5, 0.9], [1, 1]])
    expect(t[128]).toBeCloseTo(0.9, 1)
    expect(Math.max(...t)).toBeLessThanOrEqual(1)
    for (let i = 1; i < 256; i++) expect(t[i]).toBeGreaterThanOrEqual(t[i - 1] - 1e-6)
  })
  it('.cube dosyasını okur ve uygular', () => {
    const rows = [0, 1].flatMap((b) => [0, 1].flatMap((g) => [0, 1].map((r) => `${1 - r} ${1 - g} ${1 - b}`)))
    const lut = parseCube(`TITLE "ters"\nLUT_3D_SIZE 2\n${rows.join('\n')}`, 'ters.cube')
    expect(lut).toMatchObject({ name: 'ters', size: 2 })
    at(bakeGrade({ ...newGrade(), lut }), 32, 0, 16).forEach((v, i) => expect(v).toBeCloseTo([0, 1, 0.5][i], 2))
    expect(() => parseCube('merhaba', 'x.cube')).toThrow()
  })
  it('lekenin yerine aynı desenin devamını bulur', () => {
    const W = 90
    const data = new Uint8ClampedArray(W * W * 4)
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) data.fill(x < 45 ? 60 : 200, (y * W + x) * 4, (y * W + x) * 4 + 3)
    const inside = new Uint8Array(W * W)
    for (let y = 40; y < 50; y++) for (let x = 40; x < 50; x++) inside[y * W + x] = 1
    const [dx, dy] = healOffset({ data, width: W, height: W }, inside)!
    expect(Math.abs(dx)).toBeLessThanOrEqual(1)
    expect(Math.abs(dy)).toBeGreaterThan(10)
  })
  it('kayan deseni izler, düz giden harekette iki kare bırakır', () => {
    const scene = (ox: number): Gray => ({ width: 80, height: 80, data: Float32Array.from({ length: 6400 }, (_, i) => { const x = (i % 80) - ox; const y = Math.floor(i / 80) - 40; return Math.hypot(x, y) < 9 ? 120 + 100 * Math.sin(x) * Math.cos(y * 0.7) : 40 }) })
    const want = patch(scene(20), 20, 40, 10)
    expect(follow(scene(31), want, 10, 20, 40, 16)).toMatchObject({ x: 31, y: 40 })
    const keys = Array.from({ length: 20 }, (_, i) => ({ t: i / 10, ease: 'linear' as const, v: { x: i / 20, y: 0.5 } }))
    expect(thinKeys(keys)).toHaveLength(2)
  })
})
