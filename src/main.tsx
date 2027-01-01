import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import './index.css'
import App from './App.tsx'
import { isDesktop } from './lib/platform'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Keeps a copy of the app on the device, so that it opens without a connection. The desktop app has its own.
if (import.meta.env.PROD && !isDesktop() && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js')
}
