import { useEffect, useState } from 'react'
import { usePrefs } from './prefs'

/**
 * Reklam kartları depodaki `reklam/reklamlar.json` dosyasından gelir. Görseller de aynı klasörden okunur;
 * başka hiçbir sunucuya istek gitmez, kullanıcı izlenmez. Liste boşsa veya internet yoksa hiçbir şey görünmez.
 */
const BASE = 'https://raw.githubusercontent.com/elcrezoo/makara/main/reklam/'
export type Place = 'ana' | 'kayit'
export type Ad = { id: string; yer: Place[]; baslik: string; metin: string; dugme: string; baglanti: string; gorsel?: string; baslangic?: string; bitis?: string }
/** Kapatılan reklamlar bir hafta görünmez. */
const REST = 7 * 86400_000

const isAd = (a: Ad) => [a?.id, a?.baslik, a?.metin, a?.dugme].every((x) => typeof x === 'string' && x) && Array.isArray(a.yer) && /^https:\/\//.test(a.baglanti)
const image = (name?: string) => (name && /^[\w-]+\.(png|jpg|webp)$/.test(name) ? BASE + name : undefined)

/** Tarihi gelen ve o yere uygun reklamlar. */
export const running = (list: Ad[], place: Place, now: number) => list.filter((a) =>
  isAd(a) && a.yer.includes(place) && !(a.baslangic && now < Date.parse(a.baslangic)) && !(a.bitis && now > Date.parse(a.bitis) + 86400_000))

let ask: Promise<Ad[]> | null = null
const load = () => (ask ??= fetch(`${BASE}reklamlar.json`, { signal: AbortSignal.timeout(6000), credentials: 'omit', referrerPolicy: 'no-referrer' })
  .then((r) => (r.ok ? r.json() : [])).then((l) => (Array.isArray(l) ? l : []), () => []))

export function useAd(place: Place): (Ad & { image?: string }) | null {
  const closed = usePrefs((s) => s.adsClosed)
  const [ad, setAd] = useState<Ad | null>(null)
  useEffect(() => {
    let live = true
    void load().then((l) => {
      const list = running(l, place, Date.now())
      if (live && list.length) setAd(list[Math.floor(Math.random() * list.length)])
    })
    return () => { live = false }
  }, [place])
  return ad && Date.now() - closed > REST ? { ...ad, image: image(ad.gorsel) } : null
}
