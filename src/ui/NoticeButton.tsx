import { Bell } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { markRead, unread, useNotices } from '../notices'

const day = new Intl.DateTimeFormat('tr', { day: 'numeric', month: 'long' })

export function NoticeButton() {
  const count = useNotices(unread)
  const list = useNotices((s) => s.list)
  const [open, setOpen] = useState(false)
  if (!list.length) return null
  return (
    <>
      <button className="btn icon bell" onClick={() => setOpen(true)} aria-label={count ? `Duyurular, ${count} yeni` : 'Duyurular'} title="Duyurular"><Bell />{count > 0 && <i />}</button>
      {open && <NoticeDialog onClose={() => { markRead(); setOpen(false) }} />}
    </>
  )
}

function NoticeDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const list = useNotices((s) => s.list)
  useEffect(() => ref.current?.showModal(), [])
  return (
    <dialog ref={ref} className="notices" onClose={onClose}>
      <h2>Duyurular</h2>
      <ul>
        {list.map((n) => (
          <li key={n.id}>
            <b>{n.baslik}</b><time dateTime={n.tarih}>{day.format(new Date(n.tarih))}</time>
            <p>{n.metin}</p>
            {n.baglanti && <a href={n.baglanti} target="_blank" rel="noreferrer">Ayrıntılar</a>}
          </li>
        ))}
      </ul>
      <div className="row end"><button className="btn primary" onClick={() => ref.current?.close()}>Tamam</button></div>
    </dialog>
  )
}
