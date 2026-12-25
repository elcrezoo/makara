import { BellRing } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CHAT_PAGE, sendAlert, useChat } from '../live/chat'
import { editStudio, useStudio } from '../live/state'
import { Choice } from './controls'

type Site = keyof typeof CHAT_PAGE
export const SITES: { value: Site; label: string; ask: string; example: string }[] = [
  { value: 'youtube', label: 'YouTube', ask: 'Yayının bağlantısı', example: 'youtube.com/live/…' },
  { value: 'twitch', label: 'Twitch', ask: 'Kanal adı', example: 'kanaladı' },
  { value: 'kick', label: 'Kick', ask: 'Kanal adı', example: 'kanaladı' },
]
const time = new Intl.DateTimeFormat('tr', { hour: '2-digit', minute: '2-digit' })

/** Platformların kendi sohbet sayfası: giriş yapılırsa buradan yazılabilir. */
export function ChatPanel() {
  const chat = useStudio((s) => s.doc.chat)
  const [site, setSite] = useState<Site | 'alerts'>(() => SITES.find((s) => chat[s.value])?.value ?? 'youtube')
  const hold = useRef<HTMLDivElement>(null)
  const alerts = useChat((s) => s.alerts)
  const at = SITES.find((s) => s.value === site)
  const url = at ? CHAT_PAGE[at.value](chat[at.value]) : ''

  // Sohbet sayfası pencerenin üstünde ayrı bir katmandır; yeri bu kutuyu izler, pencere üstüne bir şey açılınca gizlenir.
  useEffect(() => {
    if (!url) return void window.desktop!.chatPlace('', null)
    let last = ''
    const place = () => {
      const r = hold.current?.getBoundingClientRect()
      const covered = !r || r.height < 40 || !!document.querySelector('dialog[open]') || !!document.fullscreenElement
      const box = covered ? null : { x: r.x, y: r.y, width: r.width, height: r.height }
      const key = JSON.stringify(box)
      if (key === last) return
      last = key
      void window.desktop!.chatPlace(url, box)
    }
    place()
    const t = setInterval(place, 120)
    return () => {
      clearInterval(t)
      void window.desktop!.chatPlace(url, null)
    }
  }, [url])

  return (
    <div className="chat">
      <Choice label="Sohbet" hideLabel value={site} options={[...SITES, { value: 'alerts' as const, label: 'Olaylar' }]} onChange={setSite} />
      {at ? (
        <>
          <label className="field"><span>{at.ask}</span><input type="text" spellCheck={false} placeholder={at.example} value={chat[at.value]} onChange={(e) => editStudio((d) => { d.chat[at.value] = e.target.value })} /></label>
          {url ? <div className="chat-page" ref={hold}><p className="hint">Sohbet açılıyor</p></div>
            : <p className="hint">{at.value === 'youtube' ? 'Yayını başlattıktan sonra YouTube bağlantısını yapıştır, sohbet burada açılır.' : 'Kanal adını yaz, sohbet burada açılır. Yazmak için sohbetin içinden giriş yap.'}</p>}
        </>
      ) : (
        <>
          <TestAlert />
          {alerts.length ? <ul className="events">{alerts.map((a, i) => <li key={a.at + i}><b>{a.name}</b> {a.text}<time>{time.format(a.at)}</time>{a.note && <p>{a.note}</p>}</li>)}</ul>
            : <p className="hint">Twitch abonelikleri, bitleri ve baskınları burada listelenir.</p>}
        </>
      )}
    </div>
  )
}

const TRY = [{ name: 'Ayşe', text: 'abone oldu', note: 'Yayınların harika, devam!' }, { name: 'Mert', text: '500 bit gönderdi' }, { name: 'Deniz', text: '42 izleyiciyle baskın yaptı' }]
let tried = 0
export const TestAlert = () => <button className="btn wide" onClick={() => sendAlert(TRY[tried++ % TRY.length])}><BellRing />Deneme bildirimi gönder</button>
