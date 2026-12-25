import { Captions, Download, HardDrive, Info, Keyboard, RefreshCw, SlidersHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import type { UpdateState } from '../../electron/bridge'
import { LANGUAGES, SPEECH_MODELS } from '../ai'
import { resetPrefs, setPrefs, usePrefs } from '../prefs'
import { notify } from '../notices'
import { setTheme, theme, type Theme } from '../theme'
import { Choice, Slider } from './controls'
import { Logo } from './Logo'

const useUpdate = create<{ update: UpdateState | null }>(() => ({ update: null }))
window.desktop?.onUpdate((update) => {
  if (update.state === 'ready' && useUpdate.getState().update?.state !== 'ready') notify(`Makara ${update.version} hazır`, 'Yeni sürüm indi. Uygulamayı kapatınca kurulur, istersen yukarıdaki düğmeyle hemen geçebilirsin.')
  // Hazır sürüm varken yapılan sessiz denetim, üstteki düğmeyi kaldırmasın.
  const ready = useUpdate.getState().update
  if (ready?.state === 'ready' && (update.state === 'checking' || update.state === 'error' || update.state === 'none')) return
  useUpdate.setState({ update })
})

/** Yeni sürüm indiğinde üst çubukta görünür. */
export function UpdateButton() {
  const u = useUpdate((s) => s.update)
  if (u?.state !== 'ready') return null
  return <button className="btn update" onClick={() => void window.desktop!.installUpdate()}><RefreshCw />{u.version} sürümüne geç</button>
}

const KEYS = [
  ['Boşluk', 'Oynat, duraklat'], ['S', 'Böl'], ['K', 'Anahtar kare ekle, kaldır'], ['Delete', 'Seçileni sil'], ['Ctrl+D', 'Çoğalt'], ['Ctrl+Shift+C', 'Stili kopyala'], ['Ctrl+Shift+V', 'Stili yapıştır'], ['Sol, sağ ok', 'Bir kare geri, ileri'],
  ['Shift ile ok', 'Bir saniye geri, ileri'], ['Home, End', 'Başa, sona git'], ['Ctrl+Z', 'Geri al'], ['Ctrl+Shift+Z', 'Yinele'], ['Ctrl+S', 'Kaydet'],
]
const STATUS: Record<UpdateState['state'], string> = {
  checking: 'Denetleniyor', none: 'En güncel sürümü kullanıyorsun.', downloading: 'Yeni sürüm indiriliyor', ready: 'Yeni sürüm hazır.', error: 'Güncelleme denetlenemedi. İnternet bağlantını denetle.',
}

const PAGES = [['genel', 'Genel', SlidersHorizontal], ['kayit', 'Kayıt', Download], ['altyazi', 'Altyazı', Captions], ['depo', 'Depolama', HardDrive], ['kisayol', 'Kısayollar', Keyboard], ['hakkinda', 'Hakkında', Info]] as const
type Page = (typeof PAGES)[number][0]

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [page, setPage] = useState<Page>('genel')
  useEffect(() => ref.current?.showModal(), [])
  const title = PAGES.find(([id]) => id === page)![1]
  return (
    <dialog ref={ref} className="settings" onClose={onClose}>
      <nav role="tablist" aria-label="Ayar bölümleri" aria-orientation="vertical">
        {PAGES.map(([id, label, Icon]) => <button key={id} role="tab" aria-selected={id === page} onClick={() => setPage(id)}><Icon />{label}</button>)}
      </nav>
      <div className="settings-page" role="tabpanel" aria-label={title}>
        <h2>{title}</h2>
        {page === 'genel' && <General />}
        {page === 'kayit' && <Saving />}
        {page === 'altyazi' && <Speech />}
        {page === 'depo' && <Storage />}
        {page === 'kisayol' && <dl className="shortcuts">{KEYS.map(([k, d]) => <div key={k}><dt>{k}</dt><dd>{d}</dd></div>)}</dl>}
        {page === 'hakkinda' && <About />}
      </div>
      <div className="row end"><button className="btn primary" onClick={() => ref.current?.close()}>Tamam</button></div>
    </dialog>
  )
}

function General() {
  const [look, setLook] = useState<Theme>(theme())
  const p = usePrefs()
  return (
    <>
      <Choice label="Görünüm" value={look} onChange={(t) => { setLook(t); setTheme(t) }} options={[{ value: 'dark', label: 'Koyu' }, { value: 'light', label: 'Açık' }, { value: 'system', label: 'Sisteme uy' }]} />
      <Slider label="Eklenen fotoğrafın süresi" value={p.photoSeconds} min={1} max={10} step={0.5} reset={4} format={(v) => `${v.toLocaleString('tr')} sn`} onChange={(photoSeconds) => setPrefs({ photoSeconds })} />
      {window.desktop && (
        <label className="setting">
          <div><b>Windows bildirimleri</b><p>Yeni sürüm, duyuru ve arka planda biten kayıtlar haber verilir.</p></div>
          <input type="checkbox" className="switch" role="switch" checked={p.notify} onChange={(e) => setPrefs({ notify: e.target.checked })} />
        </label>
      )}
      <button className="btn" onClick={() => { resetPrefs(); setTheme('dark'); setLook('dark') }}>Ayarları başlangıca döndür</button>
    </>
  )
}

function Saving() {
  const p = usePrefs()
  return (
    <>
      <p className="hint">Kaydet penceresi bu seçeneklerle açılır.</p>
      <Choice label="Video çözünürlüğü" value={p.short} onChange={(short) => setPrefs({ short })} options={[{ value: 720, label: '720p' }, { value: 1080, label: '1080p' }, { value: 1440, label: '2K' }, { value: 2160, label: '4K' }]} />
      <Choice label="Saniyedeki kare" value={p.fps} onChange={(fps) => setPrefs({ fps })} options={[24, 30, 60].map((v) => ({ value: v, label: v }))} />
      <Choice label="Video kalitesi" value={p.level} onChange={(level) => setPrefs({ level })} options={[{ value: 0.5, label: 'Küçük dosya' }, { value: 1, label: 'Normal' }, { value: 2, label: 'En yüksek' }]} />
      <Choice label="Fotoğraf biçimi" value={p.format} onChange={(format) => setPrefs({ format })} options={[{ value: 'jpeg', label: 'JPG' }, { value: 'png', label: 'PNG' }, { value: 'webp', label: 'WebP' }]} />
      {window.desktop && (
        <div className="setting">
          <div><b>Kayıt klasörü</b><p>{p.folder || 'Her kayıtta sorulur.'}</p></div>
          {p.folder && <button className="btn" onClick={() => setPrefs({ folder: '' })}>Her kayıtta sor</button>}
          <button className="btn" onClick={() => void window.desktop!.chooseFolder().then((folder) => folder && setPrefs({ folder }))}>Klasör seç</button>
        </div>
      )}
    </>
  )
}

function Speech() {
  const p = usePrefs()
  return (
    <>
      <p className="hint">Otomatik altyazı penceresi bu seçeneklerle açılır.</p>
      <label className="field"><span>Konuşulan dil</span>
        <select value={p.language} onChange={(e) => setPrefs({ language: e.target.value })}>{LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
      </label>
      <Choice label="Model" value={p.model} onChange={(model) => setPrefs({ model })} options={SPEECH_MODELS.map((m) => ({ value: m.id, label: `${m.name}, ${m.size}` }))} />
    </>
  )
}

const MODELS = 'transformers-cache'
async function modelSize(): Promise<number> {
  if (!(await caches.has(MODELS))) return 0
  const c = await caches.open(MODELS)
  const sizes = await Promise.all((await c.keys()).map(async (k) => Number((await c.match(k))?.headers.get('content-length')) || 0))
  return sizes.reduce((a, b) => a + b, 0)
}
function Storage() {
  const [models, setModels] = useState<number | null>(null)
  const measure = () => void modelSize().then(setModels, () => setModels(0))
  useEffect(measure, [])
  return (
    <>
      {window.desktop && (
        <div className="setting">
          <div><b>Projeler</b><p>Belgeler klasöründeki Makara klasöründe durur.</p></div>
          <button className="btn" onClick={() => void window.desktop!.openProjects()}>Klasörü aç</button>
        </div>
      )}
      <div className="setting">
        <div><b>Yapay zekâ modelleri</b><p>{models === null ? 'Hesaplanıyor' : models ? `${Math.round(models / 1e6)} MB. Silersen bir sonraki kullanımda yeniden iner.` : 'Altyazı veya arka plan silmeyi ilk kullandığında iner.'}</p></div>
        <button className="btn" disabled={!models} onClick={() => void caches.delete(MODELS).then(measure)}>Modelleri sil</button>
      </div>
    </>
  )
}

const REPO = 'https://github.com/elcrezoo/makara'
function About() {
  const [info, setInfo] = useState<{ version: string; store: boolean } | null>(null)
  const u = useUpdate((s) => s.update)
  useEffect(() => void window.desktop?.appInfo().then(setInfo), [])
  return (
    <>
      <div className="about"><Logo size={56} /><div><b>Makara</b><p>{info ? `Sürüm ${info.version}` : 'Video ve fotoğraf düzenleyici'}</p><p>Geliştirici: <a href="https://github.com/elcrezoo" target="_blank" rel="noreferrer">elcrezoo</a></p></div></div>
      {info && !info.store && (
        <div className="setting">
          <div><b>Güncelleme</b><p>{u ? `${STATUS[u.state]}${u.state === 'downloading' && u.progress ? ` (%${Math.floor(u.progress)})` : ''}` : 'Yeni sürümler kendiliğinden iner, uygulama kapanınca kurulur.'}</p></div>
          {u?.state === 'ready' ? <button className="btn primary" onClick={() => void window.desktop!.installUpdate()}>Yeniden başlat</button>
            : <button className="btn" disabled={u?.state === 'checking' || u?.state === 'downloading'} onClick={() => void window.desktop!.checkUpdate()}>Güncellemeyi denetle</button>}
        </div>
      )}
      <p className="hint">Dosyaların bu cihazda işlenir ve hiçbir yere yüklenmez.</p>
      <p className="links"><a href={REPO} target="_blank" rel="noreferrer">Kaynak kod</a><a href={`${REPO}/blob/main/GIZLILIK.md`} target="_blank" rel="noreferrer">Gizlilik</a><a href={`${REPO}/issues`} target="_blank" rel="noreferrer">Sorun bildir</a></p>
    </>
  )
}
