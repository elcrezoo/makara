import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css'
import '@fontsource/archivo-black/latin.css'
import '@fontsource/archivo-black/latin-ext.css'
import '@fontsource/bebas-neue/latin.css'
import '@fontsource/bebas-neue/latin-ext.css'
import '@fontsource/dm-serif-display/latin.css'
import '@fontsource/dm-serif-display/latin-ext.css'
import '@fontsource/caveat/latin-400.css'
import '@fontsource/caveat/latin-ext-400.css'
import './styles.css'
import { listenAgent } from './agent'
import { App } from './App'

createRoot(document.getElementById('root')!).render(<App />)

listenAgent()
if (import.meta.env.PROD && !window.desktop && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})
