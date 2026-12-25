import { useEffect, useRef, useState } from 'react'

/** Yapay zekâ araçlarına verilecek MCP ayarını gösterir. */
export function AgentDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [config, setConfig] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    ref.current?.showModal()
    void window.desktop!.agentInfo().then((i) => setConfig(JSON.stringify({ mcpServers: { 'heimer-edit': i } }, null, 2)))
  }, [])
  return (
    <dialog ref={ref} className="agent" onClose={onClose}>
      <h2>Yapay zekâ ile düzenle</h2>
      <p>MCP destekleyen bir yapay zekâ uygulamasının MCP ayarına bunu ekle ve o uygulamayı yeniden başlat. Sonra ona ne istediğini yaz: klipleri dizer, sahne ve yazı ekler, videoyu kaydeder. Yaptığı her şey burada görünür ve geri alınabilir.</p>
      <pre>{config}</pre>
      <p className="hint">Bağlantı yalnızca bu bilgisayarın içinde çalışır.</p>
      <div className="row end">
        <button className="btn" onClick={() => void navigator.clipboard.writeText(config).then(() => setCopied(true))}>{copied ? 'Kopyalandı' : 'Ayarı kopyala'}</button>
        <button className="btn primary" onClick={() => ref.current?.close()}>Tamam</button>
      </div>
    </dialog>
  )
}
