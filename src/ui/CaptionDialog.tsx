import { useEffect, useRef, useState } from 'react'
import { autoCaptions } from '../actions'
import { LANGUAGES, SPEECH_MODELS } from '../ai'
import { usePrefs } from '../prefs'
import { addToVideo } from '../store'
import { styleSample, useStyleFonts } from './Library'
import { Choice, FileButton, Swatches } from './controls'
import { Preview } from './Preview'

const LOOKS = ['altyazi', 'etiket', 'fosfor', 'cizgiroman', 'neon', 'golgeli']

export function CaptionDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [model, setModel] = useState(usePrefs.getState().model)
  const [language, setLanguage] = useState(usePrefs.getState().language)
  const [source, setSource] = useState<'clips' | 'all'>('clips')
  const [style, setStyle] = useState('altyazi')
  const [highlight, setHighlight] = useState('#ffd23f')
  const [perLine, setPerLine] = useState(4)
  const fonts = useStyleFonts()
  useEffect(() => ref.current?.showModal(), [])
  return (
    <dialog ref={ref} className="captions" onClose={onClose}>
      <h2>Otomatik altyazı</h2>
      <p>Konuşma bu cihazda yazıya dökülür, sesin hiçbir yere gönderilmez. Model ilk kullanımda bir kez indirilir.</p>
      <label className="field"><span>Konuşulan dil</span>
        <select value={language} onChange={(e) => setLanguage(e.target.value)}>{LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
      </label>
      <Choice label="Model" value={model} onChange={setModel} options={SPEECH_MODELS.map((m) => ({ value: m.id, label: `${m.name}, ${m.size}` }))} />
      <Choice label="Dinlenecek ses" value={source} onChange={setSource} options={[{ value: 'clips', label: 'Klipler' }, { value: 'all', label: 'Bütün sesler' }]} />
      <Choice label="Satırdaki kelime" value={perLine} onChange={setPerLine} options={[1, 2, 4, 6].map((n) => ({ value: n, label: n }))} />
      <div className="tiles dark" role="group" aria-label="Altyazı stili">
        {LOOKS.map((id) => <button key={id} aria-pressed={style === id} aria-label={id} onClick={() => setStyle(id)}><Preview size={[200, 90]} still={0} seconds={9} deps={[fonts]} draw={(c) => styleSample(c, id, 'Merhaba')} /></button>)}
      </div>
      <Swatches label="Söylenen kelimenin rengi" value={highlight} onPick={setHighlight} onDrag={setHighlight} none="Vurgu yok" />
      <div className="row end">
        <FileButton accept=".srt,.vtt" className="btn" onFiles={(f) => { ref.current?.close(); void addToVideo(f) }}>SRT dosyası ekle</FileButton>
        <button className="btn" onClick={() => ref.current?.close()}>Vazgeç</button>
        <button className="btn primary" onClick={() => { ref.current?.close(); void autoCaptions(model, language, source, { style, highlight, perLine }) }}>Altyazıları oluştur</button>
      </div>
    </dialog>
  )
}
