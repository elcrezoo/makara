import { X } from 'lucide-react'
import { useAd, type Place } from '../ads'
import { setPrefs } from '../prefs'

/** Reklam yalnızca burada ve bekleme anlarında durur; düzenleme ekranına girmez, ses çalmaz, bekletmez. */
export function Sponsor({ place }: { place: Place }) {
  const ad = useAd(place)
  if (!ad) return null
  return (
    <aside className="sponsor" aria-label="Reklam">
      {ad.image && <img src={ad.image} alt="" onError={(e) => e.currentTarget.remove()} />}
      <div><b>{ad.baslik}</b><p>{ad.metin}</p></div>
      <a className="btn" href={ad.baglanti} target="_blank" rel="noreferrer sponsored">{ad.dugme}</a>
      <small>Reklam</small>
      <button className="sponsor-close" onClick={() => setPrefs({ adsClosed: Date.now() })} aria-label="Reklamı kapat" title="Bir hafta gösterme"><X /></button>
    </aside>
  )
}
