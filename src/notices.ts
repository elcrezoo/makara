import { create } from 'zustand'
import { usePrefs } from './prefs'

/** Geliştiricinin duyuruları depodaki `bildirim/bildirimler.json` dosyasından okunur. Uygulama kimin okuduğunu bilmez. */
const URL_LIST = 'https://raw.githubusercontent.com/elcrezoo/makara/main/bildirim/bildirimler.json'
const EVERY = 2 * 3600_000
export type Notice = { id: string; baslik: string; metin: string; tarih: string; baglanti?: string; bitis?: string }
type Seen = { since: number; told: string[]; read: string[] }

const isNotice = (n: Notice) => [n?.id, n?.baslik, n?.metin].every((x) => typeof x === 'string' && x) && !Number.isNaN(Date.parse(n.tarih)) && (!n.baglanti || /^https:\/\//.test(n.baglanti))

/** Süresi geçmemiş duyurular, yeniden eskiye. */
export const current = (list: Notice[], now: number) => list
  .filter((n) => isNotice(n) && Date.parse(n.tarih) <= now && !(n.bitis && now > Date.parse(n.bitis) + 86400_000))
  .sort((a, b) => Date.parse(b.tarih) - Date.parse(a.tarih)).slice(0, 20)
/** Kurulumdan sonra yayınlanan ve henüz haber verilmeyen duyurular. */
export const untold = (list: Notice[], s: Seen) => list.filter((n) => !s.told.includes(n.id) && Date.parse(n.tarih) >= s.since)

const KEY = 'duyurular'
function readSeen(): Seen {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (s) return s
  } catch { /* bozuk kayıt baştan kurulur */ }
  return { since: Date.now(), told: [], read: [] }
}
export const useNotices = create<{ list: Notice[]; seen: Seen }>(() => ({ list: [], seen: readSeen() }))
function setSeen(change: Partial<Seen>) {
  const seen = { ...useNotices.getState().seen, ...change }
  useNotices.setState({ seen })
  try { localStorage.setItem(KEY, JSON.stringify(seen)) } catch { /* depolama kapalı */ }
}
export const unread = (s: { list: Notice[]; seen: Seen }) => s.list.filter((n) => Date.parse(n.tarih) >= s.seen.since && !s.seen.read.includes(n.id)).length
export const markRead = () => setSeen({ read: useNotices.getState().list.map((n) => n.id) })

/** Windows bildirimi. Kullanıcı kapattıysa gönderilmez. */
export function notify(title: string, body: string, link?: string) {
  if (usePrefs.getState().notify) void window.desktop?.notify(title, body, link)
}

async function check() {
  const raw = await fetch(URL_LIST, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null)
  if (!Array.isArray(raw)) return
  const list = current(raw, Date.now())
  useNotices.setState({ list })
  const { seen } = useNotices.getState()
  const fresh = untold(list, seen)
  // Birikmiş duyurular art arda patlamasın: yalnızca en yenisi bildirilir, hepsi zilde durur.
  if (fresh[0]) notify(fresh[0].baslik, fresh[0].metin, fresh[0].baglanti)
  setSeen({ told: list.map((n) => n.id) })
}

export function startNotices() {
  if (!window.desktop) return
  setSeen({})
  setTimeout(() => void check(), 3000)
  setInterval(() => void check(), EVERY)
}
