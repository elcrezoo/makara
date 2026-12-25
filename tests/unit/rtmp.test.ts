import { describe, expect, it } from 'vitest'
import { chunks, decodeAmf, encodeAmf, parseServer, Reader } from '../../electron/rtmp'

describe('yayın protokolü', () => {
  it('komutları yazar ve geri okur', () => {
    const v = ['connect', 1, { app: 'live2', ok: true, bos: null, ic: { ad: 'çığ' } }, null]
    expect(decodeAmf(encodeAmf(...v))).toEqual(v)
  })
  it('büyük iletiyi parçalara böler, parça parça gelse de birleştirir', () => {
    const body = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 251))
    // 4,66 saati geçen yayında zaman uzatılmış alana yazılır.
    for (const ms of [0, 5000, 0xffffff, 0x1234567]) {
      const wire = chunks(6, 9, 1, ms, body, 128)
      const r = new Reader()
      const got = [...wire].flatMap((x) => r.push(Buffer.from([x])))
      expect(got).toHaveLength(1)
      expect(got[0].type).toBe(9)
      expect(got[0].body.equals(body)).toBe(true)
    }
  })
  it('sunucu adresini çözer', () => {
    expect(parseServer('rtmps://a.rtmps.youtube.com/live2')).toMatchObject({ secure: true, port: 443, app: 'live2' })
    expect(parseServer(' rtmp://1.2.3.4:1936/app/ ')).toMatchObject({ secure: false, host: '1.2.3.4', port: 1936, app: 'app', tcUrl: 'rtmp://1.2.3.4:1936/app' })
    for (const bad of ['https://kick.com', 'rtmp://sunucu', 'merhaba', '']) expect(() => parseServer(bad)).toThrow()
  })
})
