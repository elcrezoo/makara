import { RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import type { UpdateState } from '../../electron/bridge'
import { setTheme, theme, type Theme } from '../theme'
import { Choice } from './controls'
import { Logo } from './Logo'

const useUpdate = create<{ update: UpdateState | null }>(() => ({ update: null }))
window.desktop?.onUpdate((update) => useUpdate.setState({ update }))

/** Yeni sürüm indiğinde üst çubukta görünür. */
export function UpdateButton() {
  const u = useUpdate((s) => s.update)
  if (u?.state !== 'ready') return null
  return <button className="btn update" onClick={() => void window.desktop!.installUpdate()}><RefreshCw />{u.version} sürümüne geç</button>
}

const KEYS = [
  ['Boşluk', 'Oynat, duraklat'], ['S', 'Böl'], ['K', 'Anahtar kare ekle, kaldır'], ['Delete', 'Seçileni sil'], ['Ctrl+D', 'Çoğalt'], ['Sol, sağ ok', 'Bir kare geri, ileri'],
  ['Shift ile ok', 'Bir saniye geri, ileri'], ['Home, End', 'Başa, sona git'], ['Ctrl+Z', 'Geri al'], ['Ctrl+Shift+Z', 'Yinele'], ['Ctrl+S', 'Kaydet'],
]
const STATUS: Record<UpdateState['state'], string> = {
  checking: 'Denetleniyor', none: 'En güncel sürümü kullanıyorsun.', downloading: 'Yeni sürüm indiriliyor', ready: 'Yeni sürüm hazır.', error: 'Güncelleme denetlenemedi. İnternet bağlantını denetle.',
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [look, setLook] = useState<Theme>(theme())
  const [info, setInfo] = useState<{ version: string; store: boolean } | null>(null)
  const u = useUpdate((s) => s.update)
  useEffect(() => {
    ref.current?.showModal()
    void window.desktop?.appInfo().then(setInfo)
  }, [])
  return (
    <dialog ref={ref} className="settings" onClose={onClose}>
      <div className="about"><Logo size={56} /><div><h2>Makara</h2><p>{info ? `Sürüm ${info.version}` : 'Video ve fotoğraf düzenleyici'}</p></div></div>
      <Choice label="Görünüm" value={look} onChange={(t) => { setLook(t); setTheme(t) }} options={[{ value: 'light', label: 'Işık masası' }, { value: 'dark', label: 'Karanlık oda' }, { value: 'system', label: 'Sisteme uy' }]} />
      {info && !info.store && (
        <div className="row update-row">
          <p>{u ? `${STATUS[u.state]}${u.state === 'downloading' && u.progress ? ` (%${Math.floor(u.progress)})` : ''}` : 'Güncellemeler kendiliğinden iner.'}</p>
          {u?.state === 'ready' ? <button className="btn primary" onClick={() => void window.desktop!.installUpdate()}>Yeniden başlat</button>
            : <button className="btn" disabled={u?.state === 'checking' || u?.state === 'downloading'} onClick={() => void window.desktop!.checkUpdate()}>Güncellemeyi denetle</button>}
        </div>
      )}
      <div>
        <h3>Kısayollar</h3>
        <dl className="shortcuts">{KEYS.map(([k, d]) => <div key={k}><dt>{k}</dt><dd>{d}</dd></div>)}</dl>
      </div>
      <p className="hint">Dosyaların bu cihazda işlenir ve hiçbir yere yüklenmez. <a href="https://github.com/elcrezoo/makara" target="_blank" rel="noreferrer">Kaynak kod</a></p>
      <div className="row end"><button className="btn primary" onClick={() => ref.current?.close()}>Tamam</button></div>
    </dialog>
  )
}
