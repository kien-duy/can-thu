import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { useGame } from './game/store'
import { registerServiceWorker } from './pwa/register'
import { watchViewportGap } from './pwa/viewportGap'
import './styles/tokens.css'
import './styles/app.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// PWA: chỉ bản production. Có bản mới thì hiện "Có bản mới, tải lại" (Hud.tsx, UpdateToast).
watchViewportGap()
registerServiceWorker((apply) => useGame.setState({ updateReady: apply }))
