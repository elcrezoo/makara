import { AppWindow, ArrowDown, BellRing, Columns2, Globe, Maximize, MessageSquare, Repeat, Scissors,  ArrowUp, Camera, Circle, Clapperboard, Copy, Eye, EyeOff, FolderOpen, ImagePlus, Lock, LockOpen, Mic, MicOff, Monitor, PaintBucket, Pause, Play, Plus, Radio, RotateCcw, Square, Trash2, Type, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CaptureItem } from '../../electron/bridge'
import { FILTERS } from '../engine/looks'
import { SOUNDS } from '../engine/sounds'
import { textBounds } from '../engine/text'
import { applyStyle, TEXT_STYLES } from '../engine/textStyles'
import { CHAT_CSS, CHAT_PAGE } from '../live/chat'
import { HOTKEYS, keepStudio, pauseRecording, setStudioMode, takeScene, startLive, startRecording, stopLive, stopRecording, studioEngine } from '../live/engine'
import { problemOf } from '../live/captures'
import { addSource, editScene, editSource, editStudio, isLive, LIVE_TRANSITIONS, newSource, outputSize, QUALITY, READY, SIZES, sceneOf, textSource, useStudio, type Source } from '../live/state'
import { clamp, uid } from '../model'
import { setPrefs, usePrefs } from '../prefs'
import { importPaths, useStore } from '../store'
import { openRecording } from '../live/open'
import { ChatPanel, SITES, TestAlert } from './ChatPanel'
import { Choice, Select, Slider, Swatches } from './controls'
import { drag, useSize } from './hooks'

const ICON = { screen: Monitor, window: AppWindow, camera: Camera, image: ImagePlus, color: PaintBucket, text: Type, web: Globe, chat: MessageSquare, alert: BellRing }
const clock = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map((n) => String(n).padStart(2, '0')).join(':')
const fail = (error: string) => useStore.setState({ error })

/** Kayıt ve yayın ekranı: solda sahneler ve kaynaklar, ortada çıkacak görüntü, sağda ayarlar, altta sesler ve düğmeler. */
export function Studio({ view }: { view: 'record' | 'live' }) {
  const [tab, setTab] = useState<'main' | 'chat'>('main')
  const name = view === 'record' ? 'Kayıt' : 'Canlı yayın'
  return (
    <>
      <Left />
      <Stage />
      <aside className="inspector" aria-label={view === 'record' ? 'Kayıt ayarları' : 'Yayın ayarları'}>
        <nav role="tablist" aria-label="Sağ panel" className="studio-tabs">
          <button role="tab" aria-selected={tab === 'main'} onClick={() => setTab('main')}>{name}</button>
          <button role="tab" aria-selected={tab === 'chat'} onClick={() => setTab('chat')}>Sohbet</button>
        </nav>
        {tab === 'chat' ? <ChatPanel /> : <div className="panel">{view === 'record' ? <RecordPanel /> : <LivePanel />}</div>}
      </aside>
      <Bottom />
    </>
  )
}

// --- Sahneler ve kaynaklar -------------------------------------------------------------

function Left() {
  const { doc, selected, problems } = useStudio()
  const [picker, setPicker] = useState<'screen' | 'window' | 'camera' | null>(null)
  const [web, setWeb] = useState<'web' | 'chat' | 'alert' | null>(null)
  const [ready, setReady] = useState(false)
  const [naming, setNaming] = useState<string | null>(null)
  const scene = sceneOf(doc)
  const chosen = scene.sources.find((s) => s.id === selected)
  const addScene = (name: string, sources: Source[]) => {
    const id = uid()
    editStudio((d) => { d.scenes.push({ id, name, sources }); d.current = id })
    useStudio.setState({ selected: null })
    setReady(false)
  }
  const move = (i: number, by: number) => editScene((s) => { const [x] = s.sources.splice(i, 1); s.sources.splice(i + by, 0, x) })
  const image = async (f: File | undefined) => {
    const path = f && window.desktop!.pathOf(f)
    if (path) addSource(newSource('image', f.name.replace(/\.\w+$/, ''), path, { w: 0.4 }))
  }
  return (
    <aside className="studio-left panel" aria-label="Sahneler ve kaynaklar">
      <section>
        <div className="studio-head"><h3>Sahneler</h3><button className="btn icon" aria-pressed={ready} aria-label="Sahne ekle" title="Sahne ekle" onClick={() => setReady(!ready)}><Plus /></button></div>
        {ready && (
          <div className="ready">
            <button onClick={() => addScene(`Sahne ${doc.scenes.length + 1}`, [])}><b>Boş sahne</b></button>
            {READY.map((r) => <button key={r.name} onClick={() => addScene(r.name, r.make())}><b>{r.name}</b>{r.about}</button>)}
          </div>
        )}
        <ul className="studio-list" aria-label="Sahneler">
          {doc.scenes.map((s, i) => (
            <li key={s.id} data-on={s.id === scene.id}>
              {naming === s.id
                ? <input autoFocus aria-label="Sahne adı" defaultValue={s.name} onBlur={(e) => { const name = e.target.value.trim(); if (name) editStudio((d) => { d.scenes[i].name = name }); setNaming(null) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
                : <button className="name" aria-pressed={s.id === scene.id} title="Adını değiştirmek için çift tıkla" onDoubleClick={() => setNaming(s.id)} onClick={() => { editStudio((d) => { d.current = s.id }); useStudio.setState({ selected: null }) }}><Clapperboard /><span>{s.name}</span></button>}
              {s.id === scene.id && (
                <>
                  <button className="mini" aria-label={`${s.name} kopyala`} title="Kopyala" onClick={() => addScene(`${s.name} kopyası`, structuredClone(s.sources).map((x) => ({ ...x, id: uid() })))}><Copy /></button>
                  {doc.scenes.length > 1 && <button className="mini" aria-label={`${s.name} sil`} title="Sil" onClick={() => editStudio((d) => { d.scenes.splice(i, 1); d.current = d.scenes[Math.max(0, i - 1)].id })}><Trash2 /></button>}
                </>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>Kaynak ekle</h3>
        <div className="adders">
          <button onClick={() => setPicker('screen')}><Monitor />Ekran</button>
          <button onClick={() => setPicker('window')}><AppWindow />Pencere</button>
          <button onClick={() => setPicker('camera')}><Camera />Kamera</button>
          <label><ImagePlus />Resim<input type="file" accept="image/*" hidden onChange={(e) => { void image(e.target.files?.[0]); e.target.value = '' }} /></label>
          <button onClick={() => addSource(textSource('Yazın', 'golgeli'))}><Type />Yazı</button>
          <button onClick={() => { const s = newSource('color', 'Zemin', '#17302e'); editScene((x) => { x.sources.unshift(s) }); useStudio.setState({ selected: s.id }) }}><PaintBucket />Zemin</button>
          <button onClick={() => setWeb('chat')}><MessageSquare />Sohbet</button>
          <button onClick={() => setWeb('alert')}><BellRing />Bildirim</button>
          <button onClick={() => setWeb('web')}><Globe />Web sayfası</button>
        </div>
      </section>
      {scene.sources.length > 0 && (
        <section>
          <h3>Kaynaklar</h3>
          <ul className="studio-list" aria-label="Kaynaklar">
            {scene.sources.map((s, i) => ({ s, i })).reverse().map(({ s, i }) => {
              const Icon = ICON[s.kind]
              const bad = problemOf(problems, s)
              const name = s.text?.text.split('\n')[0] || s.name
              return (
                <li key={s.id} data-on={s.id === selected} data-hidden={!s.visible}>
                  <button className="name" aria-pressed={s.id === selected} onClick={() => useStudio.setState({ selected: s.id === selected ? null : s.id })}><Icon /><span>{name}</span></button>
                  {s.id === selected && i < scene.sources.length - 1 && <button className="mini" aria-label={`${name} öne al`} title="Öne al" onClick={() => move(i, 1)}><ArrowUp /></button>}
                  {s.id === selected && i > 0 && <button className="mini" aria-label={`${name} arkaya al`} title="Arkaya al" onClick={() => move(i, -1)}><ArrowDown /></button>}
                  <button className="mini" aria-label={s.locked ? `${name} kilidini aç` : `${name} kilitle`} title={s.locked ? 'Kilidi aç' : 'Kilitle'} onClick={() => editSource(s.id, (x) => { x.locked = !x.locked })}>{s.locked ? <Lock /> : <LockOpen />}</button>
                  <button className="mini" aria-label={s.visible ? `${name} gizle` : `${name} göster`} title={s.visible ? 'Gizle' : 'Göster'} onClick={() => editSource(s.id, (x) => { x.visible = !x.visible })}>{s.visible ? <Eye /> : <EyeOff />}</button>
                  {bad && <p className="bad">{bad} <button onClick={() => studioEngine()?.retry(s)}>Yeniden dene</button></p>}
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {chosen && <SourcePanel key={chosen.id} s={chosen} />}
      {web && <WebDialog kind={web} onClose={() => setWeb(null)} />}
      {picker && <Picker kind={picker} onClose={() => setPicker(null)} />}
    </aside>
  )
}

function SourcePanel({ s }: { s: Source }) {
  const upd = (fn: (x: Source) => void) => editSource(s.id, fn)
  const image = s.kind !== 'text' && s.kind !== 'color'
  const pic = image && s.kind !== 'chat' && s.kind !== 'alert'
  const place = (corner: [number, number] | null | 'fill') => upd((x) => {
    const { doc } = useStudio.getState()
    const [W, H] = outputSize(doc)
    const [w, h] = studioEngine()?.sizeOf(x) ?? [16, 9]
    const tall = (v: number) => (v * W * h) / w / H
    if (!corner || corner === 'fill') {
      x.w = Math[corner ? 'max' : 'min'](1, x.w / tall(x.w))
      x.rotation = 0
      x.x = x.y = 0.5
      return
    }
    const size = W > H ? 0.24 : 0.4
    x.w = size
    const gap = 0.025
    x.x = corner[0] ? 1 - size / 2 - gap : size / 2 + gap
    const half = tall(size) / 2
    const gapY = (gap * W) / H
    x.y = corner[1] ? 1 - half - gapY : half + gapY
  })
  return (
    <section className="stack" aria-label="Kaynak ayarları">
      <h3>{s.text ? 'Yazı' : s.name}</h3>
      {s.text && (
        <>
          <label className="field"><span>Metin</span><textarea rows={2} value={s.text.text} onChange={(e) => upd((x) => { x.text!.text = e.target.value })} /></label>
          <Select label="Hazır stil" value="" options={[{ id: '', name: 'Seç' }, ...TEXT_STYLES]} onChange={(id) => upd((x) => applyStyle(x.text!, id))} />
          <Slider label="Boyut" min={2} max={40} reset={9} value={Math.round(s.text.size * 100)} onChange={(v) => upd((x) => { x.text!.size = v / 100 })} />
          <Swatches label="Renk" value={s.text.color} onPick={(c) => upd((x) => { x.text!.color = c })} onDrag={(c) => upd((x) => { x.text!.color = c })} />
        </>
      )}
      {s.kind === 'color' && <Swatches label="Renk" value={s.ref} onPick={(c) => upd((x) => { x.ref = c })} onDrag={(c) => upd((x) => { x.ref = c })} />}
      {s.kind === 'web' && <PageForm s={s} />}
      {(s.kind === 'chat' || s.kind === 'alert') && <Swatches label={s.kind === 'alert' ? 'Kutu rengi' : 'Renksiz isimlerin rengi'} value={s.ref} onPick={(c) => upd((x) => { x.ref = c })} onDrag={(c) => upd((x) => { x.ref = c })} />}
      {s.kind === 'alert' && (
        <>
          <Select label="Ses" value={s.sound} options={[{ id: '', name: 'Sessiz' }, ...SOUNDS]} onChange={(v) => upd((x) => { x.sound = v })} />
          <TestAlert />
        </>
      )}
      {image && (
        <>
          <div className="row">
            <button className="btn" onClick={() => place(null)}>Sığdır</button>
            <button className="btn" onClick={() => place('fill')}>Doldur</button>
            <span className="corners" role="group" aria-label="Köşeye yerleştir">
              {([[0, 0, 'Sol üst'], [1, 0, 'Sağ üst'], [0, 1, 'Sol alt'], [1, 1, 'Sağ alt']] as const).map(([x, y, n]) => <button key={n} aria-label={n} title={n} onClick={() => place([x, y])} style={{ justifyContent: x ? 'end' : 'start', alignItems: y ? 'end' : 'start' }}><i /></button>)}
            </span>
          </div>
          <Slider label="Boyut" min={5} max={300} reset={100} value={Math.round(s.w * 100)} format={(v) => `%${v}`} onChange={(v) => upd((x) => { x.w = v / 100 })} />
          {pic && <>
          <Choice label="Biçim" value={s.shape} options={[{ value: 'none', label: 'Düz' }, { value: 'round', label: 'Yuvarlak köşe' }, { value: 'circle', label: 'Daire' }]} onChange={(v) => upd((x) => { x.shape = v })} />
          <Select label="Filtre" value={s.filter} options={FILTERS.map((f) => ({ id: f.id, name: f.name }))} onChange={(v) => upd((x) => { x.filter = v })} />
          <label className="check"><input type="checkbox" checked={s.mirror} onChange={(e) => upd((x) => { x.mirror = e.target.checked })} />Ayna görüntüsü</label>
          <label className="check"><input type="checkbox" checked={s.chroma.on} onChange={(e) => upd((x) => { x.chroma.on = e.target.checked })} />Yeşil perdeyi sil</label>
          {s.chroma.on && (
            <>
              <label className="field color"><span>Perde rengi</span><input type="color" value={s.chroma.color} onChange={(e) => upd((x) => { x.chroma.color = e.target.value })} /></label>
              <Slider label="Silme gücü" min={5} max={100} reset={35} value={Math.round(s.chroma.similarity * 100)} onChange={(v) => upd((x) => { x.chroma.similarity = v / 100 })} />
            </>
          )}
          <details>
            <summary>Kırpma</summary>
            {(['Soldan', 'Üstten', 'Sağdan', 'Alttan'] as const).map((n, i) => <Slider key={n} label={n} min={0} max={90} value={Math.round(s.crop[i] * 100)} format={(v) => `%${v}`} onChange={(v) => upd((x) => { x.crop[i] = Math.min(v / 100, 0.95 - x.crop[(i + 2) % 4]) })} />)}
          </details>
          <details>
            <summary>Renk ve dönüş</summary>
            <Slider label="Parlaklık" min={-100} max={100} value={s.light} onChange={(v) => upd((x) => { x.light = v })} />
            <Slider label="Kontrast" min={-100} max={100} value={s.contrast} onChange={(v) => upd((x) => { x.contrast = v })} />
            <Slider label="Doygunluk" min={-100} max={100} value={s.saturation} onChange={(v) => upd((x) => { x.saturation = v })} />
            <Slider label="Döndürme" min={-180} max={180} value={s.rotation} format={(v) => `${v}°`} onChange={(v) => upd((x) => { x.rotation = v })} />
          </details>
          </>}
        </>
      )}
      <Slider label="Saydamlık" min={0} max={100} value={Math.round((1 - s.opacity) * 100)} format={(v) => `%${v}`} onChange={(v) => upd((x) => { x.opacity = 1 - v / 100 })} />
      <button className="btn wide" onClick={() => { editScene((x) => { x.sources = x.sources.filter((v) => v.id !== s.id) }); useStudio.setState({ selected: null }) }}><Trash2 />Kaynağı sil</button>
    </section>
  )
}

function PageForm({ s }: { s: Source }) {
  const [v, setV] = useState({ url: s.ref, w: s.page.w, h: s.page.h, css: s.page.css })
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); editSource(s.id, (x) => { x.ref = v.url.trim(); x.page = { w: clamp(v.w || 800, 100, 1920), h: clamp(v.h || 600, 60, 1920), css: v.css } }) }}>
      <label className="field"><span>Adres</span><input type="text" spellCheck={false} value={v.url} onChange={(e) => setV({ ...v, url: e.target.value })} /></label>
      <div className="pair">
        <label className="field"><span>Genişlik</span><input type="number" min={100} max={1920} value={v.w} onChange={(e) => setV({ ...v, w: Number(e.target.value) })} /></label>
        <label className="field"><span>Yükseklik</span><input type="number" min={60} max={1920} value={v.h} onChange={(e) => setV({ ...v, h: Number(e.target.value) })} /></label>
      </div>
      <details><summary>Görünüş kodu (CSS)</summary><textarea rows={5} spellCheck={false} aria-label="CSS" value={v.css} onChange={(e) => setV({ ...v, css: e.target.value })} /></details>
      <button className="btn wide">Uygula</button>
    </form>
  )
}

/** Sohbet, bildirim ve web sayfası ekleme penceresi. */
function WebDialog({ kind, onClose }: { kind: 'web' | 'chat' | 'alert'; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const chat = useStudio((s) => s.doc.chat)
  const [site, setSite] = useState<(typeof SITES)[number]['value']>('youtube')
  const [url, setUrl] = useState('')
  useEffect(() => { ref.current?.showModal() }, [])
  const title = { web: 'Web sayfası ekle', chat: 'Sohbeti görüntüye ekle', alert: 'Ekrana gelen bildirimler' }[kind]
  const at = SITES.find((s) => s.value === site)!
  const page = CHAT_PAGE[site](chat[site])
  const link = /^https:\/\/\S+\.\S+|^http:\/\/(localhost|127\.0\.0\.1)\S*/.test(url.trim())
  const add = (s: Source) => { addSource(s); onClose() }
  const addLink = () => add(newSource('web', kind === 'alert' ? 'Bildirim sayfası' : 'Web sayfası', url.trim(), kind === 'alert' ? { w: 0.42, y: 0.25 } : { w: 0.5 }))
  const addChat = () => add(site === 'twitch'
    ? newSource('chat', 'Twitch sohbeti', '#5fd4f5', { w: 0.32, x: 0.18, y: 0.6 })
    : newSource('web', `${at.label} sohbeti`, page, { w: 0.24, x: 0.14, y: 0.6, page: { w: 420, h: 640, css: CHAT_CSS[site] } }))
  const box = <label className="field"><span>{kind === 'alert' ? 'Bildirim bağlantısı' : 'Adres'}</span><input type="text" autoFocus={kind === 'web'} spellCheck={false} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
  return (
    <dialog ref={ref} className="web-dialog" aria-label={title} onClose={onClose}>
      <h2>{title}</h2>
      {kind === 'chat' && (
        <>
          <Choice label="Platform" hideLabel value={site} options={SITES} onChange={setSite} />
          <label className="field"><span>{at.ask}</span><input type="text" spellCheck={false} placeholder={at.example} value={chat[site]} onChange={(e) => editStudio((d) => { d.chat[site] = e.target.value })} /></label>
          <p className="hint">Mesajlar saydam zeminle görüntünün üstünde akar, izleyicilerin de görür.</p>
          <div className="row end"><button className="btn" onClick={onClose}>Vazgeç</button><button className="btn primary" disabled={!page} onClick={addChat}>Sohbeti ekle</button></div>
        </>
      )}
      {kind === 'alert' && (
        <>
          <section className="option">
            <h3>Twitch için hazır bildirim</h3>
            <p className="hint">Abonelik, hediye, bit ve baskın olunca kutu kayarak gelir ve ses çalar.</p>
            <label className="field"><span>Twitch kanal adın</span><input type="text" spellCheck={false} placeholder="kanaladı" value={chat.twitch} onChange={(e) => editStudio((d) => { d.chat.twitch = e.target.value })} /></label>
            <button className="btn primary" onClick={() => add(newSource('alert', 'Bildirim', '#1fd1c2', { w: 0.42, y: 0.18 }))}>Hazır bildirimi ekle</button>
          </section>
          <section className="option">
            <h3>YouTube, Kick, takipçi ve bağış için</h3>
            <p className="hint">Bildirim hizmetinin (StreamElements, Streamlabs veya KickBot gibi) verdiği tarayıcı kaynağı bağlantısını yapıştır. Bu bağlantı gizlidir, kimseyle paylaşma.</p>
            {box}
            <button className="btn primary" disabled={!link} onClick={addLink}>Bağlantıyı ekle</button>
          </section>
          <div className="row end"><button className="btn" onClick={onClose}>Vazgeç</button></div>
        </>
      )}
      {kind === 'web' && (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (link) addLink() }}>
          {box}
          <p className="hint">Bağış hedefi, geri sayım veya puan tablosu gibi sayfalar saydam zeminle eklenir. Sesi bilgisayarından çıkar, bu yüzden Bilgisayar sesi açık olmalı.</p>
          <div className="row end"><button type="button" className="btn" onClick={onClose}>Vazgeç</button><button className="btn primary" disabled={!link}>Sayfayı ekle</button></div>
        </form>
      )}
    </dialog>
  )
}

function Picker({ kind, onClose }: { kind: 'screen' | 'window' | 'camera'; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [list, setList] = useState<(Pick<CaptureItem, 'id' | 'name' | 'thumb'>)[] | null>(null)
  useEffect(() => {
    ref.current?.showModal()
    const load = kind === 'camera'
      ? navigator.mediaDevices.enumerateDevices().then((d) => d.filter((x) => x.kind === 'videoinput').map((x, i) => ({ id: x.deviceId, name: x.label.replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/, '') || `Kamera ${i + 1}`, thumb: '' })))
      : window.desktop!.captureList().then((l) => l.filter((x) => x.kind === kind))
    void load.then(setList, () => setList([]))
  }, [kind])
  const title = { screen: 'Hangi ekran?', window: 'Hangi pencere?', camera: 'Hangi kamera?' }[kind]
  const none = { screen: 'Ekran bulunamadı.', window: 'Açık pencere yok. Küçültülmüş pencereler görünmez.', camera: 'Kamera bulunamadı. Takılı olduğuna bak.' }[kind]
  const add = (x: { id: string; name: string }) => {
    const camera = kind === 'camera'
    // Altta bir ekran varsa kamera sağ alt köşede açılır.
    const small = camera && sceneOf(useStudio.getState().doc).sources.some((s) => s.kind === 'screen' || s.kind === 'window')
    addSource(newSource(kind, x.name, x.id, small ? { w: 0.24, x: 0.855, y: 0.82, shape: 'round', mirror: true } : { mirror: camera }))
    onClose()
  }
  return (
    <dialog ref={ref} className="picker" aria-label={title} onClose={onClose}>
      <h2>{title}</h2>
      {!list ? <p className="hint">Aranıyor</p> : !list.length ? <p className="hint">{none}</p> : (
        <ul>{list.map((x) => <li key={x.id}><button onClick={() => add(x)}>{x.thumb ? <img src={x.thumb} alt="" /> : <span className="cam">{kind === 'camera' ? <Camera /> : <AppWindow />}</span>}<span>{x.name}</span></button></li>)}</ul>
      )}
      <div className="row end"><button className="btn" onClick={onClose}>Vazgeç</button></div>
    </dialog>
  )
}

// --- Önizleme ------------------------------------------------------------------------

function Stage() {
  const ref = useRef<HTMLElement>(null)
  const hold = useRef<HTMLDivElement>(null)
  const [w, h] = useSize(ref)
  const { doc, selected } = useStudio()
  const { studio } = doc
  const [W, H] = outputSize(doc)
  // Stüdyo modunda iki görüntü yan yana, dikey ve dar alanda alt alta durur.
  const side = studio && w / h > (W / H) * 0.9
  const [aw, ah] = [w - 32, h - (studio ? 104 : 32)]
  const k = Math.min((side ? (aw - 16) / 2 : aw) / W, (studio && !side ? (ah - 44) / 2 : ah) / H)
  const live = useRef<HTMLDivElement>(null)
  const onAir = useStudio((s) => isLive(s.live))
  const [fw, fh] = [Math.max(0, W * k), Math.max(0, H * k)]
  useEffect(() => {
    const e = studioEngine()!
    e.canvas.remove()
    e.preview.remove()
    hold.current?.prepend(studio ? e.preview : e.canvas)
    if (studio) live.current?.prepend(e.canvas)
  }, [studio])
  // Kaynakların boyutu açıldıkça belli olur.
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t) }, [])
  const scene = sceneOf(doc)
  const pen = studioEngine()?.canvas.getContext('2d')
  return (
    <main className="stage" ref={ref} onPointerDown={() => useStudio.setState({ selected: null })}>
      <div className="studio-views" data-side={side}>
      <figure>
      {studio && <figcaption>Hazırlık</figcaption>}
      <div className="frame" ref={hold} style={{ width: fw, height: fh }}>
        {scene.sources.map((s) => {
          if (!s.visible || s.locked || s.kind === 'color') return null
          const t = s.text
          const r = t && pen ? textBounds(pen, W, H, t) : null
          const [sw, sh] = r ? [r.w * fw, r.h * fh] : (() => { const [a, b] = studioEngine()?.sizeOf(s) ?? [16, 9]; return [s.w * fw, (s.w * fw * b) / a] })()
          const [cx, cy] = t ? [t.x, t.y] : [s.x, s.y]
          const on = s.id === selected
          const snap = (v: number, half: number) => [0.5, half, 1 - half].find((x) => Math.abs(v - x) < 0.012) ?? clamp(v, -0.5, 1.5)
          return (
            <div
              key={s.id} className="text-box" data-on={on} role="button" tabIndex={0} aria-label={`Kaynak: ${t?.text ?? s.name}`}
              style={{ left: cx * fw - sw / 2, top: cy * fh - sh / 2, width: sw, height: sh, rotate: t ? undefined : `${s.rotation}deg` }}
              onFocus={() => useStudio.setState({ selected: s.id })}
              onPointerDown={(e) => {
                e.stopPropagation()
                useStudio.setState({ selected: s.id })
                drag(e, (dx, dy) => editSource(s.id, (x) => Object.assign(x.text ?? x, { x: snap(cx + dx / fw, sw / fw / 2), y: snap(cy + dy / fh, sh / fh / 2) })))
              }}
            >
              {on && <span className="text-size" title="Boyutlandır" onPointerDown={(e) => {
                e.stopPropagation()
                const box = hold.current!.getBoundingClientRect()
                const [ox, oy] = [box.left + cx * fw, box.top + cy * fh]
                const { clientX, clientY } = e
                const from = Math.hypot(clientX - ox, clientY - oy)
                drag(e, (dx, dy) => {
                  const z = Math.hypot(clientX + dx - ox, clientY + dy - oy) / from
                  editSource(s.id, (x) => { if (x.text) x.text.size = clamp(t!.size * z, 0.015, 0.6); else x.w = clamp(s.w * z, 0.03, 4) })
                })
              }} />}
            </div>
          )
        })}
        {!scene.sources.length && <p className="studio-empty">Bu sahne boş. Soldan ekranını, bir pencereyi veya kameranı ekle.</p>}
      </div>
      </figure>
      {studio && <figure><figcaption className={onAir ? 'air' : undefined}>{onAir ? 'Yayında' : 'Çıkış'}</figcaption><div className="frame" ref={live} style={{ width: fw, height: fh }} /></figure>}
      </div>
      <StageBar show={() => void (studio ? live : hold).current?.requestFullscreen()} />
    </main>
  )
}

function StageBar({ show }: { show: () => void }) {
  const { doc, program } = useStudio()
  const same = doc.studio && JSON.stringify(program) === JSON.stringify(sceneOf(doc))
  return (
    <div className="stage-bar" onPointerDown={(e) => e.stopPropagation()}>
      <button className="btn" aria-pressed={doc.studio} title="Değişiklikleri önce sen gör, hazır olunca yayına al" onClick={() => setStudioMode(!doc.studio)}><Columns2 />Stüdyo modu</button>
      {doc.studio && (
        <>
          <button className="btn primary" disabled={same} onClick={() => takeScene()}><Repeat />Geçiş yap</button>
          <button className="btn" disabled={same} title="Geçiş olmadan hemen değiştir" onClick={() => takeScene(true)}><Scissors />Kes</button>
        </>
      )}
      <select aria-label="Sahne geçişi" value={doc.transition} onChange={(e) => editStudio((d) => { d.transition = e.target.value })}>{LIVE_TRANSITIONS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      {doc.transition !== 'cut' && <select aria-label="Geçiş süresi" value={doc.seconds} onChange={(e) => editStudio((d) => { d.seconds = Number(e.target.value) })}>{[0.2, 0.4, 0.7, 1, 1.5, 2].map((n) => <option key={n} value={n}>{n.toLocaleString('tr')} sn</option>)}</select>}
      <button className="btn icon" aria-label="Tam ekran izle" title="Tam ekran izle (Esc ile çık)" onClick={show}><Maximize /></button>
    </div>
  )
}

// --- Sağ paneller ----------------------------------------------------------------------

function Quality() {
  const { doc, recording, live } = useStudio()
  const locked = !!recording || isLive(live)
  return (
    <fieldset className="stack plain" disabled={locked}>
      <Select label="Hazır ayar" value="" options={[{ id: '', name: 'Seç' }, ...QUALITY]} onChange={(id) => editStudio((d) => { Object.assign(d, QUALITY.find((q) => q.id === id)?.set) })} />
      <Select label="Görüntü" value={doc.size} options={SIZES} onChange={(v) => editStudio((d) => { d.size = v })} />
      <Choice label="Kare hızı" value={doc.fps} options={[24, 30, 50, 60].map((n) => ({ value: n, label: String(n) }))} onChange={(v) => editStudio((d) => { d.fps = v })} />
      <Slider label="Görüntü hızı" min={1000} max={50000} step={500} reset={6000} value={doc.kbps} format={(v) => `${(v / 1000).toLocaleString('tr')} Mbps`} onChange={(v) => editStudio((d) => { d.kbps = v })} />
      <Select label="Ses kalitesi" value={String(doc.audioKbps)} options={[96, 128, 160, 192, 320].map((n) => ({ id: String(n), name: `${n} kbps` }))} onChange={(v) => editStudio((d) => { d.audioKbps = Number(v) })} />
      <Select label="Kodlayıcı" value={doc.encoder} options={[{ id: 'auto', name: 'Otomatik' }, { id: 'gpu', name: 'Ekran kartı' }, { id: 'cpu', name: 'İşlemci' }]} onChange={(v) => editStudio((d) => { d.encoder = v })} />
      {locked && <p className="hint">Kayıt veya yayın sürerken değişmez.</p>}
    </fieldset>
  )
}

function RecordPanel() {
  const { saved, recording } = useStudio()
  const folder = usePrefs((s) => s.folder)
  const pick = async () => { const f = await window.desktop!.chooseFolder(); if (f) setPrefs({ folder: f }) }
  return (
    <>
      {saved && !recording && (
        <div className="saved" role="status">
          <b>Kayıt hazır</b>
          <span>{saved.split(/[\\/]/).at(-1)}</span>
          <div className="row">
            <button className="btn primary" onClick={() => void openRecording(saved, importPaths)}><Clapperboard />Videoda düzenle</button>
            <button className="btn" onClick={() => void window.desktop!.reveal(saved)}><FolderOpen />Klasörde göster</button>
          </div>
        </div>
      )}
      <Quality />
      <div className="field"><span>Kayıt klasörü</span><button className="btn" title={folder} onClick={() => void pick()}><FolderOpen />{folder ? folder.split(/[\\/]/).filter(Boolean).slice(-2).join(', ') : 'Videolar, Makara'}</button></div>
      <Hotkeys />
      <p className="hint">Kayıt MP4 olarak parça parça yazılır. Bilgisayar aniden kapansa da o ana kadarki bölüm açılır.</p>
    </>
  )
}
function Hotkeys() {
  const on = useStudio((s) => s.doc.hotkeys)
  return (
    <div className="stack">
      <label className="check"><input type="checkbox" checked={on} onChange={(e) => { editStudio((d) => { d.hotkeys = e.target.checked }); keepStudio() }} />Oyundayken de çalışan kısayollar</label>
      {on && <dl className="keys">{[...HOTKEYS, ['Ctrl+Alt+1…9', 'Sahne seç'] as const].map(([k, n]) => <div key={k}><dt>{n}</dt><dd>{k}</dd></div>)}</dl>}
    </div>
  )
}

const WHERE: Record<string, { url: string; text: string }> = {
  youtube: { url: 'https://www.youtube.com/live_dashboard', text: 'YouTube Studio, Canlı yayın' },
  twitch: { url: 'https://dashboard.twitch.tv/settings/stream', text: 'Twitch, Yayın ayarları' },
  kick: { url: 'https://dashboard.kick.com/stream', text: 'Kick panelinde Yayın adresi ve anahtarı' },
}
const STATE = { connecting: 'Bağlanıyor', live: 'Yayında', retry: 'Yeniden bağlanıyor', error: 'Durdu', off: 'Bitti' }
/** Platformların kabul ettiği en yüksek görüntü hızı. */
const MAX: Record<string, number> = { twitch: 6000, kick: 8000 }

function LivePanel() {
  const { targets, live, doc } = useStudio()
  const [open, setOpen] = useState<string | null>(null)
  // Ayarı değişen platformun eski hatası silinir.
  const save = (id: string, change: Parameters<NonNullable<typeof window.desktop>['liveSave']>[1]) => window.desktop!.liveSave(id, change).then((t) => useStudio.setState((s) => {
    const { [id]: was, ...rest } = s.live
    return { targets: t, live: was?.state === 'error' ? rest : s.live }
  }), (e: Error) => fail(e.message))
  useEffect(() => { void window.desktop!.liveTargets().then((t) => useStudio.setState({ targets: t })) }, [])
  const on = targets.filter((t) => t.on && t.hasKey)
  const over = on.filter((t) => doc.kbps > (MAX[t.id] ?? Infinity))
  return (
    <>
      <ul className="targets" aria-label="Platformlar">
        {targets.map((t) => {
          const s = live[t.id]
          const show = open === t.id
          return (
            <li key={t.id}>
              <div className="target">
                <button className="name" aria-expanded={show} onClick={() => setOpen(show ? null : t.id)}>
                  <b>{t.name}</b>
                  <span data-state={s?.state}>{s ? `${STATE[s.state]}${s.state === 'live' && s.kbps ? `, ${(s.kbps / 1000).toLocaleString('tr', { maximumFractionDigits: 1 })} Mbps` : ''}` : t.hasKey ? 'Anahtar kayıtlı' : 'Anahtar gir'}</span>
                </button>
                <input type="checkbox" role="switch" className="switch" aria-label={`${t.name} yayını`} checked={t.on} disabled={isLive(live)} onChange={(e) => { void save(t.id, { on: e.target.checked }); if (e.target.checked && !t.hasKey) setOpen(t.id) }} />
              </div>
              {s?.message && s.state !== 'live' && <p className="bad">{s.message}</p>}
              {show && <TargetForm key={String(t.hasKey)} t={t} save={(c) => save(t.id, c)} />}
            </li>
          )
        })}
      </ul>
      {over.length > 0 && <p className="bad">{over.map((t) => t.name).join(' ve ')} en çok {MAX[over[0].id] / 1000} Mbps kabul eder. Görüntü hızını düşür.</p>}
      {on.length > 1 && <p className="hint">{on.length} platforma aynı anda yayın için internetinin yükleme hızı en az {Math.ceil((on.length * (doc.kbps + doc.audioKbps) * 1.3) / 1000)} Mbps olmalı.</p>}
      <Quality />
      <Hotkeys />
    </>
  )
}

function TargetForm({ t, save }: { t: { id: string; name: string; server: string; hasKey: boolean }; save: (c: { server?: string; key?: string; on?: boolean }) => Promise<void> }) {
  const [key, setKey] = useState('')
  const where = WHERE[t.id]
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (key.trim()) void save({ key, on: true }).then(() => setKey('')) }}>
      <label className="field"><span>Yayın anahtarı</span><input type="password" autoComplete="off" value={key} placeholder={t.hasKey ? 'Kayıtlı. Değiştirmek için yapıştır' : 'Yapıştır'} onChange={(e) => setKey(e.target.value)} /></label>
      <div className="row">
        <button className="btn primary" disabled={!key.trim()}>Anahtarı kaydet</button>
        {t.hasKey && <button type="button" className="btn" onClick={() => void save({ key: '', on: false })}>Anahtarı sil</button>}
      </div>
      {where && <a href={where.url} target="_blank" rel="noreferrer">Anahtarı al: {where.text}</a>}
      <label className="field"><span>Sunucu adresi</span><input type="text" spellCheck={false} defaultValue={t.server} placeholder="rtmps://sunucu/app" onBlur={(e) => { if (e.target.value !== t.server) void save({ server: e.target.value }) }} /></label>
      <p className="hint">Anahtar yalnız bu bilgisayarda, Windows hesabınla şifrelenerek saklanır. Kimseyle paylaşma.</p>
    </form>
  )
}

// --- Alt çubuk ------------------------------------------------------------------------

function Strip({ id, name }: { id: 'mic' | 'system'; name: string }) {
  const c = useStudio((s) => s.doc[id])
  const bad = useStudio((s) => s.problems[id])
  const bar = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let frame = 0
    let shown = 0
    const f = () => {
      shown = Math.max(studioEngine()?.mixer.level(id) ?? 0, shown - 0.02)
      if (bar.current) bar.current.style.clipPath = `inset(0 ${100 - shown * 100}% 0 0)`
      frame = requestAnimationFrame(f)
    }
    f()
    return () => cancelAnimationFrame(frame)
  }, [id])
  const [On, Off] = id === 'mic' ? [Mic, MicOff] : [Volume2, VolumeX]
  return (
    <div className="strip" data-off={!c.on}>
      <button className="btn icon" aria-pressed={!c.on} aria-label={c.on ? `${name} sesini kapat` : `${name} sesini aç`} title={c.on ? 'Sesi kapat' : 'Sesi aç'} onClick={() => editStudio((d) => { d[id].on = !d[id].on })}>{c.on ? <On /> : <Off />}</button>
      <div>
        <div className="strip-name"><b>{name}</b>{bad ? <span className="bad" title={bad}>{bad}</span> : id === 'mic' && <MicPick />}</div>
        <span className="meter"><span ref={bar} /></span>
        <input type="range" min={0} max={150} value={Math.round(c.volume * 100)} aria-label={`${name} düzeyi`} aria-valuetext={`%${Math.round(c.volume * 100)}`} style={{ '--a': '0%', '--b': `${c.volume / 0.015}%` } as React.CSSProperties} onChange={(e) => editStudio((d) => { d[id].volume = Number(e.target.value) / 100 })} />
      </div>
    </div>
  )
}

function MicPick() {
  const { device, clean } = useStudio((s) => s.doc.mic)
  const [list, setList] = useState<MediaDeviceInfo[]>([])
  useEffect(() => {
    const load = () => void navigator.mediaDevices.enumerateDevices().then((d) => setList(d.filter((x) => x.kind === 'audioinput' && x.deviceId !== 'default' && x.deviceId !== 'communications')))
    load()
    navigator.mediaDevices.addEventListener('devicechange', load)
    return () => navigator.mediaDevices.removeEventListener('devicechange', load)
  }, [])
  return (
    <>
      <select aria-label="Mikrofon seç" value={device} onChange={(e) => editStudio((d) => { d.mic.device = e.target.value })}>
        <option value="">Varsayılan mikrofon</option>
        {list.map((x, i) => <option key={x.deviceId} value={x.deviceId}>{x.label || `Mikrofon ${i + 1}`}</option>)}
      </select>
      <label title="Arka plan gürültüsünü azaltır, sesi dengeler"><input type="checkbox" checked={clean} onChange={(e) => editStudio((d) => { d.mic.clean = e.target.checked })} />Gürültü azalt</label>
    </>
  )
}

function Bottom() {
  const { recording, live, liveSince, stats } = useStudio()
  const on = isLive(live)
  const [asking, setAsking] = useState(false)
  const [now, setNow] = useState(Date.now())
  useEffect(() => { if (!on) return setAsking(false); const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t) }, [on])
  const lost = Object.values(live).reduce((n, s) => n + (s.dropped ?? 0), 0)
  return (
    <section className="timeline studio-bar" aria-label="Ses ve kontrol">
      <Strip id="mic" name="Mikrofon" />
      <Strip id="system" name="Bilgisayar sesi" />
      <dl className="stats">
        <div><dt>Kare hızı</dt><dd>{stats.fps}</dd></div>
        <div data-warn={stats.dropped + lost > 0}><dt>Atlanan kare</dt><dd>{stats.dropped + lost}</dd></div>
      </dl>
      <div className="go">
        {recording && recording.state !== 'starting' ? (
          <div className="row">
            <button className="btn big rec" disabled={recording.state === 'saving'} onClick={() => void stopRecording()}><Square />{recording.state === 'saving' ? 'Yazılıyor' : 'Kaydı bitir'}<time>{clock(recording.seconds)}</time></button>
            <button className="btn big icon" disabled={recording.state === 'saving'} aria-label={recording.state === 'paused' ? 'Kaydı sürdür' : 'Kaydı duraklat'} title={recording.state === 'paused' ? 'Sürdür' : 'Duraklat'} onClick={pauseRecording}>{recording.state === 'paused' ? <Play /> : <Pause />}</button>
          </div>
        ) : <button className="btn big" disabled={!!recording} onClick={() => void startRecording()}><Circle className="dot" />Kaydı başlat</button>}
        {on ? asking ? (
          <div className="row">
            <button className="btn big rec" onClick={() => void stopLive()}><Square />Evet, bitir</button>
            <button className="btn big icon" aria-label="Yayına devam et" title="Devam et" onClick={() => setAsking(false)}><RotateCcw /></button>
          </div>
        ) : <button className="btn big rec" onClick={() => setAsking(true)}><Radio />Yayını bitir<time>{clock((now - liveSince) / 1000)}</time></button>
          : <button className="btn big primary" onClick={() => { useStudio.setState({ view: 'live' }); void startLive() }}><Radio />Yayını başlat</button>}
      </div>
    </section>
  )
}
