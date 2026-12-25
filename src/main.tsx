import { createRoot } from 'react-dom/client'
import './styles.css'
import { listenAgent } from './agent'
import { App } from './App'
import { listenStudio, whenStudioFails } from './live/engine'
import { startNotices } from './notices'
import { useStore } from './store'
import { applyTheme } from './theme'

applyTheme()
createRoot(document.getElementById('root')!).render(<App />)

listenAgent()
whenStudioFails((error) => useStore.setState({ error }))
listenStudio()
startNotices()
if (import.meta.env.PROD && !window.desktop && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})

// Açılış ekranı: arayüz ve temel yazı tipleri hazır olunca, makara bir tur atmışsa kalkar.
const splash = document.getElementById('acilis')
if (splash) {
  const least = new Promise((r) => setTimeout(r, Math.max(0, 1100 - performance.now())))
  void Promise.all([least, document.fonts.load('600 16px "Archivo Variable"').catch(() => [])]).then(() => {
    splash.dataset.done = ''
    setTimeout(() => splash.remove(), 700)
  })
}
